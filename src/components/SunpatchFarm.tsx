"use client";

import Link from "next/link";
import { useCallback, useRef } from "react";

type Props = {
  accountId: string;
  realPlantCount: number;
};

export default function SunpatchFarm({ accountId, realPlantCount }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const initialize = useCallback(() => {
    // The frame is served by this app on the same origin; no third-party service gets the account ID.
    frame.current?.contentWindow?.postMessage({
      type: "AVO_FARM_INIT",
      accountId,
      plantCount: realPlantCount,
    }, window.location.origin);
  }, [accountId, realPlantCount]);

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-[#e9e6ca]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-[#513821] sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="rounded-full bg-[#684731] px-4 py-2 font-bold text-white hover:bg-[#523724]">
            ← AvoLog
          </Link>
          <span className="font-bold">My Farm · 3D game</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#6e6147]">Virtual crops are separate from your real plants</span>
          <Link href="/" className="rounded-full bg-white/80 px-3 py-2 font-bold hover:bg-white">
            Real plants ({realPlantCount})
          </Link>
        </div>
      </div>
      <iframe
        ref={frame}
        title="Sunpatch Farm: interactive 3D farming game"
        src="/games/sunpatch/index.html"
        onLoad={initialize}
        allow="fullscreen"
        className="block min-h-[480px] w-full flex-1 border-0 bg-[#9abdb9]"
        style={{ height: "calc(100dvh - 130px)" }}
      />
    </main>
  );
}
