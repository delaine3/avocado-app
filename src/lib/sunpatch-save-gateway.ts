import type { SupabaseClient } from "@supabase/supabase-js";
import type { CloudSave, SaveGateway, SaveWrite } from "./sunpatch-saves";

type Failure = "migration" | "session" | "permission" | "invalid" | "temporary";
type ApiError = { code?: string; message?: string };
type LegacySave = Pick<CloudSave, "save_data" | "revision" | "schema_version" | "updated_at">;

export class FarmSaveError extends Error {
  readonly kind: Failure;
  readonly code?: string;

  constructor(kind: Failure, code?: string) {
    super(kind);
    this.name = "FarmSaveError";
    this.kind = kind;
    this.code = code;
  }
}

function missingFunction(error: ApiError | null) {
  return error?.code === "PGRST202" || error?.code === "42883";
}

function classify(error: ApiError, status: number) {
  const code = error.code;
  if (missingFunction(error)) return new FarmSaveError("migration", code);
  if (status === 401 || code === "PGRST301" || code === "PGRST303" ||
      (code === "42501" && error.message === "Sign in to the matching account")) {
    return new FarmSaveError("session", code);
  }
  if (status === 403 || code === "42501") return new FarmSaveError("permission", code);
  if (status === 400 || status === 413 || code?.startsWith("22") || code === "23514") return new FarmSaveError("invalid", code);
  return new FarmSaveError("temporary", code);
}

async function timed<T>(request: (signal: AbortSignal) => PromiseLike<T>, cancel?: AbortSignal, timeout = 10000): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (cancel?.aborted) abort();
  else cancel?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeout);
  try {
    return await new Promise<T>((resolve, reject) => {
      const stop = () => reject(new DOMException("Save request aborted", "AbortError"));
      if (controller.signal.aborted) { stop(); return; }
      controller.signal.addEventListener("abort", stop, { once: true });
      void Promise.resolve(request(controller.signal)).then(resolve, reject);
    });
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener("abort", abort);
  }
}

function generationZero(save: LegacySave): CloudSave {
  return { ...save, generation: 0, last_operation: null, has_backup: false };
}

export function sunpatchSaveGateway(client: SupabaseClient, account: string, replacementUrl?: string): SaveGateway {
  let legacy = false;

  function replaceOnServer(write: SaveWrite | undefined, cancel?: AbortSignal) {
    return timed(async signal => {
      const response = await fetch(replacementUrl!, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, write }),
        signal,
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        switch (body?.error) {
          case "migration": case "session": case "permission": case "invalid":
            throw new FarmSaveError(body.error);
          default: throw classify({}, response.status);
        }
      }
      if (!body || !Object.hasOwn(body, "save")) throw new FarmSaveError("temporary");
      return body.save as CloudSave | null;
    }, cancel, 25000);
  }

  async function read(intent?: "replace", cancel?: AbortSignal): Promise<CloudSave | null> {
    if (intent === "replace" && replacementUrl) return replaceOnServer(undefined, cancel);
    const { data, error, status } = await timed(signal => client.rpc("read_sunpatch_v2", { p_account: account })
      .abortSignal(signal).maybeSingle<CloudSave>(), cancel);
    if (!error) {
      legacy = false;
      return data;
    }
    // A rollout may publish the client before its database migration. Only a missing
    // function permits a fallback; auth, permission and network errors still fail closed.
    if (!missingFunction(error) || intent === "replace") throw classify(error, status);

    const result = await timed(signal => client.rpc("read_sunpatch", { p_account: account })
      .abortSignal(signal).maybeSingle<LegacySave>(), cancel);
    if (result.error) throw classify(result.error, result.status);
    legacy = true;
    return result.data ? generationZero(result.data) : null;
  }

  async function write(request: SaveWrite, cancel?: AbortSignal): Promise<CloudSave | null> {
    if (request.mode !== "save" && replacementUrl) return replaceOnServer(request, cancel);
    if (legacy) {
      if (request.mode !== "save" || request.generation !== 0 || request.text === null)
        throw new FarmSaveError("migration");
      const text = request.text;
      const result = await timed(signal => client.rpc("save_sunpatch", {
        p_account: account, p_expected: request.revision, p_data: text, p_archive: false,
      }).abortSignal(signal).maybeSingle<Omit<LegacySave, "save_data">>(), cancel);
      if (!result.error) return result.data ? generationZero({ ...result.data, save_data: text }) : null;

      // The additive migration revokes the old writer. If it landed after our read,
      // recheck the authoritative version and never cross a reset/import generation.
      if (result.error.code !== "42501" && !missingFunction(result.error)) throw classify(result.error, result.status);
      const latest = await read(undefined, cancel);
      if (legacy) throw classify(result.error, result.status);
      if ((latest?.generation ?? 0) !== request.generation || (latest?.revision ?? 0) !== request.revision) return null;
    }

    const commit = (signal: AbortSignal) => client.rpc("commit_sunpatch", {
      p_account: account, p_expected: request.revision, p_generation: request.generation,
      p_operation: request.operation, p_mode: request.mode, p_data: request.text, p_backup: request.backup,
    }).abortSignal(signal);
    if (request.mode === "save" && request.text !== null) {
      const { data, error, status } = await timed(signal => commit(signal)
        .select("revision,updated_at,schema_version,generation,last_operation,has_backup")
        .maybeSingle<Omit<CloudSave, "save_data">>(), cancel);
      if (error) throw classify(error, status);
      return data ? { ...data, save_data: request.text } : null;
    }
    const { data, error, status } = await timed(signal => commit(signal).maybeSingle<CloudSave>(), cancel);
    if (error) throw classify(error, status);
    return data;
  }

  return { read, write };
}
