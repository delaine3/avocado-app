"use client";

import Link from "next/link";
import "./sunpatch-shell.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { sunpatchSaveGateway } from "../lib/sunpatch-save-gateway";
import { SunpatchSaves, saveSummary, SUNPATCH_SAVE_BYTES, type SaveView } from "../lib/sunpatch-saves";

type Launch = { account: string; run: string; text: string | null; canvas: boolean };
type CheckpointWindow = Window & {
  sunpatchCheckpoint?: (sender: Window, run: string, text: string) => boolean;
  sunpatchCapture?: () => boolean | undefined;
  sunpatchPauseCheckpoints?: (paused: boolean) => void;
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
  const shell = useRef<HTMLElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);

  const [syncView, setView] = useState({ account: accountId, view: loading });
  const view = syncView.account === accountId ? syncView.view : loading;
  const [settings, setSettings] = useState(false);
  const [settingsHud, setSettingsHud] = useState<{ coins: string; time: string } | null>(null);
  const [settingStatus, setSettingStatus] = useState("");
  const [replacing, setReplacing] = useState(false);
  const replacementBusy = useRef(false);
  const [replacementError, setReplacementError] = useState(false);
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
    const saves = new SunpatchSaves(accountId, crypto.randomUUID(), () => window.localStorage,
      sunpatchSaveGateway(supabase, accountId, "/api/sunpatch/replacement"), () => navigator.onLine, state => {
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
      if (replacementBusy.current) return;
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
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || replacementBusy.current) return;
      if (settings) {
        setSettings(false);
        settingsButton.current?.focus();
      } else setExpanded(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [settings]);

  useEffect(() => {
    const element = shell.current;
    const viewport = window.visualViewport;
    if (!element || !viewport) return;
    const resize = () => {
      // Safari may report the previous orientation's visual viewport during rotation.
      // Use dynamic CSS sizing at normal zoom and follow the visible area when zoomed.
      const zoomed = viewport.scale > 1.01;
      element.style.setProperty("--farm-view-height", zoomed ? viewport.height + "px" : "100dvh");
      element.style.setProperty("--farm-view-width", zoomed ? viewport.width + "px" : "100%");
      element.style.setProperty("--farm-view-top", zoomed ? viewport.offsetTop + "px" : "0px");
      element.style.setProperty("--farm-view-left", zoomed ? viewport.offsetLeft + "px" : "0px");
      if (element.dataset.immersive !== "true") {
        const top = Math.max(0, element.getBoundingClientRect().top - viewport.offsetTop);
        element.style.setProperty("--farm-embedded-height", Math.max(0, viewport.height - top) + "px");
      }
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [expanded]);

  useEffect(() => {
    if (!settings || !launch) return;
    const readHud = () => {
      const game = frame.current?.contentDocument;
      const coins = game?.getElementById("coin")?.textContent;
      const time = game?.querySelector("#farmDay > span")?.textContent;
      if (coins && time) setSettingsHud(current => current?.coins === coins && current.time === time ? current : { coins, time });
    };
    readHud();
    const timer = window.setInterval(readHud, 500);
    return () => { window.clearInterval(timer); setSettingsHud(null); };
  }, [settings, launch]);

  useEffect(() => {
    if (!expanded) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = priorOverflow; };
  }, [expanded]);

  function capture() {
    return (frame.current?.contentWindow as CheckpointWindow | null)?.sunpatchCapture?.();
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
    if (!saves || replacementBusy.current) return;
    const confirmation = mode === "reset"
      ? "Reset Sunpatch and start a new farm? Your previous farm will be kept as a backup. Your AvoLog plants and records stay as they are."
      : "Replace your Sunpatch farm with this file? Your current farm will be kept as a backup.";
    if (!window.confirm(confirmation)) return;
    replacementBusy.current = true;
    setReplacing(true);
    setReplacementError(false);
    setSettingStatus(mode === "reset" ? "Preparing farm reset…" : "Preparing farm import…");
    const game = frame.current?.contentWindow as CheckpointWindow | null;
    try {
      const issue = await saves.replace(mode, text, {
        capture: () => {
          game?.sunpatchPauseCheckpoints?.(true);
          return capture();
        },
        stage: stage => setSettingStatus(stage === "checking" ? "Checking your account farm…" :
          mode === "reset" ? "Backing up your farm and creating a new one…" : "Backing up and importing your farm…"),
      });
      setReplacementError(Boolean(issue));
      setSettingStatus(issue ?? (mode === "reset" ? "Your new farm is ready." : "Your farm was imported."));
      if (!issue) {
        try { broadcast.current?.postMessage("farm-replaced"); } catch {}
      }
    } catch {
      setReplacementError(true);
      setSettingStatus("The farm change could not be confirmed. Check your connection and try again from Farm Settings.");
    } finally {
      // The old frame may already be unloading after an acknowledged reset.
      try { game?.sunpatchPauseCheckpoints?.(false); } catch {}
      replacementBusy.current = false;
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

  function exportBrowserProgress() {
    capture();
    const text = controller.current?.recoveryExport();
    if (text) download(text, "browser-progress");
    else setSettingStatus("There is no separate browser copy to export.");
  }

  const syncLabel = view.unavailable ? "Load paused" : view.needsBackup ? "Save needs attention" :
    /^Saving/.test(view.status) ? "Saving…" : /offline/i.test(view.status) ? "Offline" :
    view.status === "Farm saved" ? "Saved" : /sync paused/i.test(view.status) ? "Sync paused" : "Save status";

  return (
    <main ref={shell} className="sunpatch-shell flex min-h-0 flex-col bg-[#e4efbc]"
      data-immersive={expanded ? "true" : undefined}>
      <header className="sunpatch-shell-bar border-b border-[#ccd5aa] bg-[#f5f3df] text-xs text-[#293c27] sm:text-sm">
        <Link href="/" className="sunpatch-home min-h-11 items-center rounded-xl px-2 font-bold hover:bg-[#e8edcf]">
          ← AvoLog
        </Link>
        {!expanded && <Link href="/" className="sunpatch-real-plants min-h-11 items-center rounded-xl px-2 font-bold hover:bg-[#e8edcf]">
          Real plants ({realPlantCount})
        </Link>}
        <button type="button" className="sunpatch-sync-indicator"
          title={replacing || replacementError ? settingStatus : view.status} onClick={() => setSettings(true)}>
          <span role={view.needsBackup || view.unavailable ? "alert" : "status"}>{replacing ? "Farm change in progress…" : replacementError ? "Check farm change" : syncLabel}</span>
        </button>
        <button ref={settingsButton} type="button" disabled={replacing} onClick={() => setSettings(open => !open)}
          className={control} aria-expanded={settings} aria-controls="sunpatch-settings">
          Farm Settings
        </button>
        <button type="button" onClick={() => setExpanded(open => !open)}
          aria-label={expanded ? "Exit full screen" : "Enter full screen"}
          className="min-h-11 cursor-pointer rounded-xl bg-[#355831] px-2 font-bold text-[#fff8e1] hover:bg-[#284e2d]">
          {expanded ? "↙ Exit full screen" : "⛶ Full screen"}
        </button>
      </header>
      <div className="sunpatch-play-area">
        {launch && <iframe
          key={launch.run}
          ref={frame}
          title="Sunpatch Farm"
          src="/games/sunpatch-simple/index.html?managed=1&v=save-replacement-2"
          onLoad={initialize}
          inert={settings || replacing}
          className="sunpatch-game-frame block w-full border-0 bg-[#a9cd7b]"
        />}
        {!launch && !settings && <div className="sunpatch-launch-status" role="status">
          <p>{view.status}</p>
          {view.unavailable && <button className={control} type="button" onClick={() => controller.current?.reconnect()}>Retry loading</button>}
        </div>}
        {rendererIssue && !settings && <div className="sunpatch-launch-status" role="alert">
          <p>{rendererIssue}</p>
          <button className={control} type="button" onClick={() => setSettings(true)}>Open Farm Settings</button>
        </div>}
        {settings && <section id="sunpatch-settings" aria-labelledby="sunpatch-settings-title"
          className="sunpatch-settings border-[#ccd5aa] bg-[#fff9e9] text-sm text-[#293c27]">
          <header>
            <h2 id="sunpatch-settings-title" className="font-bold">Farm Settings</h2>
            {settingsHud && <span className="sunpatch-settings-hud">
              <time>{settingsHud.time}</time>
              <span aria-label={settingsHud.coins + " gold"}>
                {/* The game and Settings use the same small, local coin sprite. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/games/sunpatch-simple/sprites/gold_coin.webp" alt="" width={17} height={17} />
                {settingsHud.coins}
              </span>
            </span>}
            <button className={control} type="button" disabled={replacing} onClick={() => { setSettings(false); settingsButton.current?.focus(); }}>Close</button>
          </header>
          <div className="sunpatch-settings-content">
            {settingStatus && <p className="font-semibold" role={replacementError ? "alert" : "status"}>{settingStatus}</p>}
            {!replacing && !replacementError && <p role={view.needsBackup || view.unavailable ? "alert" : "status"}>{view.status}</p>}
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
            {(view.exportAvailable || view.hasBackup || view.unavailable || view.needsBackup) && <details open={view.needsBackup || undefined}>
              <summary className="cursor-pointer py-2 font-semibold">Save recovery</summary>
              <div className="flex flex-wrap gap-2">
                <button className={control} type="button" disabled={replacing} onClick={() => controller.current?.reconnect()}>Retry sync</button>
                {view.exportAvailable && <button className={control} type="button" disabled={replacing} onClick={exportBrowserProgress}>Download browser progress</button>}
                {view.hasBackup && <button className={control} type="button" disabled={replacing}
                  onClick={() => void exportPreviousFarm()}>Download farm from before the last reset or import</button>}
              </div>
            </details>}
            {launch?.canvas && <p>Compatibility graphics</p>}
            {rendererIssue && <div role="alert" className="flex flex-wrap items-center gap-2">
              <span>{rendererIssue}</span>
              {launch && !launch.canvas && <button className={control} type="button"
                onClick={() => openGame(latest.current, true)}>Reopen with compatibility graphics</button>}
            </div>}
            {renderTrace.length > 0 && <details>
              <summary className="cursor-pointer py-2 font-semibold">Graphics diagnostics</summary>
              <pre className="whitespace-pre-wrap break-all rounded-lg bg-[#f2eddb] p-2 text-xs">{renderTrace.join("\n\n")}</pre>
            </details>}
          </div>
        </section>}
      </div>
    </main>
  );
}
