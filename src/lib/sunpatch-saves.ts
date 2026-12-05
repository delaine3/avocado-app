export type CloudSave = { save_data: string; revision: number; updated_at: string; schema_version: number };
export type SaveOption = { key: string; label: string; text: string; detail: string };
export type SaveView = {
  status: string;
  prompt: "loading" | "unavailable" | "conflict" | null;
  options: SaveOption[];
  cloud: CloudSave | null;
};
type Gateway = {
  read: () => Promise<CloudSave | null>;
  write: (text: string, revision: number, archive: boolean) => Promise<Omit<CloudSave, "save_data"> | null>;
};
type CacheEntry = { text: string; at: number; revision?: number };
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

export function saveSummary(text: string) {
  const data = object(text);
  if (!data || text.length > maxSize || !Number.isSafeInteger(data.version) || Number(data.version) < 1 ||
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
  private cachedPending = true;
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

  private put(key: string, text: string) {
    try { this.getStorage().setItem(key, text); return true; } catch { return false; }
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
      values.push({ key: this.journal, label: "This session", text: this.pending, detail: "Unsynced progress" });
    }
    for (const key of this.keys()) {
      const kind = key.slice(this.prefix.length).split(":")[0];
      if (!["pending", ...(includeArchived ? ["archive", "mirror"] : [])].includes(kind)) continue;
      const entry = object(this.get(key) ?? "") as CacheEntry | null;
      const archived = !includeArchived && kind === "pending"
        ? object(this.get(key.replace(":pending:", ":archive:")) ?? "") : null;
      if (typeof entry?.text !== "string" || archived?.text === entry.text ||
          values.some(value => value.text === entry.text)) continue;
      values.push({
        key, label: kind === "pending" ? "Browser recovery" : kind === "archive" ? "Preserved browser copy" : "Last synced on this browser",
        text: entry.text, detail: kind === "mirror" ? "" : new Date(entry.at).toLocaleString(),
      });
    }
    return values;
  }

  private publish(status: string) {
    if (!this.disposed) this.display({ status, prompt: this.prompt, options: this.localOptions(true), cloud: this.cloud });
  }

  private rememberCloud(record: CloudSave | null) {
    this.cloud = record;
    this.verified = true;
    if (record) {
      const key = this.prefix + "mirror";
      const mirror = object(this.get(key) ?? "");
      if (Number(mirror?.revision ?? 0) <= record.revision) {
        this.put(key, JSON.stringify({ text: record.save_data, at: Date.parse(record.updated_at), revision: record.revision }));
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
    this.pending = null;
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
      const local = copies.filter(option => saveSummary(option.text) && option.text !== record?.save_data);
      if (!record && !local.length && copies.length) {
        this.prompt = "unavailable";
        this.publish("The browser save needs recovery");
      } else if (local.length && (record || local.length > 1)) {
        this.prompt = "conflict";
        this.publish("Choose a save · both copies preserved");
      } else if (local.length) {
        await this.restore(local[0], false);
      } else {
        if (record) this.preserveOriginalIfMatching(record.save_data);
        this.start(record?.save_data ?? null);
      }
    } catch {
      this.prompt = "unavailable";
      this.publish(this.online() ? "Save sync failed" : "Offline · account save unavailable");
    } finally {
      this.busy = false;
    }
  }

  private preserveOriginalIfMatching(text: string) {
    if (this.get(this.legacy) === text) this.preserveOriginal();
  }

  async choose(option: SaveOption | "cloud") {
    if (this.disposed || this.busy || !this.verified || !this.prompt) return;
    this.busy = true;
    try {
      if (option === "cloud" || option.text === this.cloud?.save_data) {
        if (!this.cloud) return;
        if (!this.archiveLocal()) return;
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
    if (this.pending === null || this.put(this.journal, JSON.stringify({ text: this.pending, at: Date.now() }))) return true;
    this.publish("Browser backup is unavailable · export the unsynced copy for recovery");
    return false;
  }

  private markArchived(key: string) {
    const entry = this.get(key);
    if (entry === null) return;
    // A different tab can still be writing to its journal.
    if (this.put(key.replace(":pending:", ":archive:"), entry) && key === this.journal) this.remove(key);
  }

  private archiveLocal() {
    if (!this.retainPending()) return false;
    for (const key of this.keys().filter(key => key.startsWith(this.prefix + "pending:"))) this.markArchived(key);
    this.preserveOriginal();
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
    if (selected && !this.retainPending()) return;
    const result = await this.gateway.write(option.text, this.cloud?.revision ?? 0, selected);
    if (this.disposed) return;
    if (!result) {
      await this.conflict();
      return;
    }
    this.rememberCloud({ ...result, save_data: option.text });
    if (selected) this.archiveLocal();
    else if (option.key.startsWith(this.prefix + "pending:")) this.markArchived(option.key);
    this.preserveOriginalIfMatching(option.text);
    this.start(option.text);
  }

  playOffline(option: SaveOption) {
    if (this.prompt !== "unavailable" || !saveSummary(option.text)) return;
    this.verified = false;
    this.start(option.text);
  }

  checkpoint(text: string) {
    if (!this.live || this.disposed || !saveSummary(text) || text === (this.pending ?? this.baseline)) return;
    const alreadyPending = this.pending !== null;
    const priorCache = this.cachedPending;
    this.pending = text;
    this.cachedPending = this.put(this.journal, JSON.stringify({ text, at: Date.now() }));
    if (!alreadyPending || priorCache !== this.cachedPending) {
      this.publish(!this.online() ? this.offlineStatus() :
        this.cachedPending ? "Saving…" : "Browser backup unavailable · keep this page open");
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), pause);
  }

  private offlineStatus() {
    return this.pending === null ? "Offline · browser recovery available" :
      this.cachedPending ? "Offline · changes kept in this browser" : "Offline · browser backup unavailable";
  }

  connect() {
    this.pulse = setInterval(() => void this.flush(), interval);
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
    if (this.busy || this.disposed || !this.live || this.pending === null) return;
    if (!this.online()) { this.publish(this.offlineStatus()); return; }
    this.busy = true;
    const submitted = this.pending;
    this.publish("Saving…");
    try {
      if (!this.verified) {
        const record = await this.gateway.read();
        if (this.disposed) return;
        this.rememberCloud(record);
        if (record && record.save_data !== this.baseline) {
          await this.conflict(record);
          return;
        }
      }
      const result = await this.gateway.write(submitted, this.cloud?.revision ?? 0, false);
      if (this.disposed) return;
      if (!result) {
        const latest = await this.gateway.read();
        if (this.disposed) return;
        if (latest?.save_data !== submitted) {
          await this.conflict(latest);
          return;
        }
        this.rememberCloud(latest);
      } else this.rememberCloud({ ...result, save_data: submitted });
      this.baseline = submitted;
      if (this.pending === submitted) {
        this.pending = null;
        this.remove(this.journal);
        this.publish("Saved to account");
      } else {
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

  private async conflict(record?: CloudSave | null) {
    if (this.live) this.live = false;
    this.verified = false;
    this.prompt = "unavailable";
    this.publish("Save changed on another device · checking copies…");
    const latest = record === undefined ? await this.gateway.read() : record;
    if (this.disposed) return;
    this.rememberCloud(latest);
    this.prompt = "conflict";
    this.publish("Save changed on another device · choose a copy");
  }

  close() {
    this.disposed = true;
    clearTimeout(this.timer);
    clearInterval(this.pulse);
  }
}
