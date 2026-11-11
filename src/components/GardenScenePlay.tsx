"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gamepad2, X, Trophy } from "lucide-react";
import { Creature } from "./GardenHabitat";
import { resolveBunnyCollision, type BunnyOutcome } from "../lib/garden-runner";
import { saveGardenGameResult } from "../app/actions/garden-game-actions";
import { GARDEN_GAMES, gameForAnimal, gameForHour, type GardenGameId, type GardenGameMode, type GardenGameRecord } from "../lib/garden-games";

type Phase = "idle" | "playing" | "finished";
type ObjectOnPath = { id: number; x: number; lane: number; kind: "good" | "bad" };
type Props = { hour: number; records: GardenGameRecord[]; visitors: import("../lib/farm-scene").GardenVisitor[]; onPlayingChange?: (playing: boolean) => void };
const DURATION = 35;
const COZY_TARGET = 12;
const LANES = [18, 50, 82];
const randomLane = () => Math.floor(Math.random() * 3);

export default function GardenScenePlay({ hour, records, visitors, onPlayingChange }: Props) {
  const [game, setGame] = useState<GardenGameId>(gameForHour(hour));
  const [mode, setMode] = useState<GardenGameMode>("cozy");
  const [phase, setPhase] = useState<Phase>("idle");
  const [menuOpen, setMenuOpen] = useState(false);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<Record<string, number>>({});
  const [seconds, setSeconds] = useState(DURATION);
  const [misses, setMisses] = useState(0);
  const [jumping, setJumping] = useState(false);
  const [feedback, setFeedback] = useState<{ id: number; outcome: BunnyOutcome } | null>(null);
  const feedbackId = useRef(0);
  const feedbackTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [objects, setObjects] = useState<ObjectOnPath[]>([]);
  const [target, setTarget] = useState(1);
  const [round, setRound] = useState(0);
  const [sequence, setSequence] = useState<number[]>([0, 1, 2]);
  const [sequenceStep, setSequenceStep] = useState(0);
  const [reveal, setReveal] = useState(true);
  const [saveMessage, setSaveMessage] = useState("");
  const phaseRef = useRef<Phase>("idle");
  const scoreRef = useRef(0);
  const jumpRef = useRef(false);
  const objectsRef = useRef<ObjectOnPath[]>([]);
  const nextId = useRef(0);
  const lastSpawn = useRef(0);
  const lastTick = useRef(0);
  const elapsed = useRef(0);
  const missedRef = useRef(0);
  const saved = useRef(false);
  const previousHour = useRef(hour);
  const gameMeta = GARDEN_GAMES.find(item => item.id === game)!;
  const key = game + ":" + mode;
  const storedBest = Math.max(best[key] ?? 0, records.find(r => r.game_id === game && r.mode === mode)?.best_score ?? 0);

  useEffect(() => { onPlayingChange?.(phase === "playing"); return () => onPlayingChange?.(false); }, [phase, onPlayingChange]);

  useEffect(() => () => { if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current); }, []);

  const showFeedback = useCallback((outcome: BunnyOutcome) => {
    if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
    const id = ++feedbackId.current;
    setFeedback({ id, outcome });
    feedbackTimeout.current = setTimeout(() => setFeedback(current => current?.id === id ? null : current), 750);
  }, []);

  const finish = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    phaseRef.current = "finished";
    setPhase("finished");
  }, []);

  const addScore = useCallback((points = 1) => {
    if (phaseRef.current !== "playing") return;
    scoreRef.current += points;
    setScore(scoreRef.current);
    if (mode === "cozy" && scoreRef.current >= COZY_TARGET) finish();
  }, [finish, mode]);

  const mistake = useCallback(() => {
    if (mode !== "arcade" || phaseRef.current !== "playing") return;
    missedRef.current += 1;
    setMisses(missedRef.current);
    if (missedRef.current >= 5) finish();
  }, [finish, mode]);

  const reset = useCallback((nextGame: GardenGameId, nextMode: GardenGameMode) => {
    phaseRef.current = "idle";
    setPhase("idle");
    setGame(nextGame);
    setMode(nextMode);
    setMenuOpen(false);
    setScore(0);
    scoreRef.current = 0;
    setSeconds(DURATION);
    setMisses(0);
    missedRef.current = 0;
    setJumping(false);
    setFeedback(null);
    jumpRef.current = false;
    setObjects([]);
    objectsRef.current = [];
    setTarget(randomLane());
    setRound(0);
    setSequence([0, 1, 2].sort(() => Math.random() - 0.5));
    setSequenceStep(0);
    setReveal(true);
    setSaveMessage("");
    elapsed.current = 0;
    lastSpawn.current = 0;
    lastTick.current = 0;
    saved.current = false;
  }, []);

  useEffect(() => {
    if (hour === previousHour.current) return;
    previousHour.current = hour;
    if (phaseRef.current === "idle") reset(gameForHour(hour), mode);
  }, [hour, mode, reset]);

  const start = () => {
    if (phaseRef.current !== "idle") return;
    phaseRef.current = "playing";
    setPhase("playing");
    setMenuOpen(false);
    setReveal(true);
    lastTick.current = performance.now();
  };

  const hop = () => {
    if (phaseRef.current !== "playing" || jumpRef.current) return;
    jumpRef.current = true;
    setJumping(true);
    window.setTimeout(() => { jumpRef.current = false; setJumping(false); }, 650);
  };

  const tap = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (phaseRef.current === "idle") { start(); return; }
    if (phaseRef.current !== "playing") return;
    if (game === "bunny") { hop(); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 100;
    const y = (event.clientY - rect.top) / rect.height * 100;
    if (game === "seeds") {
      const lane = Math.min(2, Math.floor(x / 100 * 3));
      const candidates = objectsRef.current.filter(o => o.lane === lane && o.x >= 58 && o.x <= 95);
      const found = candidates.sort((a, b) => b.x - a.x)[0];
      if (!found) { mistake(); return; }
      objectsRef.current = objectsRef.current.filter(o => o.id !== found.id);
      setObjects(objectsRef.current);
      if (found.kind === "good") addScore();
      else mistake();
      return;
    }
    if (game === "rooster") {
      const glow = Math.sin(elapsed.current * 3) > 0.65;
      if (glow) addScore(); else mistake();
      return;
    }
    if (game === "fox" || game === "duck" || game === "frog") {
      const lane = Math.min(2, Math.floor(x / 100 * 3));
      if (game === "fox") {
        if (reveal) return;
        if (lane === target) addScore(); else mistake();
        setTarget(randomLane()); setRound(v => v + 1); setReveal(true);
        return;
      }
      if (game === "duck") {
        if (lane === target) addScore(); else mistake();
        setTarget((target + 1 + Math.floor(Math.random() * 2)) % 3);
        return;
      }
      if (lane === sequence[sequenceStep]) {
        if (sequenceStep === 2) { addScore(); setSequence([0,1,2].sort(() => Math.random() - 0.5)); setSequenceStep(0); }
        else setSequenceStep(v => v + 1);
      } else mistake();
      return;
    }
    if (game === "butterflies" || game === "fireflies") {
      const tx = LANES[target];
      const ty = game === "butterflies" ? 62 : 40;
      if (Math.abs(x - tx) < 22 && Math.abs(y - ty) < 28) {
        addScore();
        setTarget(v => (v + 1 + Math.floor(Math.random() * 2)) % 3);
      } else mistake();
    }
  };

  // Animation runs only while the scene is actively being played.
  useEffect(() => {
    if (phase !== "playing") return;
    let raf = 0;
    const frame = (now: number) => {
      if (phaseRef.current !== "playing") return;
      const dt = Math.min(0.05, (now - (lastTick.current || now)) / 1000);
      lastTick.current = now;
      elapsed.current += dt;
      if (mode === "arcade") {
        const left = Math.max(0, DURATION - Math.floor(elapsed.current));
        setSeconds(left);
        if (left <= 0) { finish(); return; }
      }
      if (game === "fox" && elapsed.current > (round + 1) * 2.2) setReveal(false);
      if (game === "bunny" || game === "seeds") {
        const speed = mode === "arcade" ? 37 : 24;
        const updated = objectsRef.current.map(o => ({ ...o, x: o.x + dt * speed }));
        const remaining: ObjectOnPath[] = [];
        for (const object of updated) {
          // The item is consumed at contact, rather than sliding through the rabbit.
          if (game === "bunny" && object.x >= 75 && object.x - dt * speed < 75) {
            const result = resolveBunnyCollision(object.kind, jumpRef.current);
            if (result.points) addScore(result.points);
            if (result.hit) mistake();
            showFeedback(result.outcome);
            continue;
          }
          if (object.x > 105) {
            if (game === "seeds" && object.kind === "good") mistake();
          } else remaining.push(object);
        }
        if (elapsed.current - lastSpawn.current > (mode === "arcade" ? 1.25 : 1.8)) {
          lastSpawn.current = elapsed.current;
          remaining.push({ id: ++nextId.current, x: 0, lane: randomLane(), kind: Math.random() < 0.7 ? "good" : "bad" });
        }
        objectsRef.current = remaining;
        setObjects(remaining);
      }
      if (phaseRef.current === "playing") raf = requestAnimationFrame(frame);
    };
    lastTick.current = performance.now();
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, game, mode, addScore, mistake, finish, showFeedback]);

  useEffect(() => {
    if (phase !== "finished" || saved.current) return;
    saved.current = true;
    const result = scoreRef.current;
    setBest(prev => ({ ...prev, [key]: Math.max(prev[key] ?? 0, result) }));
    setSaveMessage("Saving score…");
    let cancelled = false;
    void saveGardenGameResult(game, mode, result).then(response => {
      if (!cancelled) setSaveMessage(response.ok ? "Score saved ✓" : response.message || "Score not saved");
    }).catch(() => { if (!cancelled) setSaveMessage("Score not saved. Please try later."); });
    return () => { cancelled = true; };
  }, [phase, game, mode, key]);

  return (
    <div className="absolute inset-0 z-30 overflow-hidden">
      {phase === "idle" && !menuOpen && (
        <button type="button" onClick={tap}
          className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-4 focus-visible:outline-yellow-200"
          aria-label={"Tap garden to play " + gameMeta.name} />
      )}
      {phase === "playing" && (
        <>
          <button type="button" onClick={tap} className="absolute inset-0 z-10 cursor-pointer touch-manipulation focus-visible:outline-4 focus-visible:outline-yellow-200"
            aria-label={game === "bunny" ? "Tap to jump over stones" : game === "seeds" ? "Tap the lane to catch seeds" : "Tap the glowing target"}/>
          {game === "rooster" && <div className={"pointer-events-none absolute left-1/2 top-[30%] z-20 -translate-x-1/2 rounded-full border-8 p-7 text-4xl " + (Math.sin(elapsed.current * 3) > 0.65 ? "border-yellow-300 bg-yellow-100/75" : "border-white/40 bg-white/20")} aria-hidden="true"><Creature kind="rooster"/></div>}
          {(game === "fox" || game === "duck" || game === "frog") && <div className="pointer-events-none absolute inset-x-2 top-[42%] z-20 grid grid-cols-3 gap-2">{[0,1,2].map(lane => <div key={lane} className={"flex h-20 items-center justify-center rounded-full border-2 border-white/70 bg-[#e2edcb]/80 text-3xl " + (game === "duck" && lane === target ? "ring-4 ring-yellow-300" : "")} aria-hidden="true">{game === "fox" ? (reveal && lane === target ? "🍓" : "🌳") : game === "duck" ? ["🟡","🔵","🟣"][lane] : (sequence[sequenceStep] === lane ? "🌟" : "🍃")}</div>)}</div>}
          {game === "bunny" && <>
            {feedback && <span key={feedback.id} role="status" aria-live="polite" className={"garden-game-feedback pointer-events-none absolute bottom-[28%] left-[69%] z-30 -translate-x-1/2 rounded-full px-3 py-1.5 text-sm font-extrabold shadow-md " + (feedback.outcome === "hit" ? "bg-rose-100 text-rose-900" : "bg-[#fff9e9] text-[#35552f]")}>{feedback.outcome === "carrot" ? "🥕 +1" : feedback.outcome === "avoided" ? "✨ +1" : feedback.outcome === "hit" ? "💥 Ouch!" : "↗ Missed"}</span>}
            <div className={"pointer-events-none absolute bottom-[9%] left-[69%] z-20 w-[78px] transition-transform duration-150 " + (feedback?.outcome === "hit" ? "garden-game-hit" : "")} style={{transform: jumping ? "translateY(-72px)" : "translateY(0)"}} aria-hidden="true"><Creature kind="rabbit"/></div>
            {objects.map(o => <span key={o.id} className="pointer-events-none absolute bottom-[9%] z-20 text-3xl" style={{left:o.x + "%"}} aria-hidden="true">{o.kind === "good" ? "🥕" : "🪨"}</span>)}
          </>}
          {game === "seeds" && objects.map(o => <span key={o.id} className="pointer-events-none absolute z-20 text-3xl" style={{left:LANES[o.lane] + "%",top:o.x + "%"}} aria-hidden="true">{o.kind === "good" ? "🌰" : "🪨"}</span>)}
          {(game === "butterflies" || game === "fireflies") && <div className="pointer-events-none absolute z-20 w-14 drop-shadow-lg" style={{left:LANES[target] + "%",top:game === "butterflies" ? "62%" : "40%",transform:"translate(-50%,-50%)"}} aria-hidden="true">{game === "butterflies" ? <Creature kind="butterfly"/> : "✨"}</div>}
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex gap-2 rounded-full bg-[#fff9e9]/90 px-3 py-2 text-xs font-bold text-[#34512c]">
            <span>⭐ {score}</span>{mode === "arcade" && <span>· {seconds}s · {misses}/5 misses</span>}
            {mode === "cozy" && <span>/{COZY_TARGET}</span>}
          </div>

        </>
      )}
      {phase === "finished" && <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#193622]/60 p-5 text-center">
        <div className="w-full max-w-xs rounded-3xl bg-[#fff9e9] p-5 text-[#34512c] shadow-xl">
          <p className="text-2xl font-extrabold">{mode === "cozy" ? "Lovely garden visit!" : "Round complete!"}</p>
          <p className="mt-2 text-lg font-bold">{score} points · Best {Math.max(storedBest, score)}</p>
          <p className="mt-1 text-xs" aria-live="polite">{saveMessage}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" className="rounded-full bg-[#45682f] px-4 py-2 text-sm font-bold text-white" onClick={() => reset(game, mode)}>Play again</button>
            <button type="button" className="rounded-full bg-[#e7edcf] px-4 py-2 text-sm font-bold" onClick={() => reset(game, mode)}>Back to garden</button>
          </div>
        </div>
      </div>}
      {phase === "idle" && !menuOpen && <div className="absolute inset-0 z-20 pointer-events-none">
        {visitors.map(visitor => {
          const locations: Record<string, { left: string; bottom: string }> = {
            bird: { left: "28%", bottom: "11%" }, butterfly: { left: "76%", bottom: "42%" },
            rooster: { left: "23%", bottom: "10%" }, rabbit: { left: "29%", bottom: "8%" },
            owl: { left: "82%", bottom: "54%" }, fox: { left: "23%", bottom: "8%" },
            duck: { left: "34%", bottom: "9%" }, frog: { left: "77%", bottom: "10%" },
          };
          const position = locations[visitor.kind];
          return <button type="button" key={visitor.kind} style={position}
            onClick={() => { reset(gameForAnimal(visitor.kind), mode); phaseRef.current = "playing"; setPhase("playing"); }}
            className="pointer-events-auto absolute h-20 w-24 -translate-x-1/2 rounded-full bg-transparent focus-visible:outline-4 focus-visible:outline-yellow-200"
            aria-label={"Play " + visitor.name + " game"} />;
        })}
      </div>}
      {phase !== "playing" && phase !== "finished" && (
        <button type="button" onClick={() => setMenuOpen(value => !value)}
          className="absolute right-3 top-3 z-30 rounded-full bg-[#fff9e9]/90 p-2 text-[#34512c] shadow-md"
          aria-label={menuOpen ? "Close game options" : "Game options"}>
          {menuOpen ? <X size={19}/> : <Gamepad2 size={19}/>}
        </button>
      )}
      {phase === "playing" && <button type="button" onClick={() => reset(game, mode)}
        className="absolute right-3 top-3 z-30 rounded-full bg-[#fff9e9]/90 px-3 py-2 text-xs font-bold text-[#34512c] shadow-md">Exit</button>}
      {menuOpen && phase === "idle" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#1d3929]/65 p-3">
          <div className="w-full max-w-sm rounded-2xl bg-[#fff9e9] p-4 text-[#34512c] shadow-xl">
            <h2 className="text-lg font-black">Garden games</h2>
            <p className="mb-3 text-xs">Play right here. Tap the garden to begin.</p>
            <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto">
              {GARDEN_GAMES.map(item => <button type="button" key={item.id} onClick={() => reset(item.id, mode)}
                className={"rounded-xl border p-2 text-left text-sm font-bold " + (game === item.id ? "border-[#45682f] bg-[#e1edcf]" : "border-[#d8e4c8] bg-white")}>
                <span aria-hidden="true">{item.animal} </span>{item.name}
              </button>)}
            </div>
            <div className="mt-3 flex gap-2">
              {(["cozy", "arcade"] as const).map(item => <button key={item} type="button" onClick={() => reset(game, item)}
                className={"flex-1 rounded-full px-3 py-2 text-sm font-bold capitalize " + (mode === item ? "bg-[#45682f] text-white" : "bg-[#e1edcf]")}>{item}</button>)}
            </div>
            <p className="mt-2 text-xs">{mode === "cozy" ? "No timer or penalties. Collect 12 points." : "35 seconds. Five mistakes allowed."}</p>
            <p className="mt-2 flex items-center gap-1 text-xs"><Trophy size={14}/> Best: {storedBest}</p>
            <button type="button" onClick={() => setMenuOpen(false)} className="mt-3 w-full rounded-full bg-[#45682f] px-4 py-2 text-sm font-bold text-white">Back to garden</button>
          </div>
        </div>
      )}
    </div>
  );
}
