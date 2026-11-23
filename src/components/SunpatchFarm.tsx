"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  accountId: string;
  realPlantCount: number;
};

export default function SunpatchFarm({ accountId, realPlantCount }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const container = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  const initialize = useCallback(() => {
    // Same-origin iframe. Only an account-scoped local game save uses this identifier.
    frame.current?.contentWindow?.postMessage({
      type: "AVO_FARM_INIT",
      accountId,
      plantCount: realPlantCount,
    }, window.location.origin);
  }, [accountId, realPlantCount]);

  const toggleFullScreen = useCallback(() => {
    if (expanded) {
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
      setExpanded(false);
    } else {
      setExpanded(true);
      // iPad/Safari may not support Fullscreen API on arbitrary elements.
      // Fixed immersive mode works even when fullscreen is unavailable.
      const element = container.current;
      if (element?.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
    }
  }, [expanded]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "AVO_FARM_TOGGLE_FULLSCREEN") toggleFullScreen();
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(false);
      }
    }
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onEscape);
    };
  }, [toggleFullScreen]);

  useEffect(() => {
    if (!expanded) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = priorOverflow; };
  }, [expanded]);

  return (
    <main ref={container}
      className={expanded
        ? "fixed inset-0 z-[1000] flex flex-col bg-[#f1e6ca]"
        : "flex min-h-0 flex-1 flex-col bg-[#f1e6ca]"}>
      <div className={"flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-[#513821] sm:px-6 " + (expanded ? "bg-[#f6ecd9]" : "")}>
        <div className="flex items-center gap-3">
          <Link href="/" className="rounded-full bg-[#684731] px-4 py-2 font-bold text-white hover:bg-[#523724]">
            ← AvoLog
          </Link>
          <span className="font-bold">My Farm · Sunpatch game</span>
        </div>
        <div className="flex items-center gap-3">
          {!expanded && <span className="text-xs font-semibold text-[#6e6147]">Virtual crops are separate from your real plants</span>}
          <button type="button" onClick={toggleFullScreen}
            aria-label={expanded ? "Exit full screen" : "Enter full screen"}
            className="rounded-full bg-[#684731] px-3 py-2 font-bold text-white">
            {expanded ? "↙ Exit full screen" : "⛶ Full screen"}
          </button>
          {!expanded && <Link href="/" className="rounded-full bg-white/80 px-3 py-2 font-bold hover:bg-white">
            Real plants ({realPlantCount})
          </Link>}
        </div>
      </div>
      <iframe
        ref={frame}
        title="Sunpatch Farm: interactive illustrated farming game"
        src="/games/sunpatch-simple/index.html"
        onLoad={initialize}
        allow="fullscreen"
        allowFullScreen
        className="block min-h-0 w-full flex-1 border-0 bg-[#e8cdb0]"
        style={{ height: expanded ? "calc(100dvh - 50px)" : "max(480px, calc(100dvh - 130px))" }}
      />
    </main>
  );
}
