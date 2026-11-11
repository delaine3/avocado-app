"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveGardenGameScore, type GameScore } from "../app/actions/garden-game-actions";

export type GameId = "seeds" | "butterflies" | "bunny" | "fireflies";
export type GameMode = "cozy" | "arcade";
const games: { id: GameId; title: string; icon: string; description: string; hours: string }[] = [
  { id: "seeds", title: "Breakfast Rush", icon: "🐦", description: "Catch seeds for the morning birds.", hours: "Morning" },
  { id: "butterflies", title: "Butterfly Trails", icon: "🦋", description: "Remember the flower pattern.", hours: "Daytime" },
  { id: "bunny", title: "Bunny Hop", icon: "🐰", description: "Find a safe path through the garden.", hours: "Evening" },
  { id: "fireflies", title: "Firefly Catch", icon: "✨", description: "Spot the glowing firefly at night.", hours: "Night" },
];
const flowers = ["🌷", "🌻", "🌼", "🌺"];
const paths = ["Left", "Middle", "Right"] as const;
const random = (n: number) => Math.floor(Math.random() * n);
const newTarget = (game: GameId) => game === "butterflies" ? random(4) : random(3);

export default function GardenGames({ initialScores, timeOfDay }: { initialScores: GameScore[]; timeOfDay: string }) {
  const [open, setOpen] = useState(false);
  const [game, setGame] = useState<GameId | null>(null);
  const [mode, setMode] = useState<GameMode>("cozy");
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const [turn, setTurn] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [target, setTarget] = useState(0);
  const [sequence, setSequence] = useState<number[]>([]);
  const [sequenceStep, setSequenceStep] = useState(0);
  const [showSequence, setShowSequence] = useState(false);
  const [message, setMessage] = useState("");
  const [scores, setScores] = useState<GameScore[]>(initialScores);
  const [saving, startSaving] = useTransition();
  const savedSession = useRef(false);
  const active = games.find(g => g.id === game);
  const best = useMemo(() => scores.find(s => s.game_id === game && s.mode === mode)?.best_score ?? 0, [scores,game,mode]);
  const featured: GameId = timeOfDay === "dawn" ? "seeds" : timeOfDay === "dusk" ? "bunny" : timeOfDay === "night" ? "fireflies" : "butterflies";

  useEffect(() => {
    if (!running || mode !== "arcade" || finished) return;
    const timer = window.setInterval(() => setSeconds(s => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [running,mode,finished]);
  useEffect(() => {
    if (running && mode === "arcade" && seconds === 0) {
      setRunning(false); setFinished(true);
    }
  }, [running,mode,seconds]);
  useEffect(() => {
    if (!finished || !game || savedSession.current) return;
    savedSession.current = true;
    const g = game, m = mode, s = score;
    startSaving(async () => {
      const result = await saveGardenGameScore(g,m,s);
      if (result.ok) {
        setScores(prev => [...prev.filter(x => x.game_id !== g || x.mode !== m),
          { game_id: g, mode: m, best_score: result.best }]);
        setMessage("Personal best saved.");
      } else setMessage(result.message ?? "Could not save your score.");
    });
  }, [finished,game,mode,score]);

  function start(g: GameId, m: GameMode) {
    setGame(g); setMode(m); setRunning(true); setFinished(false); setScore(0);
    setTurn(0); setSeconds(30); setTarget(newTarget(g)); setSequenceStep(0);
    setMessage(""); savedSession.current = false;
    if (g === "butterflies") {
      const seq = Array.from({length:3},()=>random(4));
      setSequence(seq); setShowSequence(true);
    } else setShowSequence(false);
  }
  function next(correct: boolean) {
    if (!running || finished) return;
    if (correct) setScore(s => s + (mode === "arcade" ? 10 : 1));
    else if (mode === "arcade") setScore(s => Math.max(0,s - 2));
    const nextTurn = turn + 1;
    setTurn(nextTurn);
    if (mode === "cozy" && nextTurn >= 10) { setRunning(false); setFinished(true); return; }
    setTarget(newTarget(game!));
  }
  function answer(choice: number) {
    if (!running || finished || showSequence || !game) return;
    if (game === "butterflies") {
      if (choice !== sequence[sequenceStep]) {
        setMessage("Try the flower sequence again.");
        if (mode === "arcade") setScore(s=>Math.max(0,s-2));
        setSequenceStep(0);
        return;
      }
      if (sequenceStep + 1 < sequence.length) {
        setSequenceStep(s => s + 1);
        setMessage("Keep going!");
        return;
      }
      setSequenceStep(0);
      const nextTurn = turn + 1;
      setScore(s => s + (mode === "arcade" ? 10 : 1));
      setTurn(nextTurn);
      if (mode === "cozy" && nextTurn >= 5) { setRunning(false); setFinished(true); return; }
      setSequence(Array.from({length:Math.min(5,3+Math.floor(nextTurn/2))},()=>random(4)));
      setShowSequence(true); setMessage("A new flower pattern!");
    } else {
      const correct = game === "bunny" ? choice !== target : choice === target;
      setMessage(correct ? (game === "bunny" ? "Safe hop!" : "Nice catch!") : (game === "bunny" ? "Oops, blocked path!" : "Try another!"));
      next(correct);
    }
  }

  return <div className="mt-4 rounded-2xl border border-[#d7e1b8] bg-white/95 p-4 text-[#304d2e] shadow-sm">
    <button type="button" onClick={() => {setOpen(v=>!v); if (running) {setRunning(false);setFinished(true);} }}
      aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-bold">
      <span>🎮 Garden games <span className="text-xs font-normal text-[#617253]">· {games.find(g=>g.id===featured)?.title} is visiting</span></span>
      <span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    {open && !game && <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {games.map(g => <div key={g.id} className="rounded-xl border border-[#e0e7c8] bg-[#f6f9ec] p-3">
        <div className="text-xl" aria-hidden="true">{g.icon}</div>
        <p className="font-bold">{g.title} {featured===g.id && <span className="text-xs font-medium text-[#56773d]">· Here now</span>}</p>
        <p className="mt-1 text-sm">{g.description}</p>
        <p className="mt-1 text-xs text-[#617253]">{g.hours} · Cozy best {scores.find(s=>s.game_id===g.id&&s.mode==="cozy")?.best_score??0} · Arcade best {scores.find(s=>s.game_id===g.id&&s.mode==="arcade")?.best_score??0}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={()=>start(g.id,"cozy")} className="min-h-11 rounded-full bg-[#e4edcf] px-4 py-2 text-sm font-bold">Cozy</button>
          <button type="button" onClick={()=>start(g.id,"arcade")} className="min-h-11 rounded-full bg-[#47692d] px-4 py-2 text-sm font-bold text-white">Arcade</button>
        </div>
      </div>)}
    </div>}
    {open && game && <div className="mt-3">
      <button type="button" className="mb-3 min-h-11 text-sm font-bold underline" onClick={()=>{if(running){setRunning(false);setFinished(true);}setGame(null);}}>← All games</button>
      <h3 className="text-xl font-black">{active?.icon} {active?.title} <span className="text-sm font-medium">· {mode}</span></h3>
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm"><span>Score: <b>{score}</b> · Best: <b>{best}</b></span><span>{mode==="arcade"?seconds+" seconds left":game==="butterflies"?turn+"/5 patterns":turn+"/10 turns"}</span></div>
      {!finished && running && <div className="mt-4 rounded-2xl bg-[#eaf1da] p-4 text-center">
        {game === "seeds" && <><p className="mb-4 font-bold">Catch the sunflower seed! 🌻</p><div className="grid grid-cols-3 gap-2">{["🌻","🍂","🪨"].map((v,i)=><button type="button" key={i} onClick={()=>answer(i)} className="min-h-20 rounded-xl bg-white text-4xl focus-visible:outline-4 focus-visible:outline-[#47692d]">{[v,["🍂","🌻","🪨"][i],["🪨","🍂","🌻"][i]][target]}</button>)}</div></>}
        {game === "butterflies" && <><p className="mb-3 font-bold">{showSequence?"Remember these flowers in order":"Tap the flowers in the same order"}</p>{showSequence && <p className="mb-3 text-3xl tracking-widest" aria-label={"Flower pattern: "+sequence.map(i=>flowers[i]).join(", ")}>{sequence.map(i=>flowers[i]).join(" ")}</p>}<div className="grid grid-cols-4 gap-2">{flowers.map((f,i)=><button type="button" key={i} disabled={showSequence} onClick={()=>answer(i)} className="min-h-16 rounded-xl bg-white text-3xl disabled:opacity-40">{f}</button>)}</div>{showSequence && <button type="button" onClick={()=>{setShowSequence(false);setMessage("");}} className="mt-4 min-h-11 rounded-full bg-[#47692d] px-5 py-2 font-bold text-white">I remember! ▶</button>}</>}
        {game === "bunny" && <><p className="mb-4 font-bold">🐰 Hop along a path without a rock!</p><div className="grid grid-cols-3 gap-2">{paths.map((p,i)=><button type="button" key={p} onClick={()=>answer(i)} className="min-h-24 rounded-xl bg-white text-sm font-bold"><span className="block text-3xl">{target===i?"🪨":"🌿"}</span>{p}</button>)}</div></>}
        {game === "fireflies" && <><p className="mb-4 font-bold">Catch the glowing firefly!</p><div className="grid grid-cols-3 gap-2">{[0,1,2].map(i=><button type="button" key={i} onClick={()=>answer(i)} className="min-h-24 rounded-xl bg-[#263b48] text-4xl text-white">{i===target?"✨":"·"}</button>)}</div></>}
      </div>}
      {finished && <div className="mt-4 rounded-xl bg-[#eaf1da] p-4 text-center"><p className="text-lg font-bold">Game finished! Score: {score}</p><p className="mt-1 text-sm">{saving?"Saving your personal best…":message}</p><button type="button" onClick={()=>start(game,mode)} className="mt-3 min-h-11 rounded-full bg-[#47692d] px-5 py-2 font-bold text-white">Play again</button></div>}
      {!finished && message && <p className="mt-2 text-sm" aria-live="polite">{message}</p>}
    </div>}
  </div>;
}
