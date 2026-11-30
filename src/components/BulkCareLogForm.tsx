"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Droplets, Leaf, Search, Sprout, X } from "lucide-react";
import { toast } from "sonner";
import { listBulkCarePlants, type ActionResult } from "../app/actions/plant-actions";
import { bulkActions, groupPlants, searchBulkPlants, setVisibleSelection, isActivePlant, type BulkPlant, type CareGroup } from "../lib/bulk-care";

type Props = { action: (state: ActionResult | null, data: FormData) => Promise<ActionResult> };
const groups = [{ value: "all", label: "All plants", Icon: Leaf }, { value: "soil", label: "Soil", Icon: Sprout }, { value: "water", label: "Water", Icon: Droplets }] as const;
const field = "block w-full rounded-xl border border-[#d6d8be] bg-white p-3 text-base text-[#341705]";
function localDate() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
function BulkDialog({ action, close }: Props & { close: () => void }) {
  const [plants, setPlants] = useState<BulkPlant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState<CareGroup>("all");
  const [inactive, setInactive] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);
  const [activity, setActivity] = useState(bulkActions.all[0].value);
  const [date, setDate] = useState(localDate);
  const [notes, setNotes] = useState("");
  const [privateLog, setPrivateLog] = useState(true);
  const [state, formAction, pending] = useActionState(action, null);
  const dialog = useRef<HTMLDialogElement>(null);
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { el?.close(); document.body.style.overflow = before; };
  }, []);
  useEffect(() => {
    let current = true;
    listBulkCarePlants().then(r => {
      if (!current) return;
      if (r.error) setError(r.error);
      else { setPlants(r.plants); setSelected(new Set(groupPlants(r.plants,"all",false).map(p=>p.id))); }
    }).catch(() => { if(current) setError("Could not load your plants. Please try again."); })
      .finally(() => { if(current) setLoading(false); });
    return () => { current = false; };
  }, [attempt]);
  useEffect(() => { if(state?.ok) { toast.success(state.message); close(); } }, [state,close]);
  const eligible = groupPlants(plants,group,inactive);
  const visible = searchBulkPlants(eligible,query).filter(p=>!onlySelected || selected.has(p.id));
  const ids = eligible.filter(p=>selected.has(p.id)).map(p=>p.id);
  const count = ids.length;
  const checkedCount = visible.filter(p=>selected.has(p.id)).length;
  const allVisible = visible.length>0 && checkedCount===visible.length;
  useEffect(() => { if(master.current) master.current.indeterminate = checkedCount>0 && !allVisible; }, [checkedCount,allVisible]);
  function changeGroup(value: CareGroup) {
    if(value===group) return;
    setGroup(value); setSelected(new Set(groupPlants(plants,value,inactive).map(p=>p.id)));
    setActivity(prev=>bulkActions[value].some(a=>a.value===prev)?prev:bulkActions[value][0].value);
    setQuery(""); setOnlySelected(false);
  }
  function toggleInactive(value: boolean) {
    setInactive(value);
    if(!value) setSelected(prev=>new Set([...prev].filter(id=>plants.some(p=>p.id===id && isActivePlant(p)))));
  }
  return (
    <dialog ref={dialog} data-bulk-care-dialog aria-labelledby="bulk-care-title"
      onCancel={e=>{e.preventDefault();if(!pending)close();}}
      className="fixed inset-0 m-auto max-h-[94dvh] w-[min(96vw,42rem)] max-w-none overflow-hidden rounded-2xl border border-[#d6dfb8] bg-[#fffaf1] p-0 text-[#341705] shadow-2xl backdrop:bg-[#302514]/55">
      <form action={formAction} className="flex max-h-[94dvh] flex-col">
        <header className="flex items-center gap-3 border-b border-[#e2dfce] bg-[#edf2da] p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#dce8b2] text-2xl" aria-hidden="true">🌱</span>
          <div className="flex-1"><h2 id="bulk-care-title" className="text-xl font-bold">Bulk care</h2><p className="text-sm text-[#59613b]">One update, lots of happy plants.</p></div>
          <button type="button" aria-label="Close bulk care" disabled={pending} onClick={close} className="rounded-lg p-2 hover:bg-white"><X size={22}/></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <fieldset disabled={pending||loading||Boolean(error)} className="min-w-0 space-y-5">
            <input type="hidden" name="plant_ids" value={JSON.stringify(ids)}/>
            <input type="hidden" name="care_group" value={group}/>
            <section aria-label="Plant selection">
              <div className="mb-2 flex justify-between"><h3 className="font-bold">1. Pick your plants</h3><span className="text-sm font-semibold text-[#536221]">{count} selected</span></div>
              <div className="grid grid-cols-3 gap-2">
                {groups.map(({value,label,Icon})=><button type="button" key={value} aria-pressed={group===value} onClick={()=>changeGroup(value)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-sm font-semibold ${group===value?"border-[#627b2c] bg-[#e0ebba] text-[#344612]":"border-[#e0dcca] bg-white/70 text-[#58472d]"}`}><Icon size={19}/><span>{label} <small>{groupPlants(plants,value,inactive).length}</small></span></button>)}
              </div>
              <div className="mt-3 overflow-hidden rounded-xl border border-[#dedfc9] bg-white">
                <div className="space-y-2 border-b border-[#e5e6d7] p-3">
                  <label className="flex items-center gap-2 rounded-lg border border-[#d6d8be] px-3"><Search size={17} className="shrink-0 text-[#626e3d]"/><input aria-label="Search plants" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a plant or location" className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none"/>{query&&<button type="button" aria-label="Clear search" onClick={()=>setQuery("")}><X size={16}/></button>}</label>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <label className="flex min-h-10 items-center gap-2"><input ref={master} type="checkbox" checked={allVisible} disabled={!visible.length} onChange={e=>setSelected(prev=>setVisibleSelection(prev,visible,e.target.checked))} className="h-5 w-5 accent-[#60792c]"/>{query||onlySelected?"Select visible":"Select all"}</label>
                    <button type="button" onClick={()=>{setSelected(new Set());setOnlySelected(false);}} className="min-h-10 px-2 text-[#59682e] underline">Clear all</button>
                    <button type="button" aria-pressed={onlySelected} onClick={()=>setOnlySelected(v=>!v)} className={`min-h-10 rounded-lg px-2 ${onlySelected?"bg-[#dce8b2]":"bg-[#f0f2e5]"}`}>Selected only</button>
                  </div>
                </div>
                <div className="max-h-[30dvh] min-h-20 overflow-y-auto overscroll-contain">
                  {!visible.length&&<p className="p-5 text-center text-sm text-[#6b624c]">{loading?"Gathering your plants…":query||onlySelected?"No matching plants.":"No plants in this group."}</p>}
                  {visible.map(p=>{const checked=selected.has(p.id);return <label key={p.id} className={`flex min-h-14 cursor-pointer items-center gap-3 border-b border-[#ecebdf] px-3 py-2 last:border-0 ${checked?"bg-[#f1f6df]":"bg-white"}`}><input type="checkbox" aria-label={p.name} checked={checked} onChange={e=>setSelected(prev=>setVisibleSelection(prev,[p],e.target.checked))} className="h-5 w-5 shrink-0 accent-[#60792c]"/><span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#e7edcf] text-lg">{p.in_soil?"🪴":"💧"}</span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">{p.name}</span><span className="block break-words text-xs text-[#665b46]">{[p.in_soil?"Soil":"Water",p.location,!isActivePlant(p)?p.plant_status:null].filter(Boolean).join(" · ")}</span></span>{checked&&<Check size={17} className="shrink-0 text-[#60792c]"/>}</label>;})}
                </div>
                <p className="border-t border-[#e5e6d7] px-3 py-2 text-xs text-[#5f6546]" aria-live="polite">{count} of {eligible.length} included · {eligible.length-count} excluded{query?` · ${visible.length} shown`:""}</p>
              </div>
              <label className="mt-3 flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={inactive} onChange={e=>toggleInactive(e.target.checked)} className="h-5 w-5 accent-[#60792c]"/> Show archived and gifted plants</label>
            </section>
            <section aria-label="Care details" className="space-y-3">
              <h3 className="font-bold">2. What did you do?</h3>
              <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm font-semibold">Activity<select name="action_type" value={activity} onChange={e=>setActivity(e.target.value)} className={field} required>{bulkActions[group].map(a=><option key={a.value} value={a.value}>{a.label}</option>)}</select></label><label className="space-y-1 text-sm font-semibold">Date<input type="date" name="action_date" value={date} onChange={e=>setDate(e.target.value)} className={field+" min-w-0"} required/></label></div>
              <label className="block space-y-1 text-sm font-semibold">Notes (optional)<textarea name="notes" rows={3} maxLength={5000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Anything worth remembering?" className={field}/></label>
              <label className="flex min-h-10 items-center gap-2 text-sm"><input name="is_private" type="checkbox" checked={privateLog} onChange={e=>setPrivateLog(e.target.checked)} className="h-5 w-5 accent-[#60792c]"/> Keep these logs private</label>
            </section>
          </fieldset>
          {error&&<div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}<button type="button" onClick={()=>{setLoading(true);setError("");setAttempt(v=>v+1);}} className="ml-3 font-bold underline">Retry</button></div>}
          {state&&!state.ok&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{state.message}</p>}
        </div>
        <footer className="shrink-0 border-t border-[#dce0c7] bg-[#fffaf1] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <p className="mb-2 text-center text-xs text-[#605b43]" aria-live="polite">{count?`${bulkActions[group].find(a=>a.value===activity)?.label} · ${count} plants`:"Select at least one plant."}</p>
          <button type="submit" disabled={loading||Boolean(error)||pending||!count||count>5000} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#526b23] px-4 py-3 font-bold text-white disabled:opacity-50"><Check size={19}/>{pending?"Saving your logs…":`Log care for ${count} ${count===1?"plant":"plants"}`}</button>
          {count>5000&&<p className="text-xs text-red-800">Select up to 5,000 plants per batch.</p>}
        </footer>
      </form>
    </dialog>
  );
}
export default function BulkCareLogForm({action}:Props) {
  const [open,setOpen]=useState(false);
  return <><button type="button" className="flex items-center gap-3 rounded px-2 py-2 hover:bg-white/20" onClick={()=>setOpen(true)}>Bulk Log</button>{open&&createPortal(<BulkDialog action={action} close={()=>setOpen(false)}/>, document.body)}</>;
}
