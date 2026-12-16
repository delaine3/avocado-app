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
  try { return JSON.stringify(canonical(object(first))) === JSON.stringify(canonical(object(second))); }
  catch { return false; }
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
  private autosave?: AbortController;
  private idle?: () => void;
  private baseline: string | null = null;
  private pending: string | null = null;
  private proposal?: SaveWrite;
  private offlineCopy?: Copy;
  private journal?: string;
  private retained = true;
  private fallback?: string;
  private mergeBlocked = false;
  private view?: SaveView;
  private timer?: ReturnType<typeof setTimeout>;
  private pulse?: ReturnType<typeof setInterval>;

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
    if (raw === null) return;
    if (key === this.legacy) return { key, raw, text: raw, at: 0 };
    const data = object(raw) as CacheEntry | null;
    if (typeof data?.text !== "string") return;
    return { ...data, key, raw };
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
      exportAvailable: Boolean(this.fallback || !this.retained && !status.startsWith("Saving") || this.copies("safety:").length || this.copies("archive:").length),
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
    if (!this.put(key, JSON.stringify(copy))) return false;
    this.journal = key;
    return this.readCopy(key)?.owner === this.instance;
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
    this.busy = true;
    this.publish("Loading your farm…");
    try {
      const record = await this.gateway.read();
      if (this.disposed) return;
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
      if (this.disposed) return;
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
        });
        if (this.disposed) return;
        if (result) {
          for (const copy of this.activeCopies().filter(copy => copy.text === chosen.text)) this.remove(copy.key, copy.raw);
          this.remember(result);
          this.start(result.save_data, "Farm saved");
          return;
        }
        const latest = await this.gateway.read();
        if (this.disposed) return;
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
      if (!this.disposed) this.offline(blockedMessage(error, "load"));
    } finally {
      this.finishRequest();
    }
  }

  checkpoint(text: string) {
    if (!this.live || this.disposed) return false;
    if (text === (this.pending ?? this.baseline)) return true;
    if (!saveSummary(text)) return false;
    const first = this.pending === null, wasRetained = this.retained;
    this.pending = text;
    this.retained = this.retainPending();
    if (this.mergeBlocked) return true;
    if (first || wasRetained !== this.retained) {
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
    this.autosave = autosave;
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
      this.autosave = undefined;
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
      this.publish("Farm saved");
    } else {
      this.retained = this.retainPending();
    }
  }

  async replace(mode: "reset" | "import", text: string | null) {
    if (mode === "import" && (!text || !saveSummary(text))) return "Choose a compatible Sunpatch farm file.";
    if (!this.online()) return "Connect to replace your farm. Your progress is unchanged.";
    if (this.replacing || this.disposed) return "A farm replacement is already in progress.";
    this.replacing = true;
    try {
      // Cancel browser-side autosave I/O. The server can still commit it, so
      // the reset must read the head and compare both revision and generation.
      if (this.busy) {
        const settled = new Promise<void>(resolve => { this.idle = resolve; });
        this.autosave?.abort();
        await settled;
      }
      if (this.disposed) return null;
      this.busy = true;
      const operation = crypto.randomUUID();
      let latest = await this.gateway.read("replace");
      const generation = this.cloud?.generation ?? latest?.generation ?? 0;
      let snapshot: string | null | undefined;
      let result: CloudSave | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (this.disposed) return null;
        if ((latest?.generation ?? 0) !== generation) {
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
        try { result = await this.gateway.write(request); }
        catch (error) {
          if (failureKind(error) !== "temporary") throw error;
          let current: CloudSave | null;
          try { current = await this.gateway.read("replace"); }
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
        latest = await this.gateway.read("replace");
      }
      if (this.disposed) return null;
      if (!result) return "The account farm is still changing. Try again after it finishes syncing.";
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
      return issue || "The account did not confirm the change. Your farm will be checked again automatically.";
    } finally {
      this.replacing = false;
      this.finishRequest();
    }
  }

  connect() {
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
    this.autosave?.abort();
    clearTimeout(this.timer);
    clearInterval(this.pulse);
  }
}
