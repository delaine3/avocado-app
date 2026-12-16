import { FarmSaveError } from "./sunpatch-save-gateway";
import { SUNPATCH_SAVE_BYTES, saveSummary, type SaveGateway, type SaveWrite } from "./sunpatch-saves";

type SessionGateway = {
  account: string;
  gateway: SaveGateway;
};

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const maxBody = SUNPATCH_SAVE_BYTES * 4 + 4096;
const statusByKind = { migration: 503, session: 401, permission: 403, invalid: 400, temporary: 503 };

function response(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function validCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647;
}

function decodeWrite(value: unknown): SaveWrite | null {
  if (typeof value !== "object" || value === null) return null;
  const { mode, operation, revision, generation, text, backup } = value as Partial<SaveWrite>;
  if ((mode !== "reset" && mode !== "import") || typeof operation !== "string" || !uuid.test(operation) ||
      !validCounter(revision) || !validCounter(generation)) return null;
  if (mode === "reset" ? text !== null : typeof text !== "string" || !saveSummary(text)) return null;
  if (backup !== undefined && (typeof backup !== "string" || !saveSummary(backup))) return null;
  return { mode, operation, revision, generation, text: text ?? null, ...(backup !== undefined ? { backup } : {}) };
}

export async function handleSunpatchReplacement(request: Request, authenticate: () => Promise<SessionGateway | null>) {
  // Next can normalize the Request URL hostname behind its listener. The HTTP
  // Host is the browser-facing hostname. Fetch Metadata also rejects same-site
  // requests from a different origin when the browser supplies it.
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const fetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (!origin || (fetchSite !== null && fetchSite !== "same-origin") ||
      origin !== url.protocol + "//" + host)
    return response({ error: "permission" }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? ""))
    return response({ error: "invalid" }, 415);
  if (Number(request.headers.get("content-length")) > maxBody) return response({ error: "invalid" }, 413);

  let body: { account?: unknown; write?: unknown } | null;
  try {
    const raw = await request.text();
    if (raw.length > maxBody || new TextEncoder().encode(raw).length > maxBody) return response({ error: "invalid" }, 413);
    body = JSON.parse(raw);
  } catch {
    return response({ error: "invalid" }, 400);
  }
  if (typeof body?.account !== "string" || !uuid.test(body.account)) return response({ error: "invalid" }, 400);
  const write = body.write === undefined ? undefined : decodeWrite(body.write);
  if (write === null) return response({ error: "invalid" }, 400);

  try {
    const session = await authenticate();
    if (!session || session.account !== body.account) return response({ error: "session" }, 401);
    const save = write
      ? await session.gateway.write(write, request.signal)
      : await session.gateway.read("replace", request.signal);
    if (write) console.info("Sunpatch replacement RPC", {
      mode: write.mode, operation: write.operation, expectedRevision: write.revision, expectedGeneration: write.generation,
      outcome: save ? "acknowledged" : "conflict", revision: save?.revision, generation: save?.generation,
      lastOperation: save?.last_operation,
    });
    return response({ save });
  } catch (error) {
    const kind = error instanceof FarmSaveError ? error.kind : "temporary";
    if (write) console.warn("Sunpatch replacement RPC failed", {
      mode: write.mode, operation: write.operation, revision: write.revision, generation: write.generation,
      kind, code: error instanceof FarmSaveError ? error.code : undefined,
    });
    return response({ error: kind }, statusByKind[kind]);
  }
}
