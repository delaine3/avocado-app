"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { SunpatchSaves, saveSummary, SUNPATCH_SAVE_BYTES, type CloudSave, type SaveView } from "../lib/sunpatch-saves";

type Launch = { account: string; run: string; text: string | null; canvas: boolean };
type CheckpointWindow = Window & {
  sunpatchCheckpoint?: (sender: Window, run: string, text: string) => boolean;
  sunpatchCapture?: () => void;
};

const loading: SaveView = { status: "Loading your farm…" };
const control = "min-h-11 cursor-pointer rounded-xl border border-[#aabc93] px-3 font-bold hover:bg-[#e8edcf]";

function download(text: string, label: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sunpatch-" + label + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function requestTimeout() {
  const controller = new AbortController();
  window.setTimeout(() => controller.abort(), 10000);
  return controller.signal;
}

type Props = {
  accountId: string;
  realPlantCount: number;
};

export default function SunpatchFarm({ accountId, realPlantCount }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [expanded, setExpanded] = useState(false);

  const [syncView, setView] = useState({ account: accountId, view: loading });
  const view = syncView.account === accountId ? syncView.view : loading;
  const [settings, setSettings] = useState(false);
  const [settingStatus, setSettingStatus] = useState("");
  const [replacing, setReplacing] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const [rendererIssue, setRendererIssue] = useState("");
  const [renderTrace, setRenderTrace] = useState<string[]>([]);
  const [session, setLaunch] = useState<Launch | null>(null);
  const launch = session?.account === accountId ? session : null;
  const active = useRef<Launch | null>(null);
  const latest = useRef<string | null>(null);
  const controller = useRef<SunpatchSaves | null>(null);
  const broadcast = useRef<BroadcastChannel | null>(null);

  const openGame = useCallback((text: string | null, canvas = false) => {
    const next = { account: accountId, run: crypto.randomUUID(), text, canvas };
    active.current = next;
    latest.current = text;
    setRendererIssue("");
    setLaunch(next);
  }, [accountId]);

  useEffect(() => {
    const saves = new SunpatchSaves(accountId, crypto.randomUUID(), () => window.localStorage, {
      async read() {
        const { data, error } = await supabase.rpc("read_sunpatch_v2", { p_account: accountId })
          .abortSignal(requestTimeout()).maybeSingle<CloudSave>();
        if (error) throw error;
        return data;
      },
      async write(request) {
        const commit = supabase.rpc("commit_sunpatch", {
          p_account: accountId, p_expected: request.revision, p_generation: request.generation,
          p_operation: request.operation, p_mode: request.mode, p_data: request.text, p_backup: request.backup,
        }).abortSignal(requestTimeout());
        if (request.mode === "save" && request.text !== null) {
          const { data, error } = await commit.select("revision,updated_at,schema_version,generation,last_operation,has_backup")
            .maybeSingle<Omit<CloudSave, "save_data">>();
          if (error) throw error;
          return data ? { ...data, save_data: request.text } : null;
        }
        const { data, error } = await commit.maybeSingle<CloudSave>();
        if (error) throw error;
        return data;
      },
    }, () => navigator.onLine, state => {
      setView({ account: accountId, view: state });
    }, openGame);
    controller.current = saves;

    const owner = window as CheckpointWindow;
    owner.sunpatchCheckpoint = (sender, run, raw) => {
      if (active.current?.account !== accountId || sender !== frame.current?.contentWindow || run !== active.current?.run) return false;
      if (!saves.checkpoint(raw)) return false;
      latest.current = raw;
      return true;
    };
    const reconnect = () => saves.reconnect();
    try {
      broadcast.current = new BroadcastChannel("avolog-sunpatch:" + accountId);
      broadcast.current.onmessage = reconnect;
    } catch {}
    const storageChanged = (event: StorageEvent) => saves.storageChanged(event.key);
    const checkpointOnHide = () => {
      if (document.visibilityState !== "hidden") { saves.reconnect(); return; }
      (frame.current?.contentWindow as CheckpointWindow | null)?.sunpatchCapture?.();
      void saves.flush();
    };
    document.addEventListener("visibilitychange", checkpointOnHide);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", reconnect);
    window.addEventListener("storage", storageChanged);
    saves.connect();
    return () => {
      saves.close();
      controller.current = null;
      broadcast.current?.close();
      broadcast.current = null;
      delete owner.sunpatchCheckpoint;
      document.removeEventListener("visibilitychange", checkpointOnHide);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", reconnect);
      window.removeEventListener("storage", storageChanged);
    };
  }, [accountId, openGame]);

  const initialize = useCallback(() => {
    const game = active.current;
    if (game) frame.current?.contentWindow?.postMessage({
      type: "AVO_FARM_LOAD_SAVE", run: game.run, text: game.text, canvas: game.canvas,
    }, window.location.origin);
  }, []);

  useEffect(() => {
    if (!launch) return;
    const usingCanvas = launch.canvas;
    let stage = "Connect game frame";
    let renderer = usingCanvas ? "Canvas requested" : "Automatic";
    const timer = window.setTimeout(() => {
      setRendererIssue(issue => issue || "The farm renderer has not finished loading.");
      setRenderTrace(traces => [...traces.slice(-1), "Stage · " + stage + "\nRenderer · " + renderer + "\nNo exception was reported."]);
    }, 20000);
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "AVO_FARM_EXIT_FULLSCREEN") setExpanded(false);
      if (event.data?.run !== active.current?.run) return;
      if (event.data.type === "AVO_FARM_RENDER_STAGE") {
        if (typeof event.data.stage === "string") stage = event.data.stage;
        if (typeof event.data.renderer === "string") renderer = event.data.renderer;
      }
      if (event.data.type === "AVO_FARM_RENDER_READY") {
        clearTimeout(timer);
        setRendererIssue("");
      }
      if (event.data.type === "AVO_FARM_RENDER_FAILED") {
        clearTimeout(timer);
        const trace = event.data.trace;
        if (typeof trace === "string") setRenderTrace(traces => [...traces.slice(-1), trace]);
        if (event.data.reason === "context" && !usingCanvas) {
          openGame(latest.current, true);
          return;
        }
        setRendererIssue("The world could not render. You can export your farm from Farm Settings.");
      }
    }
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [launch, openGame]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = priorOverflow; };
  }, [expanded]);

  function capture() {
    (frame.current?.contentWindow as CheckpointWindow | null)?.sunpatchCapture?.();
  }

  function exportFarm() {
    capture();
    const text = controller.current?.currentExport();
    if (text) download(text, "farm");
    else setSettingStatus("Open your farm before exporting it.");
  }

  async function exportPreviousFarm() {
    const { data, error } = await supabase.from("sunpatch_replacement_backups").select("save_data")
      .eq("user_id", accountId).abortSignal(requestTimeout()).maybeSingle<{ save_data: string }>();
    if (error || !data) { setSettingStatus("The previous farm couldn’t be downloaded. Try again when connected."); return; }
    download(data.save_data, "before-replacement");
  }

  async function replaceFarm(mode: "reset" | "import", text: string | null) {
    const saves = controller.current;
    if (!saves || replacing) return;
    const confirmation = mode === "reset"
      ? "Reset Sunpatch and start a new farm? Your previous farm will be kept as a backup. Your AvoLog plants and records stay as they are."
      : "Replace your Sunpatch farm with this file? Your current farm will be kept as a backup.";
    if (!window.confirm(confirmation)) return;
    capture();
    setReplacing(true);
    setSettingStatus("");
    try {
      const issue = await saves.replace(mode, text);
      if (!issue) broadcast.current?.postMessage("farm-replaced");
      setSettingStatus(issue ?? (mode === "reset" ? "Your new farm is ready." : "Your farm was imported."));
    } finally {
      setReplacing(false);
    }
  }

  async function importFarm(file?: File) {
    if (!file) return;
    if (file.size > 4 * SUNPATCH_SAVE_BYTES) {
      setSettingStatus("That file is too large for Sunpatch.");
      return;
    }
    try {
      const raw = await file.text();
      let text = raw;
      if (!saveSummary(text)) {
        const backup = JSON.parse(raw)?.sunpatchBackups;
        text = Array.isArray(backup) ? backup.find(item => typeof item === "string" && saveSummary(item)) ?? "" : "";
      }
      if (!saveSummary(text)) { setSettingStatus("Choose a compatible Sunpatch farm file."); return; }
      await replaceFarm("import", text);
    } catch {
      setSettingStatus("That file could not be read as a Sunpatch farm.");
    }
  }

  return (
    <main
      className={expanded
        ? "fixed inset-0 z-[1000] flex flex-col bg-[#e4efbc]"
        : "flex min-h-0 flex-1 flex-col bg-[#e4efbc]"}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#ccd5aa] bg-[#f5f3df] px-2 py-1.5 text-xs text-[#293c27] sm:px-5 sm:text-sm">
        <div className="flex items-center gap-3">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-xl px-2.5 font-bold hover:bg-[#e8edcf]">
            ← AvoLog
          </Link>
          {!expanded && <span className="hidden font-bold sm:inline">My Farm</span>}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {!expanded && <Link href="/" className="inline-flex min-h-11 items-center rounded-xl px-2.5 font-bold hover:bg-[#e8edcf]">
            Real plants ({realPlantCount})
          </Link>}
          <span role="status" className="max-w-48 font-medium">{view.status}</span>
          {launch?.canvas && <span className="font-medium">Compatibility graphics</span>}
          <button type="button" onClick={() => setSettings(open => !open)}
            className={control} aria-expanded={settings} aria-controls="sunpatch-settings">
            Farm Settings
          </button>
          <button type="button" onClick={() => setExpanded(open => !open)}
            aria-label={expanded ? "Exit full screen" : "Enter full screen"}
            className="min-h-11 cursor-pointer rounded-xl bg-[#355831] px-2.5 font-bold text-[#fff8e1] hover:bg-[#284e2d]">
            {expanded ? "↙ Exit full screen" : "⛶ Full screen"}
          </button>
        </div>
      </div>
      {settings && <section id="sunpatch-settings" aria-label="Farm Settings"
        className="shrink-0 border-b border-[#ccd5aa] bg-[#fff9e9] px-4 py-3 text-sm text-[#293c27]">
        <div className="flex flex-wrap gap-2">
          <button className={control} type="button" disabled={replacing} onClick={() => void replaceFarm("reset", null)}>Reset farm</button>
          <button className={control} type="button" disabled={replacing} onClick={exportFarm}>Export farm</button>
          <button className={control} type="button" disabled={replacing} onClick={() => importInput.current?.click()}>Import farm</button>
          <input ref={importInput} type="file" accept=".json,application/json" hidden onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void importFarm(file);
          }} />
        </div>
        {settingStatus && <p role="status" className="mt-2">{settingStatus}</p>}
        {view.hasBackup && <button className="mt-2 min-h-11 font-semibold underline" type="button"
          onClick={() => void exportPreviousFarm()}>Download farm from before the last reset or import</button>}
      </section>}
      {(view.unavailable || view.exportAvailable || rendererIssue) && <aside
        className="shrink-0 border-b border-[#ccd5aa] bg-[#fff9e9] px-4 py-2 text-sm text-[#293c27]">
        {view.unavailable && <button className={control} type="button" onClick={() => controller.current?.reconnect()}>Retry sync</button>}
        {view.exportAvailable && <button className={control} type="button" onClick={() => {
          const text = controller.current?.recoveryExport();
          if (text) download(text, "browser-progress");
        }}>Download browser progress</button>}
        {rendererIssue && <div role="alert" className="flex flex-wrap items-center gap-2">
          <span>{rendererIssue}</span>
          {launch && !launch.canvas && <button className={control} type="button"
            onClick={() => openGame(latest.current, true)}>Reopen with compatibility graphics</button>}
        </div>}
        {rendererIssue && renderTrace.length > 0 && <details>
          <summary className="cursor-pointer py-2 font-semibold">Graphics diagnostics</summary>
          <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#f2eddb] p-2 text-xs">{renderTrace.join("\n\n")}</pre>
        </details>}
      </aside>}
      {launch && <iframe
        key={launch.run}
        ref={frame}
        title="Sunpatch Farm"
        src="/games/sunpatch-simple/index.html?managed=1&v=save-reliability-1"
        onLoad={initialize}
        className={expanded
          ? "block min-h-0 w-full flex-1 border-0 bg-[#a9cd7b]"
          : "block h-[max(455px,calc(100dvh-130px))] w-full flex-1 border-0 bg-[#a9cd7b]"}
      />}
    </main>
  );
}
