export type CloudSave = {
  save_data: string;
  revision: number;
  updated_at: string;
  schema_version: number;
  generation: number;
  last_operation: string | null;
  has_backup: boolean;
};
export type SaveView = {
  status: string;
  unavailable?: boolean;
  needsBackup?: boolean;
  exportAvailable?: boolean;
  hasBackup?: boolean;
};

type Mode = "save" | "reset" | "import";
type ReplacementMode = Exclude<Mode, "save">;
type ReplacementAttempt = { mode: ReplacementMode; operation: string; generation: number; digest?: string };
type ReplacementHooks = {
  capture?: () => boolean | undefined;
  stage?: (stage: "checking" | "committing") => void;
};
export type SaveWrite = {
  mode: Mode;
  operation: string;
  revision: number;
  generation: number;
  text: string | null;
  backup?: string;
};
export type SaveGateway = {
  read: (intent?: "replace", signal?: AbortSignal) => Promise<CloudSave | null>;
  write: (request: SaveWrite, signal?: AbortSignal) => Promise<CloudSave | null>;
};
type CacheEntry = {
  text: string;
  at: number;
  generation?: number;
  revision?: number;
  updatedAt?: string;
  owner?: string;
  operation?: string;
  continuesOperation?: string;
  baseRevision?: number;
  baseUpdatedAt?: string;
  historical?: boolean;
  attempted?: { revision: number; digest: string };
};
type Copy = CacheEntry & { key: string; raw: string };
export const SUNPATCH_SAVE_BYTES = 1_048_576;
const latestSchema = 21; // Keep in step with SunpatchSimple.SAVE_VERSION.
const debounce = 2500;
const interval = 15000;

function object(text: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveSummary(text: string) {
  if (text.length > SUNPATCH_SAVE_BYTES || new TextEncoder().encode(text).length > SUNPATCH_SAVE_BYTES) return null;
  const data = object(text);
  if (!data || !Number.isSafeInteger(data.version) || Number(data.version) < 1 || Number(data.version) > latestSchema ||
      !Number.isSafeInteger(data.coins) || Number(data.coins) < 0 ||
      !Number.isSafeInteger(data.unlocked) || Number(data.unlocked) < 1 || Number(data.unlocked) > 48 ||
      !Array.isArray(data.plots) || data.plots.length > 48 ||
      data.plots.some(plot => plot !== null && (typeof plot !== "object" || Array.isArray(plot)))) return null;
  if (Object.hasOwn(data, "sunpatchNewFarm")) {
    if (data.sunpatchNewFarm !== true || data.version !== 1 || data.unlocked !== 1 || data.coins !== 12 || data.plots.length) return null;
  } else if (data.plots.length < Number(data.unlocked)) return null;
  return { beds: Number(data.unlocked), coins: Number(data.coins), version: Number(data.version) };
}

function sameSave(first: string, second: string) {
  if (first === second) return true;
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object")
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical((value as Record<string, unknown>)[key])]));
    return value;
  };
  try {
    const left = object(first), right = object(second);
    if (left?.version !== right?.version || left?.dayClock !== right?.dayClock || left?.coins !== right?.coins) return false;
    return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
  } catch { return false; }
}

async function matchesAttempt(copy: CacheEntry, record: CloudSave) {
  if (copy.operation) return copy.operation === record.last_operation && sameSave(copy.text, record.save_data);
  if (copy.attempted?.revision !== record.revision || !globalThis.crypto?.subtle) return false;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(record.save_data));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("") === copy.attempted.digest;
}

function isStarter(text: string) {
  const data = object(text);
  return data?.unlocked === 1 && !(Number(data.harvests) > 0);
}

function failureKind(error: unknown) {
  return error instanceof Error && error.name === "FarmSaveError" ? (error as Error & { kind: string }).kind : "temporary";
}

function blockedMessage(error: unknown, mode: "load" | "save" | "replace") {
  switch (failureKind(error)) {
    case "migration":
      return mode === "replace" ? "Reset and import are unavailable until the account save upgrade is applied." :
        "Account saving is waiting for a server upgrade.";
    case "session":
      return "Sign in again to reconnect your account farm.";
    case "permission":
      return "The account save service denied access. Contact AvoLog support if this continues.";
    case "invalid":
      return mode === "replace" ? "The account rejected this farm file. Your existing farm was kept." :
        "The account rejected this checkpoint. Your account farm was kept.";
    default:
      return "";
  }
}

export class SunpatchSaves {
  private readonly prefix: string;
  private readonly legacy: string;
  private readonly instance: string;
  private readonly storage: () => Storage;
  private readonly gateway: SaveGateway;
  private readonly online: () => boolean;
  private readonly display: (view: SaveView) => void;
  private readonly launch: (text: string | null) => void;
  private cloud: CloudSave | null = null;
  private verified = false;
  private live = false;
  private disposed = false;
  private busy = false;
  private replacing = false;
  private capturingReplacement = false;
  private replacementAttempt?: ReplacementAttempt;
  private replacementRequest?: AbortController;
  private backgroundRequest?: AbortController;
  private idle?: () => void;
  private baseline: string | null = null;
  private pending: string | null = null;
  private proposal?: SaveWrite;
  private offlineCopy?: Copy;
  private journal?: string;
  private retained = true;
  private fallback?: string;
  private oversized?: string;
  private mergeBlocked = false;
  private view?: SaveView;
  private timer?: ReturnType<typeof setTimeout>;
  private pulse?: ReturnType<typeof setInterval>;
  // Only retain the three frequently read slots. Compare storage bytes every
  // time so another tab's journal or replacement is still detected immediately.
  private readonly recentCopies = new Map<string, Copy>();

  constructor(
    account: string,
    instance: string,
    storage: () => Storage,
    gateway: SaveGateway,
    online: () => boolean,
    display: (view: SaveView) => void,
    launch: (text: string | null) => void,
  ) {
    this.instance = instance;
    this.storage = storage;
    this.gateway = gateway;
    this.online = online;
    this.display = display;
    this.launch = launch;
    this.prefix = "avolog-sunpatch-recovery:" + account + ":";
    this.legacy = "avolog-sunpatch-simple-" + account + "-v1";
  }

  private get(key: string) {
    try { return this.storage().getItem(key); } catch { return null; }
  }

  private put(key: string, value: string) {
    try { this.storage().setItem(key, value); return true; } catch { return false; }
  }

  private remove(key: string, expected?: string) {
    try {
      const storage = this.storage();
      if (expected === undefined || storage.getItem(key) === expected) storage.removeItem(key);
    } catch {}
  }

  private entries() {
    try {
      const storage = this.storage();
      const keys = typeof storage.key === "function"
        ? Array.from({ length: storage.length }, (_, i) => storage.key(i))
        : Object.keys(storage);
      return keys.filter((key): key is string => key !== null && key.startsWith(this.prefix));
    } catch { return []; }
  }

  private readCopy(key: string): Copy | undefined {
    const raw = this.get(key);
    if (raw === null) {
      this.recentCopies.delete(key);
      return;
    }
    if (key === this.legacy) return { key, raw, text: raw, at: 0 };
    const previous = this.recentCopies.get(key);
    if (previous?.raw === raw) return previous;
    const data = object(raw) as CacheEntry | null;
    if (typeof data?.text !== "string") {
      this.recentCopies.delete(key);
      return;
    }
    const copy = { ...data, key, raw };
    if (key === this.prefix + "mirror" || key === this.prefix + "work:0" || key === this.prefix + "work:1") {
      this.recentCopies.set(key, copy);
    }
    return copy;
  }

  private copies(type: string) {
    return this.entries().filter(key => key.startsWith(this.prefix + type))
      .flatMap(key => this.readCopy(key) ?? []).sort((a, b) => b.at - a.at);
  }

  private head() {
    return this.readCopy(this.prefix + "mirror");
  }

  private knownGoodHead() {
    const head = this.head();
    if (this.cloud && saveSummary(this.cloud.save_data) &&
        (!head || !saveSummary(head.text) || this.cloud.generation > (head.generation ?? 0) ||
          this.cloud.generation === (head.generation ?? 0) && this.cloud.revision >= (head.revision ?? 0))) {
      return {
        text: this.cloud.save_data, revision: this.cloud.revision, generation: this.cloud.generation, updatedAt: this.cloud.updated_at,
      };
    }
    if (head && saveSummary(head.text)) return head;
  }

  private publish(status: string, unavailable = false, needsBackup = false) {
    const view: SaveView = {
      status, unavailable, ...(needsBackup ? { needsBackup } : {}), hasBackup: this.cloud?.has_backup === true,
      exportAvailable: Boolean(this.oversized || this.fallback || !this.retained && !status.startsWith("Saving") || this.copies("safety:").length || this.copies("archive:").length),
    };
    if (!this.disposed && JSON.stringify(view) !== JSON.stringify(this.view)) {
      this.view = view;
      this.display(view);
    }
  }

  private remember(record: CloudSave) {
    this.cloud = record;
    const head = this.head();
    if ((head?.generation ?? 0) > record.generation || (head?.revision ?? 0) > record.revision) return;
    if (head?.revision === record.revision && head.generation === record.generation && head.text === record.save_data) return;
    const written = this.put(this.prefix + "mirror", JSON.stringify({
      text: record.save_data, generation: record.generation, revision: record.revision,
      updatedAt: record.updated_at, at: Date.parse(record.updated_at),
    }));
    // A confirmed replacement invalidates the old mirror even when storage
    // refuses to cache the new one. An offline reload must not launch it.
    if (!written && head && (head.generation ?? 0) < record.generation) this.remove(head.key, head.raw);
  }

  private clearJournal() {
    if (this.journal) {
      const entry = this.readCopy(this.journal);
      if (entry?.owner === this.instance) this.remove(entry.key, entry.raw);
    }
    this.journal = undefined;
  }

  private retainPending() {
    if (this.pending === null) return true;
    const head = this.head();
    if (head && (head.generation ?? 0) > (this.cloud?.generation ?? 0)) return false;
    const keys = [this.prefix + "work:0", this.prefix + "work:1"];
    const slots = keys.map(key => this.readCopy(key));
    let slot = slots.findIndex(copy => copy?.owner === this.instance);
    if (slot < 0) slot = slots.findIndex(copy => !copy);
    if (slot < 0) return false;
    const key = keys[slot];
    const copy: CacheEntry = {
      text: this.pending, at: Date.now(), owner: this.instance,
      generation: this.cloud?.generation ?? 0, baseRevision: this.cloud?.revision ?? 0,
      baseUpdatedAt: this.cloud?.updated_at,
      // The receipt identifies the bytes sent, even if another checkpoint arrives while it is in flight.
      operation: this.proposal?.text === this.pending ? this.proposal.operation : undefined,
      continuesOperation: this.proposal && this.proposal.text !== this.pending ? this.proposal.operation : undefined,
    };
    const raw = JSON.stringify(copy);
    if (!this.put(key, raw)) return false;
    this.journal = key;
    if (this.get(key) !== raw) return false;
    this.recentCopies.set(key, { ...copy, key, raw });
    return true;
  }

  private preserve(text: string, historical = false) {
    if (this.copies("safety:").some(copy => copy.text === text)) return true;
    for (const index of [0, 1]) {
      const key = this.prefix + "safety:" + index;
      if (this.get(key) === null && this.put(key, JSON.stringify({ text, at: Date.now(), historical }))) return true;
    }
    if (!historical) this.fallback ??= text;
    return false;
  }

  recoveryExport() {
    const unique = [...new Set([
      ...(this.oversized ? [this.oversized] : []),
      ...(this.fallback ? [this.fallback] : []),
      ...this.copies("safety:").map(copy => copy.text),
      ...this.copies("archive:").map(copy => copy.text),
      ...this.activeCopies().map(copy => copy.text).filter(text => text !== this.baseline && text !== this.pending),
      ...((!this.retained || this.mergeBlocked) && this.pending ? [this.pending] : []),
    ])];
    if (!unique.length) return null;
    if (unique.length === 1) return unique[0];
    return JSON.stringify({ sunpatchBackups: unique });
  }

  currentExport() {
    return this.pending ?? this.baseline ?? this.get(this.legacy);
  }

  private activeCopies() {
    return [...this.copies("work:"), ...this.copies("pending:"), ...[this.readCopy(this.legacy)].flatMap(copy => copy ?? [])]
      .sort((a, b) => b.at - a.at);
  }

  private pruneHistory() {
    const seen = new Set(this.copies("safety:").map(copy => copy.text));
    const legacySeen = this.get(this.prefix + "legacy-seen");
    // Older versions kept timestamped archives of saves already reviewed or acknowledged.
    for (const copy of this.copies("archive:")) {
      if (copy.text === this.cloud?.save_data || seen.has(copy.text) || this.preserve(copy.text, true)) {
        seen.add(copy.text);
        this.remove(copy.key, copy.raw);
      }
      // Leave distinct pre-upgrade exports in place if there is no space to
      // move them. New saves never create another legacy archive key.
    }
    if (legacySeen !== null && (legacySeen === this.get(this.legacy) || legacySeen === this.cloud?.save_data)) {
      this.remove(this.prefix + "legacy-seen", legacySeen);
    }
  }

  private async isBasedOn(copy: CacheEntry, record: CloudSave) {
    return (copy.generation ?? 0) === record.generation &&
      (copy.baseRevision === record.revision && copy.baseUpdatedAt === record.updated_at ||
        typeof copy.continuesOperation === "string" && copy.continuesOperation === record.last_operation &&
          copy.baseRevision === record.revision - 1 ||
        await matchesAttempt(copy, record));
  }

  private start(text: string | null, status: string) {
    this.live = true;
    this.baseline = text;
    this.pending = null;
    this.proposal = undefined;
    this.offlineCopy = undefined;
    this.launch(text && object(text)?.sunpatchNewFarm === true ? null : text);
    this.publish(status);
  }

  private offline(serviceMessage = "") {
    const head = this.knownGoodHead();
    const copies = this.activeCopies();
    const candidate = copies.find(copy => saveSummary(copy.text) && (head
      ? (copy.generation ?? 0) === (head.generation ?? 0) && copy.baseRevision === head.revision && copy.baseUpdatedAt === head.updatedAt
      : copy.key === this.legacy || copy.baseRevision === 0));
    if (!head && !candidate) {
      this.publish(serviceMessage || "Connect to load your farm.", true);
      return;
    }
    const verifiedAccount = this.verified && !candidate && head?.text === this.cloud?.save_data;
    if (head && !verifiedAccount) {
      this.cloud = {
        save_data: head.text, revision: head.revision ?? 0, generation: head.generation ?? 0,
        updated_at: head.updatedAt ?? "", schema_version: saveSummary(head.text)!.version,
        last_operation: null, has_backup: false,
      };
    }
    this.start(candidate?.text ?? this.cloud?.save_data ?? null, verifiedAccount ? serviceMessage || "Account farm opened. Saving will retry." :
      serviceMessage ? serviceMessage + " Showing this browser’s copy." : "Playing offline · showing this browser’s copy");
    if (candidate && candidate.text !== this.cloud?.save_data) {
      this.pending = candidate.text;
      this.offlineCopy = candidate;
      // Preserve the candidate's own ancestry instead of silently rebasing it while offline.
      this.retained = true;
      if (!head && candidate.key === this.legacy) this.baseline = candidate.text;
    }
  }

  private finishRequest() {
    this.busy = false;
    const resume = this.idle;
    this.idle = undefined;
    resume?.();
  }

  async load() {
    if (this.live || this.busy || this.replacing || this.disposed) return;
    const request = new AbortController();
    this.backgroundRequest = request;
    const { signal } = request;
    this.busy = true;
    this.publish("Loading your farm…");
    try {
      const record = await this.gateway.read(undefined, signal);
      if (signal.aborted || this.disposed) return;
      this.verified = true;
      this.cloud = record;
      if (record && !saveSummary(record.save_data)) {
        this.fallback = record.save_data;
        this.publish("This account farm could not be opened. Download it or import a compatible farm.", true);
        return;
      }
      const copies = this.activeCopies();
      const head = this.head();
      const unbased = !record && head && (head.generation ?? 0) === 0 ? [...copies, head] : copies;
      const candidates: Copy[] = [];
      for (const copy of unbased) {
        if (record && saveSummary(copy.text) && sameSave(copy.text, record.save_data)) {
          this.remove(copy.key, copy.raw);
        } else if (record && (copy.generation ?? 0) < record.generation) {
          // Keep an unsynced fork exportable, but never use it to seed the replacement.
          if (copy.key === this.legacy || copy.text === head?.text || this.preserve(copy.text)) this.remove(copy.key, copy.raw);
        } else if (!candidates.some(other => other.text === copy.text)) {
          candidates.push(copy);
        }
      }
      let chosen: Copy | undefined;
      if (record) {
        const based: Copy[] = [];
        for (const copy of candidates) {
          if (saveSummary(copy.text) && await this.isBasedOn(copy, record) &&
              !(isStarter(copy.text) && (saveSummary(record.save_data)?.beds ?? 0) > 1)) based.push(copy);
        }
        if (based.length === 1) chosen = based[0];
      } else {
        chosen = candidates.find(copy => saveSummary(copy.text));
      }
      if (signal.aborted || this.disposed) return;
      // Unacknowledged siblings remain exportable. Only delete a source after it has a safe copy.
      for (const copy of candidates) {
        if (copy !== chosen && this.preserve(copy.text)) this.remove(copy.key, copy.raw);
      }
      this.pruneHistory();
      if (record) this.remember(record);
      if (chosen) {
        const result = await this.gateway.write({
          mode: "save", operation: crypto.randomUUID(), revision: record?.revision ?? 0,
          generation: record?.generation ?? 0, text: chosen.text,
        }, signal);
        if (signal.aborted || this.disposed) return;
        if (result) {
          for (const copy of this.activeCopies().filter(copy => copy.text === chosen.text)) this.remove(copy.key, copy.raw);
          this.remember(result);
          this.start(result.save_data, "Farm saved");
          return;
        }
        const latest = await this.gateway.read(undefined, signal);
        if (signal.aborted || this.disposed) return;
        if (!latest) { this.offline(); return; }
        this.reconcile(latest, chosen.text);
        return;
      }
      if (!record && candidates.length) {
        this.publish("This browser’s farm could not be opened. Download your copy or import a valid farm.", true);
        return;
      }
      this.start(record?.save_data ?? null, record ? "Farm saved" : "Your new farm");
    } catch (error) {
      if (!signal.aborted && !this.disposed) this.offline(blockedMessage(error, "load"));
    } finally {
      this.backgroundRequest = undefined;
      this.finishRequest();
    }
  }

  checkpoint(text: string) {
    if (!this.live || this.disposed) return false;
    // The explicit final capture is the only checkpoint admitted during replacement.
    if (this.replacing && !this.capturingReplacement) return true;
    if (text === (this.pending ?? this.baseline) && !this.oversized) return true;
    if (!saveSummary(text)) {
      if (text.length > SUNPATCH_SAVE_BYTES || new TextEncoder().encode(text).length > SUNPATCH_SAVE_BYTES) {
        this.oversized = text;
        this.publish("This farm is larger than the account save limit. Download your browser progress before leaving or resetting.", false, true);
      }
      return false;
    }
    const recovered = this.oversized !== undefined;
    this.oversized = undefined;
    const first = this.pending === null, wasRetained = this.retained;
    this.pending = text;
    this.retained = this.retainPending();
    if (this.mergeBlocked || this.replacing) return true;
    if (first || recovered || wasRetained !== this.retained) {
      this.publish(this.retained ? this.online() ? "Saving farm…" : "Playing offline" :
        this.online() ? "Saving to your account…" : "Offline changes need an export.", false, !this.retained && !this.online());
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), debounce);
    return true;
  }

  private reconcile(record: CloudSave, local?: string) {
    const replaced = record.generation !== (this.cloud?.generation ?? 0);
    if (local && !sameSave(local, record.save_data) && (!replaced || local !== this.baseline)) {
      if (this.preserve(local)) this.clearJournal();
      else if (this.fallback !== local && this.live) {
        // Storage is unavailable and another unresolved copy already occupies the
        // in-memory backup. Keep the running session and its journal intact.
        this.mergeBlocked = true;
        this.publish("Export your browser progress before reopening the farm.", false, true);
        return;
      }
    } else this.clearJournal();
    this.mergeBlocked = false;
    this.remember(record);
    this.start(record.save_data, replaced ? "Your farm was updated on another device." :
      local ? "Account farm opened. Browser progress can be exported." : "Farm saved");
  }

  async flush(refresh = false) {
    if (this.busy || this.replacing || this.disposed || !this.live || !this.online() || (!refresh && this.pending === null)) return;
    const checkAccount = refresh || this.mergeBlocked || !this.verified || Boolean(this.proposal);
    const autosave = new AbortController();
    this.backgroundRequest = autosave;
    const { signal } = autosave;
    this.busy = true;
    try {
      if (checkAccount) {
        const latest = await this.gateway.read(undefined, signal);
        if (signal.aborted || this.disposed) return;
        if (latest && !saveSummary(latest.save_data)) {
          this.fallback ??= latest.save_data;
          this.publish("The account farm could not be read. Export your progress before replacing it.", false, true);
          return;
        }
        if (latest && latest.generation !== (this.cloud?.generation ?? 0)) {
          this.reconcile(latest, this.pending ?? undefined);
          return;
        }
        if (latest && this.proposal?.operation === latest.last_operation && this.proposal.text !== null &&
            sameSave(this.proposal.text, latest.save_data)) {
          this.acknowledge(latest, this.proposal.text);
        } else if (latest && latest.revision !== this.cloud?.revision) {
          if (this.offlineCopy && await this.isBasedOn(this.offlineCopy, latest)) {
            this.remember(latest);
            this.baseline = latest.save_data;
          } else if (!this.cloud || !sameSave(latest.save_data, this.cloud.save_data)) {
            if (this.pending && sameSave(this.pending, latest.save_data)) this.acknowledge(latest, this.pending);
            else this.reconcile(latest, this.pending ?? undefined);
            return;
          }
          this.remember(latest);
        }
        this.verified = true;
      }
      const submitted = this.pending;
      if (submitted === null) return;
      if (this.cloud && sameSave(this.cloud.save_data, submitted)) {
        this.acknowledge(this.cloud, submitted);
        return;
      }
      const proposal: SaveWrite = {
        mode: "save", operation: crypto.randomUUID(), revision: this.cloud?.revision ?? 0,
        generation: this.cloud?.generation ?? 0, text: submitted,
      };
      this.proposal = proposal;
      this.retained = this.retainPending();
      const result = await this.gateway.write(proposal, signal);
      if (signal.aborted || this.disposed) return;
      if (result) this.acknowledge(result, submitted);
      else {
        const latest = await this.gateway.read(undefined, signal);
        if (signal.aborted || this.disposed || !latest) return;
        if (!saveSummary(latest.save_data)) {
          this.fallback ??= latest.save_data;
          this.publish("The account farm could not be read. Export your progress before replacing it.", false, true);
          return;
        }
        if (sameSave(latest.save_data, submitted) && latest.generation === proposal.generation) this.acknowledge(latest, submitted);
        else this.reconcile(latest, this.pending ?? submitted);
      }
    } catch (error) {
      if (signal.aborted || this.disposed) return;
      const issue = blockedMessage(error, "save");
      this.publish(issue || (this.retained ? "Sync paused. Changes are saved in this browser." : "Sync paused. Export your farm to keep your changes."), false, !this.retained);
    } finally {
      this.backgroundRequest = undefined;
      this.finishRequest();
    }
  }

  private acknowledge(record: CloudSave, submitted: string) {
    if (this.pending === submitted) this.clearJournal();
    if (this.offlineCopy) {
      this.remove(this.offlineCopy.key, this.offlineCopy.raw);
      this.offlineCopy = undefined;
    }
    this.remember(record);
    this.baseline = record.save_data;
    this.proposal = undefined;
    if (this.fallback === submitted) this.fallback = undefined;
    if (this.pending === submitted) {
      this.pending = null;
      this.retained = true;
      // Legacy sources that were played offline are redundant after acknowledgment.
      const original = this.get(this.legacy);
      if (original === submitted) this.remove(this.legacy, original);
      if (!this.oversized) this.publish("Farm saved");
    } else {
      this.retained = this.retainPending();
      if (!this.oversized) {
        this.publish(this.retained ? "Saving farm…" : "Saving to your account…");
      }
    }
  }

  private getReplacementAttempt(): ReplacementAttempt | undefined {
    const raw = this.get(this.prefix + "replacement");
    const stored = raw && object(raw);
    if (this.replacementAttempt) return this.replacementAttempt;
    if (stored && (stored.mode === "reset" || stored.mode === "import") && typeof stored.operation === "string" &&
        typeof stored.generation === "number" && Number.isSafeInteger(stored.generation) && stored.generation >= 0)
      return { mode: stored.mode, operation: stored.operation, generation: stored.generation,
        ...(typeof stored.digest === "string" ? { digest: stored.digest } : {}) };
  }

  private setReplacementAttempt(attempt: ReplacementAttempt, clear = false) {
    const key = this.prefix + "replacement";
    const raw = JSON.stringify(attempt);
    this.replacementAttempt = clear ? undefined : attempt;
    if (clear) this.remove(key, raw);
    else this.put(key, raw);
  }

  async replace(mode: ReplacementMode, text: string | null, hooks: ReplacementHooks = {}) {
    if (mode === "import" && (!text || !saveSummary(text))) return "Choose a compatible Sunpatch farm file.";
    if (!this.online()) return "Connect to replace your farm. Your progress is unchanged.";
    if (this.replacing || this.disposed) return "A farm replacement is already in progress.";
    this.replacing = true;
    clearTimeout(this.timer);
    const replacement = new AbortController();
    this.replacementRequest = replacement;
    // The transport also has per-request deadlines.
    const deadline = setTimeout(() => replacement.abort(), 45000);
    const signal = replacement.signal;
    try {
      this.capturingReplacement = true;
      try {
        if (hooks.capture?.() === false || this.oversized)
          return "The latest farm could not be backed up. Download your browser progress or retry the capture before replacing it.";
      } catch {
        return "The game could not capture a backup. Reopen Farm Settings and try again.";
      } finally {
        this.capturingReplacement = false;
      }
      hooks.stage?.("checking");
      // Cancel browser-side loading or autosave I/O. The server can still commit a write, so
      // the reset must read the head and compare both revision and generation.
      if (this.busy) {
        const settled = new Promise<void>(resolve => { this.idle = resolve; });
        this.backgroundRequest?.abort();
        await settled;
      }
      if (this.disposed) return null;
      this.busy = true;
      let latest = await this.gateway.read("replace", signal);
      const previous = this.getReplacementAttempt();
      const generation = previous?.generation ?? this.cloud?.generation ?? latest?.generation ?? 0;
      const operation = previous?.operation ?? crypto.randomUUID();
      const digest = mode === "import" && text ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
        new TextEncoder().encode(text))), byte => byte.toString(16).padStart(2, "0")).join("") : undefined;
      const attempt = previous ?? { mode, operation, generation, ...(digest ? { digest } : {}) };
      let snapshot: string | null | undefined;
      let result: CloudSave | null = previous && latest?.last_operation === operation ? latest : null;
      if (previous && !result && (latest?.generation ?? 0) === generation &&
          (previous.mode !== mode || previous.digest !== digest))
        return "The previous replacement is still unconfirmed. Retry that same reset or import before starting a different one.";
      if (!result && mode === "reset" && latest?.has_backup && object(latest.save_data)?.sunpatchNewFarm === true &&
          !previous && (!this.cloud || this.cloud.generation === latest.generation)) result = latest;
      for (let retry = 0; retry < 3 && !result; retry++) {
        if (this.disposed) return null;
        if ((latest?.generation ?? 0) !== generation) {
          if (previous) this.setReplacementAttempt(previous, true);
          if (latest) this.reconcile(latest, this.pending ?? undefined);
          this.verified = true;
          return "Your account farm changed. Review it before replacing it.";
        }
        const ownWriteCommitted = latest && this.proposal?.operation === latest.last_operation &&
          this.proposal.text !== null && sameSave(this.proposal.text, latest.save_data);
        const ownsPending = this.cloud?.revision === latest?.revision || ownWriteCommitted;
        snapshot = ownsPending && this.pending ? this.pending : latest?.save_data ?? this.baseline ?? this.get(this.legacy);
        const request: SaveWrite = {
          mode, operation, revision: latest?.revision ?? 0, generation, text,
          // The database can copy its own row atomically. Only upload a backup
          // when it contains progress the server doesn't already hold.
          ...(snapshot && snapshot !== latest?.save_data && saveSummary(snapshot) ? { backup: snapshot } : {}),
        };
        hooks.stage?.("committing");
        this.setReplacementAttempt(attempt);
        try { result = await this.gateway.write(request, signal); }
        catch (error) {
          if (failureKind(error) !== "temporary") { this.setReplacementAttempt(attempt, true); throw error; }
          let current: CloudSave | null;
          try { current = await this.gateway.read("replace", signal); }
          catch { throw error; }
          if (current?.last_operation === operation) result = current;
          else {
            latest = current;
            continue;
          }
        }
        if (result) break;
        // A concurrent ordinary save is a new revision of the same farm.
        // A concurrent reset/import is a new farm and needs fresh consent.
        latest = await this.gateway.read("replace", signal);
      }
      if (this.disposed) return null;
      if (!result) return "The account farm is still changing. Try again after it finishes syncing.";
      this.setReplacementAttempt(attempt, true);
      if (previous && previous.mode !== mode) {
        this.reconcile(result, this.pending ?? undefined);
        return "Your previous replacement finished. Review the farm before starting another one.";
      }
      clearTimeout(this.timer);
      if (this.pending && this.pending !== snapshot && this.pending !== latest?.save_data) this.preserve(this.pending);
      for (const copy of this.activeCopies()) {
        if ((copy.generation ?? 0) >= result.generation) continue;
        if (copy.text === snapshot || copy.text === latest?.save_data || copy.text === this.baseline || this.preserve(copy.text))
          this.remove(copy.key, copy.raw);
      }
      // Leave a unique fork in its original journal if the recovery slots are full.
      this.journal = undefined;
      if (this.fallback === snapshot || this.fallback === latest?.save_data) this.fallback = undefined;
      this.mergeBlocked = false;
      this.verified = true;
      this.retained = true;
      this.remember(result);
      this.start(result.save_data, mode === "reset" ? "Farm reset" : "Farm imported");
      return null;
    } catch (error) {
      const issue = blockedMessage(error, "replace");
      if (!issue) this.verified = false;
      return issue || (mode === "reset"
        ? "The account did not confirm the reset. When connected, choose Reset farm again to check it without replacing your backup."
        : "The account did not confirm the import. When connected, choose the same farm file again to check it.");
    } finally {
      clearTimeout(deadline);
      this.replacementRequest = undefined;
      this.replacing = false;
      this.finishRequest();
    }
  }

  connect() {
    if (this.disposed || this.pulse !== undefined) return;
    this.pulse = setInterval(() => {
      if (this.live) void this.flush(!this.verified);
      else if (this.online()) void this.load();
    }, interval);
    void this.load();
  }

  reconnect() {
    if (!this.live) void this.load();
    else if (this.online()) void this.flush(true);
    else this.publish(this.retained ? "Playing offline" : "Offline changes need an export.", false, !this.retained);
  }

  storageChanged(key: string | null) {
    if (key === this.prefix + "mirror" && (this.head()?.generation ?? 0) > (this.cloud?.generation ?? 0)) this.reconnect();
  }

  close() {
    this.disposed = true;
    this.backgroundRequest?.abort();
    this.replacementRequest?.abort();
    clearTimeout(this.timer);
    clearInterval(this.pulse);
    this.recentCopies.clear();
  }
}
