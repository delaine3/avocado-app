"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { SunpatchSaves, saveSummary, type CloudSave, type SaveView } from "../lib/sunpatch-saves";

type Launch = { account: string; run: string; text: string | null; canvas: boolean };
type CheckpointWindow = Window & {
  sunpatchCheckpoint?: (sender: Window, run: string, text: string) => boolean;
  sunpatchCapture?: () => void;
};

const loading: SaveView = { status: "Checking account save…", prompt: "loading", options: [], cloud: null };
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

function description(text: string) {
  const farm = saveSummary(text);
  return farm ? farm.beds + " beds · " + farm.coins.toLocaleString() + " gold · schema " + farm.version
    : "Unrecognized format · download the original for recovery";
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
  const [recovery, setRecovery] = useState(false);
  const [archiveStatus, setArchiveStatus] = useState("");
  const [rendererIssue, setRendererIssue] = useState("");
  const [renderTrace, setRenderTrace] = useState<string[]>([]);
  const [session, setLaunch] = useState<Launch | null>(null);
  const launch = session?.account === accountId ? session : null;
  const active = useRef<Launch | null>(null);
  const latest = useRef<string | null>(null);
  const controller = useRef<SunpatchSaves | null>(null);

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
        const { data, error } = await supabase.rpc("read_sunpatch", { p_account: accountId })
          .abortSignal(requestTimeout()).maybeSingle<CloudSave>();
        if (error) throw error;
        if (data && !saveSummary(data.save_data)) throw new Error("Invalid account save");
        return data;
      },
      async write(text, revision, archive) {
        const { data, error } = await supabase.rpc("save_sunpatch", {
          p_account: accountId, p_expected: revision, p_data: text, p_archive: archive,
        }).abortSignal(requestTimeout()).maybeSingle<Omit<CloudSave, "save_data">>();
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
    const checkpointOnHide = () => {
      if (document.visibilityState !== "hidden") return;
      (frame.current?.contentWindow as CheckpointWindow | null)?.sunpatchCapture?.();
      void saves.flush();
    };
    document.addEventListener("visibilitychange", checkpointOnHide);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", reconnect);
    saves.connect();
    return () => {
      saves.close();
      controller.current = null;
      delete owner.sunpatchCheckpoint;
      document.removeEventListener("visibilitychange", checkpointOnHide);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", reconnect);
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
        setRendererIssue("The world could not render. Your save is available in Save recovery.");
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

  function exportCurrentSession() {
    (frame.current?.contentWindow as CheckpointWindow | null)?.sunpatchCapture?.();
    if (latest.current) download(latest.current, "current");
  }

  async function exportOriginalAccountSave() {
    setArchiveStatus("Looking for the original account save…");
    const { data, error } = await supabase.from("sunpatch_save_backups").select("save_data")
      .eq("user_id", accountId).eq("revision", 1).abortSignal(requestTimeout()).maybeSingle();
    if (error) { setArchiveStatus("Original account save could not be downloaded."); return; }
    if (!data) { setArchiveStatus("The first account revision is still the current account save."); return; }
    download(data.save_data, "account-original");
    setArchiveStatus("Original account save exported.");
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
          {launch && view.backupIssue && <button className={control} type="button" onClick={exportCurrentSession}>
            Export current session
          </button>}
          {launch && view.prompt === "conflict" && !recovery &&
            <button className={control} type="button" onClick={() => setRecovery(true)}>Review save conflict</button>}
          {launch?.canvas && <span className="font-medium">Compatibility graphics</span>}
          <button type="button" onClick={() => setRecovery(open => !open)}
            className={control} aria-expanded={recovery} aria-controls="sunpatch-save-recovery">
            Settings
          </button>
          <button type="button" onClick={() => setExpanded(open => !open)}
            aria-label={expanded ? "Exit full screen" : "Enter full screen"}
            className="min-h-11 cursor-pointer rounded-xl bg-[#355831] px-2.5 font-bold text-[#fff8e1] hover:bg-[#284e2d]">
            {expanded ? "↙ Exit full screen" : "⛶ Full screen"}
          </button>
        </div>
      </div>
      {(recovery || (!launch && view.prompt) || rendererIssue) && <section id="sunpatch-save-recovery"
        aria-label="Sunpatch save recovery"
        className="max-h-[48dvh] shrink-0 overflow-auto border-b border-[#ccd5aa] bg-[#fff9e9] px-4 py-3 text-sm text-[#293c27]">
        {view.backupIssue && <p role="alert" className="mb-2 font-semibold">
          {view.backupIssue === "quota" ? "Browser storage is full." : view.backupIssue === "access" ?
            "The browser blocked access to local storage." : "The browser rejected the backup write."}
          {" "}You can export the current session to keep a copy outside browser storage.
        </p>}
        {view.prompt === "conflict" && <p className="mb-2 font-semibold">These saves have diverged. Choose which farm to continue. Other copies stay available in recovery.</p>}
        {view.prompt === "unavailable" && <p className="mb-2">Account sync could not confirm your save. You can retry or open a browser copy offline.</p>}
        {rendererIssue && <div role="alert" className="mb-2 flex flex-wrap items-center gap-2">
          <span>{rendererIssue}</span>
          {launch && !launch.canvas && <button className={control} type="button"
            onClick={() => openGame(latest.current, true)}>Reopen with compatibility graphics</button>}
        </div>}
        {(rendererIssue || recovery) && renderTrace.length > 0 && <details className="mb-2">
          <summary className="cursor-pointer py-2 font-semibold">Technical details</summary>
          <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#f2eddb] p-2 text-xs">
            {renderTrace.join("\n\n")}
          </pre>
        </details>}
        {recovery && launch && !launch.canvas && !rendererIssue && <button className={control} type="button"
          onClick={() => openGame(latest.current, true)}>Reopen with compatibility graphics</button>}
        {view.prompt === "unavailable" && <button className={control} type="button"
          onClick={() => controller.current?.reconnect()}>Retry sync</button>}
        {view.prompt === "conflict" && view.cloud && <div className="mb-2 flex flex-wrap items-center gap-2">
          <span><strong>Recommended · Account save</strong> · {description(view.cloud.save_data)} · revision {view.cloud.revision}</span>
          <button className={control} type="button" onClick={() => void controller.current?.choose("cloud")}>Continue with account save</button>
        </div>}
        {view.prompt === "unavailable" && view.options.some(option => saveSummary(option.text)) &&
          <button className={control} type="button" onClick={() => {
            const best = view.options.find(option => option.label === "Last synced on this browser" && saveSummary(option.text))
              ?? view.options.find(option => saveSummary(option.text));
            if (best) controller.current?.playOffline(best);
          }}>Play offline</button>}
        {(recovery || rendererIssue || view.prompt === "conflict" || view.prompt === "unavailable") &&
          <details className="py-1">
            <summary className="cursor-pointer py-2 font-semibold">Save recovery · Browser versions and exports</summary>
            <ul className="space-y-1">
              {view.cloud && <li className="flex flex-wrap items-center gap-2 py-1">
                <span>Account revision {view.cloud.revision} · {description(view.cloud.save_data)}</span>
                <button className={control} type="button" onClick={() => download(view.cloud!.save_data, "account")}>Export account save</button>
                <button className={control} type="button" onClick={() => void exportOriginalAccountSave()}>Export original revision</button>
                <span role="status">{archiveStatus}</span>
              </li>}
              {view.options.map((option, index) => <li key={option.key} className="flex flex-wrap items-center gap-2 py-1">
                <span><strong>{option.label}</strong> · {description(option.text)}{option.detail ? " · " + option.detail : ""}
                  {option.baseRevision ? " · Based on revision " + option.baseRevision : ""}</span>
                <button className={control} type="button" onClick={() => option.label === "This session" ? exportCurrentSession() : download(option.text, "browser-" + (index + 1))}>
                  Export {option.label.toLowerCase()}
                </button>
                {saveSummary(option.text) && view.prompt === "conflict" && option.text !== view.cloud?.save_data &&
                  <button className={control} type="button" onClick={() => void controller.current?.choose(option)}>Use this version</button>}
                {saveSummary(option.text) && view.prompt === "unavailable" &&
                  <button className={control} type="button" onClick={() => controller.current?.playOffline(option)}>Use offline</button>}
              </li>)}
            </ul>
            {recovery && !view.prompt && <div className="flex flex-wrap gap-2">
              <button className={control} type="button" onClick={exportCurrentSession} disabled={!launch?.text && !view.cloud && !view.options.some(option => option.label === "This session")}>Export current session</button>
              {view.options.some(option => option.text !== view.cloud?.save_data && saveSummary(option.text)) &&
                <button className={control} type="button" onClick={() => void controller.current?.review()}>Review recovery copies</button>}
            </div>}
          </details>}
      </section>}
      {launch && <iframe
        key={launch.run}
        ref={frame}
        title="Sunpatch Farm"
        src="/games/sunpatch-simple/index.html?managed=1&v=management-performance-1"
        onLoad={initialize}
        className={expanded
          ? "block min-h-0 w-full flex-1 border-0 bg-[#a9cd7b]"
          : "block h-[max(455px,calc(100dvh-130px))] w-full flex-1 border-0 bg-[#a9cd7b]"}
      />}
    </main>
  );
}
