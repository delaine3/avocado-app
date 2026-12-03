"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  accountId: string;
  realPlantCount: number;
};

export default function SunpatchFarm({ accountId, realPlantCount }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [expanded, setExpanded] = useState(false);

  const initialize = useCallback(() => {
    frame.current?.contentWindow?.postMessage({
      type: "AVO_FARM_INIT",
      accountId,
    }, window.location.origin);
  }, [accountId]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  const exitFullScreen = useCallback(() => {
    setExpanded(false);
  }, []);

  function toggleFullScreen() {
    if (expanded) {
      exitFullScreen();
      return;
    }
    setExpanded(true);
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "AVO_FARM_EXIT_FULLSCREEN") exitFullScreen();
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && expanded) exitFullScreen();
    }
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onEscape);
    };
  }, [exitFullScreen, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = priorOverflow; };
  }, [expanded]);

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
          <button type="button" onClick={toggleFullScreen}
            aria-label={expanded ? "Exit full screen" : "Enter full screen"}
            className="min-h-11 cursor-pointer rounded-xl bg-[#355831] px-2.5 font-bold text-[#fff8e1] hover:bg-[#284e2d]">
            {expanded ? "↙ Exit full screen" : "⛶ Full screen"}
          </button>
        </div>
      </div>
      <iframe
        ref={frame}
        title="Sunpatch Farm"
        src="/games/sunpatch-simple/index.html"
        onLoad={initialize}
        className={expanded
          ? "block min-h-0 w-full flex-1 border-0 bg-[#a9cd7b]"
          : "block h-[max(455px,calc(100dvh-130px))] w-full flex-1 border-0 bg-[#a9cd7b]"}
      />
    </main>
  );
}
