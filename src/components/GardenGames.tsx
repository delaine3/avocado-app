"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X, Trophy, Gamepad2 } from "lucide-react";
import { saveGardenGameResult } from "../app/actions/garden-game-actions";
import { GARDEN_GAMES, type GardenGameId, type GardenGameMode, type GardenGameRecord, gameForHour } from "../lib/garden-games";

type Props = { featuredHour: number; records: GardenGameRecord[]; onClose: () => void; timezone?: string | null };
type Drop = { id: number; lane: number; good: boolean; position: number };
const ARCADE_SECONDS = 35;
const COZY_GOAL = 12;
const FLOWERS = ["🌷", "🌻", "🌼", "🌸"];
const FIREFLY_SPOTS = [{ x: 16, y: 23 }, { x: 68, y: 17 }, { x: 43, y: 56 }, { x: 80, y: 70 }, { x: 24, y: 79 }, { x: 62, y: 40 }];

function randomInt(max: number): number { return Math.floor(Math.random() * max); }

export default function GardenGames({ featuredHour, records, onClose }: Props) {
  const [game, setGame] = useState<GardenGameId>(gameForHour(featuredHour));
  const [mode, setMode] = useState<GardenGameMode>("cozy");
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [seconds, setSeconds] = useState(ARCADE_SECONDS);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [flower, setFlower] = useState(0);
  const [bunnyLane, setBunnyLane] = useState(1);
  const [bunnyStep, setBunnyStep] = useState(0);
  const [obstacle, setObstacle] = useState(0);
  const [firefly, setFirefly] = useState(0);
  const [saveState, setSaveState] = useState("");
  const scoreRef = useRef(0);
  const dropsRef = useRef<Drop[]>([]);
  const idRef = useRef(0);
  const savedRef = useRef(false);
  const activeRef = useRef(false);
  const gameInfo = GARDEN_GAMES.find(item => item.id === game)!;
  const currentRecord = records.find(item => item.game_id === game && item.mode === mode);
  const best = currentRecord?.best_score ?? 0;

  const earn = useCallback((points: number) => {
    scoreRef.current += points;
    setScore(scoreRef.current);
  }, []);

  const reset = useCallback((nextGame: GardenGameId, nextMode: GardenGameMode) => {
    setGame(nextGame);
    setMode(nextMode);
    setStarted(false);
    setFinished(false);
    activeRef.current = false;
    setSeconds(ARCADE_SECONDS);
    setScore(0);
    scoreRef.current = 0;
    setMisses(0);
    setDrops([]);
    dropsRef.current = [];
    setFlower(randomInt(4));
    setBunnyLane(1);
    setBunnyStep(0);
    setObstacle(randomInt(3));
    setFirefly(randomInt(FIREFLY_SPOTS.length));
    setSaveState("");
    savedRef.current = false;
  }, []);

  const end = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    setFinished(true);
  }, []);

  useEffect(() => {
    if (!started || finished || mode !== "arcade") return;
    const timer = window.setInterval(() => setSeconds(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [started, finished, mode]);

  useEffect(() => {
    if (started && seconds === 0 && mode === "arcade") end();
  }, [seconds, started, mode, end]);

  useEffect(() => {
    if (!started || finished || game !== "seeds") return;
    const timer = window.setInterval(() => {
      const next = dropsRef.current.map(item => ({ ...item, position: item.position + 1 }));
      const missed = next.filter(item => item.position > 3 && item.good).length;
      const remaining = next.filter(item => item.position <= 3);
      remaining.push({ id: ++idRef.current, lane: randomInt(3), good: Math.random() > 0.25, position: 0 });
      dropsRef.current = remaining;
      setDrops(remaining);
      if (missed && mode === "arcade") setMisses(value => value + missed);
    }, mode === "arcade" ? 800 : 1300);
    return () => window.clearInterval(timer);
  }, [started, finished, game, mode]);

  useEffect(() => {
    if (started && mode === "arcade" && misses >= 5) end();
  }, [started, mode, misses, end]);

  useEffect(() => {
    if (started && mode === "cozy" && score >= COZY_GOAL) end();
  }, [started, mode, score, end]);

  useEffect(() => {
    if (!finished || savedRef.current) return;
    savedRef.current = true;
    let cancelled = false;
    setSaveState("Saving your score…");
    void saveGardenGameResult(game, mode, scoreRef.current).then(result => {
      if (!cancelled) setSaveState(result.ok ? "Saved! Personal best: " + result.best : result.message || "Could not save.");
    }).catch(() => { if (!cancelled) setSaveState("Could not save. Your score is still shown here."); });
    return () => { cancelled = true; };
  }, [finished, game, mode]);

  const catchSeed = (lane: number) => {
    if (!activeRef.current) return;
    const candidates = dropsRef.current.filter(item => item.lane === lane && item.position >= 2);
    if (!candidates.length) { if (mode === "arcade") setMisses(v => v + 1); return; }
    const target = candidates[candidates.length - 1];
    dropsRef.current = dropsRef.current.filter(item => item.id !== target.id);
    setDrops(dropsRef.current);
    if (target.good) earn(1);
    else if (mode === "arcade") setMisses(v => v + 1);
  };

  const visitFlower = (index: number) => {
    if (!activeRef.current) return;
    if (index === flower) { earn(1); setFlower((index + 1 + randomInt(3)) % 4); }
    else if (mode === "arcade") setMisses(v => v + 1);
  };

  const hop = (lane: number) => {
    if (!activeRef.current) return;
    setBunnyLane(lane);
    if (lane === obstacle) {
      if (mode === "arcade") setMisses(v => v + 1);
    } else earn(1);
    setBunnyStep(v => v + 1);
    setObstacle(randomInt(3));
  };

  const catchFirefly = (index: number) => {
    if (!activeRef.current) return;
    if (index === firefly) { earn(1); setFirefly((index + 1 + randomInt(5)) % 6); }
    else if (mode === "arcade") setMisses(v => v + 1);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1d3027]/75 p-3 sm:p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="garden-game-title"
        className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-[1.7rem] bg-[#fbf8e9] shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-[#dce5c8] px-4 py-3">
          <h2 id="garden-game-title" className="flex items-center gap-2 text-xl font-extrabold text-[#35512d]"><Gamepad2 size={22}/> Garden games</h2>
          <button type="button" onClick={onClose} aria-label="Close garden games" className="rounded-full bg-white p-2 text-[#35512d] focus-visible:outline-2"><X size={22}/></button>
        </header>
        <div className="overflow-y-auto px-4 py-4 sm:px-6">
          <p className="mb-3 text-sm text-[#5a6b45]">Featured now: <strong>{GARDEN_GAMES.find(g => g.id === gameForHour(featuredHour))?.name}</strong>. Every game is available whenever you want.</p>
          <div className="grid grid-cols-4 gap-1.5" aria-label="Select a game">
            {GARDEN_GAMES.map(item => <button key={item.id} type="button" onClick={() => reset(item.id, mode)}
              aria-pressed={game === item.id}
              className={"rounded-xl border px-1 py-2 text-center text-xs font-semibold " + (game === item.id ? "border-[#476a35] bg-[#e2efc9] text-[#27451d]" : "border-[#d9e3c8] bg-white text-[#56694a]")}>
              <span className="block text-2xl" aria-hidden="true">{item.animal}</span>{item.name.split(" ")[0]}
            </button>)}
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <div><h3 className="text-lg font-black text-[#314a27]">{gameInfo.name}</h3><p className="text-xs text-[#5a6b45]">{gameInfo.description}</p></div>
            <div className="inline-flex rounded-full bg-[#e4ecd4] p-1">
              {(["cozy", "arcade"] as const).map(item => <button type="button" key={item} onClick={() => reset(game, item)}
                aria-pressed={mode === item}
                className={"rounded-full px-3 py-2 text-xs font-bold capitalize " + (mode === item ? "bg-white text-[#2f4b28] shadow-sm" : "text-[#5b7050]")}>{item}</button>)}
            </div>
          </div>
          <p className="mt-2 text-xs text-[#65734c]">{mode === "cozy" ? "No timer or penalties. Reach 12 points at your own pace." : "35 seconds, five mistakes allowed. Score as much as you can."}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm font-bold text-[#36532d]">
            <span>Score: {score}</span><span className="flex items-center gap-1"><Trophy size={15}/> Best: {Math.max(best, finished ? score : 0)}</span>
            {mode === "arcade" && <span>{seconds}s · {misses}/5 misses</span>}
          </div>
          <div className={"relative mt-3 h-64 overflow-hidden rounded-2xl border-4 border-[#e1e9ca] " + (game === "fireflies" ? "bg-gradient-to-b from-[#263c62] to-[#48694e]" : "bg-gradient-to-b from-[#c5e6dc] to-[#8eb876]")} aria-label={gameInfo.name + " play area"}>
            {game === "seeds" && <div className="grid h-full grid-cols-3">
              {[0,1,2].map(lane => <button key={lane} type="button" disabled={!started || finished} onClick={() => catchSeed(lane)}
                className="relative border-r border-[#719c6b]/30 focus-visible:outline-4 focus-visible:outline-yellow-300" aria-label={"Catch in lane " + (lane + 1)}>
                {drops.filter(drop => drop.lane === lane).map(drop => <span key={drop.id} className="absolute left-1/2 -translate-x-1/2 text-3xl" style={{top: 10 + drop.position * 20 + "%"}} aria-hidden="true">{drop.good ? "🌰" : "🪨"}</span>)}
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-4xl" aria-hidden="true">🧺</span>
              </button>)}
            </div>}
            {game === "butterflies" && <div className="grid h-full grid-cols-2 gap-4 p-5">
              {FLOWERS.map((item,index) => <button key={index} type="button" disabled={!started || finished} onClick={() => visitFlower(index)}
                className={"relative rounded-2xl border-4 text-5xl transition-transform " + (flower === index ? "border-[#f6e9a0] bg-white/40" : "border-transparent bg-[#6b9b64]/20")} aria-label={"Flower " + (index + 1) + (flower === index ? ", butterfly here" : "")}>
                {item}{flower === index && <span className="absolute right-1 top-1 text-2xl" aria-hidden="true">🦋</span>}
              </button>)}
            </div>}
            {game === "bunny" && <div className="flex h-full flex-col justify-between p-4">
              <div className="flex justify-around text-4xl" aria-hidden="true"><span>🥕</span><span>🥕</span><span>🥕</span></div>
              <div className="flex justify-around text-4xl" aria-hidden="true">{[0,1,2].map(lane => <span key={lane}>{obstacle === lane ? "🪨" : "🌱"}</span>)}</div>
              <div className="flex justify-around text-4xl" aria-hidden="true">{[0,1,2].map(lane => <span key={lane}>{bunnyLane === lane ? "🐰" : "·"}</span>)}</div>
              <div className="grid grid-cols-3 gap-2">
                {[0,1,2].map(lane => <button type="button" key={lane} disabled={!started || finished} onClick={() => hop(lane)}
                  className="rounded-xl bg-[#f7f2d8] py-3 text-sm font-bold text-[#35512d]" aria-label={"Hop to lane " + (lane + 1)}>{lane === 0 ? "← Left" : lane === 1 ? "↑ Middle" : "Right →"}</button>)}
              </div>
              <span className="sr-only">Hops: {bunnyStep}. Avoid the lane with a stone.</span>
            </div>}
            {game === "fireflies" && <div className="relative h-full">
              {FIREFLY_SPOTS.map((spot,index) => <button key={index} type="button" disabled={!started || finished} onClick={() => catchFirefly(index)}
                className={"absolute flex h-12 w-12 items-center justify-center rounded-full focus-visible:outline-4 focus-visible:outline-yellow-200 " + (firefly === index ? "bg-[#ffed9a]/30 shadow-[0_0_24px_#f7e68a]" : "bg-white/5")}
                style={{left:spot.x + "%",top:spot.y + "%",transform:"translate(-50%,-50%)"}}
                aria-label={firefly === index ? "Catch glowing firefly" : "Empty patch"}>
                <span className={"text-3xl " + (firefly === index ? "" : "opacity-30")} aria-hidden="true">{firefly === index ? "✨" : "✦"}</span>
              </button>)}
            </div>}
            {(!started || finished) && <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#243b2c]/75 p-5 text-center text-white">
              <p className="text-xl font-extrabold">{finished ? (mode === "cozy" ? "Lovely little visit!" : "Round complete!") : "Ready to play?"}</p>
              <p className="mt-2 text-sm">{finished ? "You earned " + score + " points." : mode === "cozy" ? "Relax and collect 12 points." : "You have 35 seconds and five mistakes."}</p>
              {finished && <p aria-live="polite" className="mt-2 text-sm">{saveState}</p>}
              <button type="button" onClick={() => {
                if (finished) { reset(game, mode); return; }
                activeRef.current = true; setStarted(true);
              }} className="mt-4 rounded-full bg-[#fff0b2] px-6 py-3 font-bold text-[#34532b]">{finished ? "Play again" : "Start game"}</button>
            </div>}
          </div>
          <p className="mt-3 text-xs text-[#667557]">Your personal best is saved to your account. Games are for fun; no purchases or competitive leaderboards.</p>
          {records.length > 0 && <details className="mt-3 rounded-xl bg-white px-3 py-2 text-sm text-[#3d5930]">
            <summary className="cursor-pointer font-bold">All high scores</summary>
            <div className="mt-2 space-y-1">{GARDEN_GAMES.map(item => <p key={item.id}>{item.name}: Cozy {records.find(r => r.game_id === item.id && r.mode === "cozy")?.best_score ?? 0} · Arcade {records.find(r => r.game_id === item.id && r.mode === "arcade")?.best_score ?? 0}</p>)}</div>
          </details>}
        </div>
      </section>
    </div>
  );
}
