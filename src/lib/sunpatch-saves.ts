export type CloudSave = { save_data: string; revision: number; updated_at: string; schema_version: number };
type BackupIssue = "quota" | "access" | "write";
type Attempt = { revision: number; digest: string };
export type SaveOption = { key: string; label: string; text: string; detail: string; baseRevision?: number; baseUpdatedAt?: string; attempted?: Attempt };
export type SaveView = {
  status: string;
  prompt: "loading" | "unavailable" | "conflict" | null;
  options: SaveOption[];
  cloud: CloudSave | null;
  backupIssue?: BackupIssue;
};
type Gateway = {
  read: () => Promise<CloudSave | null>;
  write: (text: string, revision: number, archive: boolean) => Promise<Omit<CloudSave, "save_data"> | null>;
};
type CacheEntry = { text: string; at: number; revision?: number; updatedAt?: string; baseRevision?: number; baseUpdatedAt?: string; attempted?: Attempt };
const maxSize = 1_048_576;
const pause = 2500;
const interval = 15000;

function object(text: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function sameSave(first: string | null, second: string | null) {
  if (first === second) return true;
  if (first === null || second === null) return false;
  const left = object(first), right = object(second);
  if (!left || !right) return false;
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object") {
      const entries = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
      return Object.fromEntries(entries.map(([key, child]) => [key, canonical(child)]));
    }
    return value;
  };
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}

async function fingerprint(text: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function saveSummary(text: string) {
  if (text.length > maxSize || (text.length > maxSize / 3 && new TextEncoder().encode(text).length > maxSize)) return null;
  const data = object(text);
  if (!data || !Number.isSafeInteger(data.version) || Number(data.version) < 1 ||
      !Number.isSafeInteger(data.coins) || Number(data.coins) < 0 ||
      !Number.isSafeInteger(data.unlocked) || Number(data.unlocked) < 1 || !Array.isArray(data.plots)) return null;
  return { beds: Number(data.unlocked), coins: Number(data.coins), version: Number(data.version) };
}

export class SunpatchSaves {
  private readonly prefix: string;
  private readonly legacy: string;
  private readonly journal: string;
  private readonly getStorage: () => Storage;
  private readonly gateway: Gateway;
  private readonly online: () => boolean;
  private readonly display: (view: SaveView) => void;
  private readonly launch: (text: string | null) => void;
  private cloud: CloudSave | null = null;
  private verified = false;
  private live = false;
  private disposed = false;
  private busy = false;
  private prompt: SaveView["prompt"] = "loading";
  private baseline: string | null = null;
  private pending: string | null = null;
  private conflictCopies: SaveOption[] = [];
  private baseRevision?: number;
  private baseUpdatedAt?: string;
  private attempted?: Attempt;
  private cachedPending = true;
  private backupIssue?: BackupIssue;
  private mirrorIssue?: BackupIssue;
  private timer?: ReturnType<typeof setTimeout>;
  private pulse?: ReturnType<typeof setInterval>;

  constructor(
    account: string,
    instance: string,
    getStorage: () => Storage,
    gateway: Gateway,
    online: () => boolean,
    display: (view: SaveView) => void,
    launch: (text: string | null) => void,
  ) {
    this.getStorage = getStorage;
    this.gateway = gateway;
    this.online = online;
    this.display = display;
    this.launch = launch;
    this.prefix = "avolog-sunpatch-recovery:" + account + ":";
    this.legacy = "avolog-sunpatch-simple-" + account + "-v1";
    this.journal = this.prefix + "pending:" + instance;
  }

  private get(key: string) {
    try { return this.getStorage().getItem(key); } catch { return null; }
  }

  private writeBrowser(key: string, text: string): BackupIssue | undefined {
    try { this.getStorage().setItem(key, text); }
    catch (error) {
      const name = (error as { name?: string } | null)?.name;
      return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" ? "quota" :
        name === "SecurityError" || name === "NotAllowedError" ? "access" : "write";
    }
  }

  private put(key: string, text: string) {
    return !this.writeBrowser(key, text);
  }

  private remove(key: string) {
    try { this.getStorage().removeItem(key); } catch {}
  }

  private keys() {
    try {
      const storage = this.getStorage();
      return Object.keys(storage).filter(key => key.startsWith(this.prefix));
    } catch { return []; }
  }

  private localOptions(includeArchived: boolean): SaveOption[] {
    const values: SaveOption[] = [];
    const legacy = this.get(this.legacy);
    if (legacy !== null && (includeArchived || legacy !== this.get(this.prefix + "legacy-seen"))) {
      values.push({ key: this.legacy, label: "Original browser save", text: legacy, detail: "" });
    }
    if (this.pending !== null) {
      values.push({ key: this.journal, label: "This session", text: this.pending, detail: "Unsynced progress", baseRevision: this.baseRevision, baseUpdatedAt: this.baseUpdatedAt, attempted: this.attempted });
    }
    for (const key of this.keys()) {
      const kind = key.slice(this.prefix.length).split(":")[0];
      if (!["pending", ...(includeArchived ? ["archive", "mirror"] : [])].includes(kind)) continue;
      const entry = object(this.get(key) ?? "") as CacheEntry | null;
      const archived = !includeArchived && kind === "pending"
        ? object(this.get(key.replace(":pending:", ":archive:")) ?? "") : null;
      if (typeof entry?.text !== "string" || archived?.text === entry.text ||
          (includeArchived ? values.some(value => value.text === entry.text) : values.some(value => value.key === key))) continue;
      values.push({
        key, label: kind === "pending" ? "Browser recovery" : kind === "archive" ? "Preserved browser copy" : "Last synced on this browser",
        text: entry.text, baseRevision: entry.baseRevision, baseUpdatedAt: entry.baseUpdatedAt, attempted: entry.attempted, detail: kind === "mirror" ? "" : new Date(entry.at).toLocaleString(),
      });
    }
    return values;
  }

  private publish(status: string) {
    if (!this.disposed) this.display({ status, prompt: this.prompt, options: this.localOptions(true), cloud: this.cloud, backupIssue: this.backupIssue ?? this.mirrorIssue });
  }

  private rememberCloud(record: CloudSave | null) {
    this.cloud = record;
    this.verified = true;
    if (record) {
      const key = this.prefix + "mirror";
      const mirror = object(this.get(key) ?? "");
      if (Number(mirror?.revision ?? 0) <= record.revision) {
        this.mirrorIssue = this.writeBrowser(key, JSON.stringify({ text: record.save_data, at: Date.parse(record.updated_at), revision: record.revision, updatedAt: record.updated_at }));
      }
    }
  }

  private preserveOriginal() {
    const legacy = this.get(this.legacy);
    if (legacy !== null) this.put(this.prefix + "legacy-seen", legacy);
  }

  private start(text: string | null) {
    this.live = true;
    this.prompt = null;
    this.baseline = text;
    this.baseRevision = this.verified ? this.cloud?.revision : undefined;
    this.baseUpdatedAt = this.verified ? this.cloud?.updated_at : undefined;
    this.pending = null;
    this.attempted = undefined;
    this.conflictCopies = [];
    this.launch(text);
    this.publish(this.verified ? text === null ? "New account farm" : "Saved to account" : "Offline · browser recovery");
  }

  async load() {
    if (this.busy || this.disposed || this.live) return;
    this.busy = true;
    this.prompt = "loading";
    this.publish("Checking account save…");
    try {
      const record = await this.gateway.read();
      if (this.disposed) return;
      this.rememberCloud(record);
      const copies = this.localOptions(false);
      if (!record) {
        const mirror = this.localOptions(true).find(option => option.key === this.prefix + "mirror");
        if (mirror && !copies.some(option => option.text === mirror.text)) copies.push(mirror);
      }
      const digest = record && copies.some(option => option.attempted?.revision === record.revision)
        ? await fingerprint(record.save_data) : null;
      if (this.disposed) return;
      const descendsFromCloud = (option: SaveOption) => Boolean(record && (
        option.baseRevision === record.revision && option.baseUpdatedAt === record.updated_at ||
        digest && option.attempted?.revision === record.revision && option.attempted.digest === digest));
      const local: SaveOption[] = [];
      for (const copy of copies) {
        if (!saveSummary(copy.text) || sameSave(copy.text, record?.save_data ?? null)) continue;
        const index = local.findIndex(option => sameSave(option.text, copy.text));
        if (index < 0) local.push(copy);
        else if (descendsFromCloud(copy)) local[index] = copy;
      }
      if (record) {
        for (const option of copies.filter(option => sameSave(option.text, record.save_data))) {
          if (option.key.startsWith(this.prefix + "pending:")) this.markArchived(option.key, option.text);
        }
      }
      if (!record && !local.length && copies.length) {
        this.prompt = "unavailable";
        this.publish("The browser save needs recovery");
      } else if (local.length === 1 && descendsFromCloud(local[0])) {
        await this.restore(local[0], false);
      } else if (local.length && (record || local.length > 1)) {
        this.prompt = "conflict";
        this.conflictCopies = copies;
        this.publish("Choose a save · both copies preserved");
      } else if (local.length) {
        await this.restore(local[0], false);
      } else {
        if (record) this.preserveOriginalIfMatching(record.save_data);
        this.start(record?.save_data ?? null);
      }
    } catch {
      if (this.disposed) return;
      const mirror = object(this.get(this.prefix + "mirror") ?? "") as CacheEntry | null;
      if (mirror?.text && saveSummary(mirror.text)) {
        const copies = this.localOptions(false).filter(option => saveSummary(option.text) && !sameSave(option.text, mirror.text));
        const pending = copies[0];
        if (!pending || (pending.baseRevision === mirror.revision && pending.baseUpdatedAt === mirror.updatedAt &&
          copies.every(copy => sameSave(copy.text, pending.text)))) {
          this.verified = false;
          this.start(pending?.text ?? mirror.text);
          this.baseline = mirror.text;
          this.baseRevision = mirror.revision;
          this.baseUpdatedAt = mirror.updatedAt;
          if (pending) {
            this.checkpoint(pending.text);
            if (this.cachedPending) this.markArchived(pending.key, pending.text);
          }
          return;
        }
      }
      this.prompt = "unavailable";
      this.publish(this.online() ? "Save sync failed" : "Offline · account save unavailable");
    } finally {
      this.busy = false;
    }
  }

  private preserveOriginalIfMatching(text: string) {
    if (sameSave(this.get(this.legacy), text)) this.preserveOriginal();
  }

  async choose(option: SaveOption | "cloud") {
    if (this.disposed || this.busy || !this.verified || !this.prompt) return;
    this.busy = true;
    try {
      if (option === "cloud" || sameSave(option.text, this.cloud?.save_data ?? null)) {
        if (!this.cloud) return;
        if (!this.archiveLocal(this.reviewedCopies())) return;
        this.start(this.cloud.save_data);
      } else {
        await this.restore(option, true);
      }
    } catch {
      this.publish("Save sync failed · copies are still available");
    } finally {
      this.busy = false;
    }
  }

  private retainPending() {
    if (this.pending === null) return true;
    this.backupIssue = this.writeBrowser(this.journal, JSON.stringify({
      text: this.pending, at: Date.now(), baseRevision: this.baseRevision, baseUpdatedAt: this.baseUpdatedAt, attempted: this.attempted,
    }));
    this.cachedPending = !this.backupIssue;
    return this.cachedPending;
  }

  private markArchived(key: string, expected: string) {
    const entry = this.get(key);
    if (entry === null || object(entry)?.text !== expected) return;
    // Preserve the previous backup if an active tab changes its journal again.
    const archive = key.replace(":pending:", ":archive:");
    const previous = this.get(archive);
    if (previous !== null && object(previous)?.text !== expected && !this.put(archive + ":" + Date.now(), previous)) return;
    if (this.put(archive, entry) && key === this.journal) this.remove(key);
  }

  private reviewedCopies() {
    // Checkpoints from the running game continue during review. Archive its latest state on explicit resolution.
    const copies = this.conflictCopies.filter(copy => copy.key !== this.journal);
    if (this.pending !== null) copies.push({ key: this.journal, text: this.pending, label: "This session", detail: "" });
    return copies;
  }

  private archiveLocal(copies: SaveOption[]) {
    if (!this.retainPending()) {
      this.publish("Browser backup unavailable · export this session before switching saves");
      return false;
    }
    for (const copy of copies) {
      if (copy.key.startsWith(this.prefix + "pending:")) this.markArchived(copy.key, copy.text);
      if (copy.key === this.legacy) this.preserveOriginalIfMatching(copy.text);
    }
    return true;
  }

  private async restore(option: SaveOption, selected: boolean) {
    const summary = saveSummary(option.text);
    if (!summary) return;
    if (summary.beds === 1 && (saveSummary(this.cloud?.save_data ?? "")?.beds ?? 0) > 1) {
      this.prompt = "conflict";
      this.publish("A starter farm cannot replace the expanded account estate");
      return;
    }
    if (selected && !this.retainPending()) {
      this.publish("Browser backup unavailable · export this session before switching saves");
      return;
    }
    const result = await this.gateway.write(option.text, this.cloud?.revision ?? 0, selected);
    if (this.disposed) return;
    if (!result) {
      await this.conflict();
      return;
    }
    this.rememberCloud({ ...result, save_data: option.text });
    if (selected) this.archiveLocal(this.reviewedCopies());
    else if (option.key.startsWith(this.prefix + "pending:")) this.markArchived(option.key, option.text);
    this.preserveOriginalIfMatching(option.text);
    this.start(option.text);
  }

  playOffline(option: SaveOption) {
    if (this.prompt !== "unavailable" || !saveSummary(option.text)) return;
    this.verified = false;
    this.start(option.text);
  }

  checkpoint(text: string) {
    if (!this.live || this.disposed) return false;
    if (text === (this.pending ?? this.baseline)) return true;
    if (!saveSummary(text)) return false;
    const alreadyPending = this.pending !== null;
    const priorIssue = this.backupIssue;
    this.pending = text;
    this.retainPending();
    if (this.prompt === "conflict") {
      if (!alreadyPending || priorIssue !== this.backupIssue) this.publish(this.cachedPending ?
        "Sync paused · progress kept in this browser" : "Browser backup unavailable · keep this page open");
      return true;
    }
    if (!alreadyPending || priorIssue !== this.backupIssue) {
      this.publish(!this.online() ? this.offlineStatus() :
        this.cachedPending ? "Saving…" : "Browser backup unavailable · keep this page open");
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), pause);
    return true;
  }

  private offlineStatus() {
    return this.pending === null ? "Offline · browser recovery available" :
      this.cachedPending ? "Offline · changes kept in this browser" : "Offline · browser backup unavailable";
  }

  connect() {
    this.pulse = setInterval(() => {
      if (this.live) void this.flush();
      else if (this.prompt === "unavailable" && this.online()) void this.load();
    }, interval);
    void this.load();
  }

  reconnect() {
    if (this.live) {
      if (!this.online()) this.publish(this.offlineStatus());
      else if (this.pending === null && this.verified) this.publish("Saved to account");
      else void this.flush();
    } else if (this.prompt !== "conflict") void this.load();
  }

  async review() {
    if (this.busy || !this.live || this.disposed) return;
    this.busy = true;
    try {
      await this.conflict();
    } catch {
      this.publish("Save sync failed · browser copies available");
    } finally {
      this.busy = false;
    }
  }

  async flush() {
    if (this.busy || this.disposed || !this.live || this.prompt === "conflict" || this.pending === null) return;
    if (!this.online()) {
      if (!this.cachedPending) this.retainPending();
      this.publish(this.offlineStatus());
      return;
    }
    this.busy = true;
    const submitted = this.pending;
    this.publish("Saving…");
    try {
      if (!this.verified) {
        const record = await this.gateway.read();
        if (this.disposed) return;
        this.rememberCloud(record);
        if (record && !sameSave(record.save_data, this.baseline) && !sameSave(record.save_data, submitted)) {
          await this.conflict(record);
          return;
        }
      }
      if (this.attempted) {
        const latest = await this.gateway.read();
        if (this.disposed) return;
        if (latest && latest.revision === this.attempted.revision &&
            await fingerprint(latest.save_data) === this.attempted.digest) {
          if (this.disposed) return;
          this.rememberCloud(latest);
          this.baseline = latest.save_data;
          this.baseRevision = latest.revision;
          this.baseUpdatedAt = latest.updated_at;
        }
      }
      let result = this.cloud && sameSave(this.cloud.save_data, submitted) ? this.cloud :
        await this.writeCheckpoint(submitted, this.cloud?.revision ?? 0);
      if (this.disposed) return;
      if (!result) {
        const latest = await this.gateway.read();
        if (this.disposed) return;
        if (latest && sameSave(latest.save_data, submitted)) result = latest;
        else if (latest && sameSave(latest.save_data, this.baseline)) {
          result = await this.writeCheckpoint(submitted, latest.revision);
          if (this.disposed) return;
          if (!result) { await this.conflict(); return; }
        } else {
          await this.conflict(latest);
          return;
        }
      }
      // An acknowledged journal is redundant. Release its space before replacing the offline mirror.
      if (this.pending === submitted) this.remove(this.journal);
      this.rememberCloud({ ...result, save_data: submitted });
      this.attempted = undefined;
      this.baseline = submitted;
      this.baseRevision = this.cloud?.revision;
      this.baseUpdatedAt = this.cloud?.updated_at;
      if (this.pending === submitted) {
        this.pending = null;
        this.cachedPending = true;
        this.backupIssue = undefined;
        this.publish("Saved to account");
      } else {
        this.retainPending();
        this.publish("Saving…");
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), pause);
      }
    } catch {
      this.publish("Save sync failed · retrying");
    } finally {
      this.busy = false;
    }
  }

  private async writeCheckpoint(text: string, revision: number) {
    this.attempted = { revision: revision + 1, digest: await fingerprint(text) };
    if (this.disposed) return null;
    this.retainPending();
    return this.gateway.write(text, revision, false);
  }

  private async conflict(record?: CloudSave | null) {
    const latest = record === undefined ? await this.gateway.read() : record;
    if (this.disposed) return;
    this.rememberCloud(latest);
    this.conflictCopies = this.localOptions(false);
    this.prompt = "conflict";
    this.publish("Save changed on another device · choose a copy");
  }

  close() {
    this.disposed = true;
    clearTimeout(this.timer);
    clearInterval(this.pulse);
  }
}
