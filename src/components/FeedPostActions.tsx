"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { deleteFeedPost, updateFeedPost } from "../app/actions/feed-actions";

type Post = {
  id: number; notes: string | null; action_date: string;
  action_type: string; is_private: boolean;
};
const options = [
  "watered", "water_change", "root_growth", "leaf_growth", "seed_crack",
  "stem_growth", "repotted", "fertilized", "pruned", "pest_check",
  "sunlight_adjusted", "moved_location", "outdoor_transplant",
  "weather_note", "mulched", "flowering", "fruiting", "harvest", "general_update",
];

export default function FeedPostActions({ post }: { post: Post }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateFeedPost({
        id: post.id,
        notes: String(data.get("notes") ?? ""),
        action_date: String(data.get("action_date") ?? ""),
        action_type: String(data.get("action_type") ?? ""),
        is_private: data.get("is_private") === "on",
      });
      setMessage(result.message);
      if (result.ok) { setEditing(false); setMenu(false); router.refresh(); }
    });
  }

  function remove() {
    if (!window.confirm("Permanently delete this care update, its likes and its comments?")) return;
    startTransition(async () => {
      const result = await deleteFeedPost(post.id);
      setMessage(result.message);
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="relative ml-auto shrink-0">
      <button type="button" aria-label="Post options" aria-expanded={menu} onClick={() => setMenu(v => !v)}
        className="rounded-full p-2 text-[#4a2c14] hover:bg-[#4a2c14]/10">
        <MoreHorizontal size={20} aria-hidden="true" />
      </button>
      {menu && (
        <div className="absolute right-0 top-full z-20 mt-1 min-w-36 rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
          <button type="button" onClick={() => { setEditing(true); setMenu(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-stone-100">
            <Pencil size={15} /> Edit
          </button>
          <button type="button" disabled={pending} onClick={remove} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-800 hover:bg-red-50">
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}
      {editing && (
        <div role="dialog" aria-modal="true" aria-label="Edit care update"
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/45 px-4 py-6">
          <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#f9faef] p-5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Edit care update</h2>
              <button aria-label="Close" type="button" onClick={() => setEditing(false)} className="rounded-lg p-2 hover:bg-stone-200"><X size={20} /></button>
            </div>
            <form onSubmit={submit} className="mt-4 space-y-4">
              <label className="block text-sm font-semibold">Activity
                <select name="action_type" defaultValue={post.action_type} className="mt-1 w-full rounded-lg border p-3">
                  {[...new Set([post.action_type, ...options])].map(action=><option key={action} value={action}>{action.replaceAll("_"," ")}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold">Care date
                <input type="date" name="action_date" required defaultValue={post.action_date.slice(0,10)} className="mt-1 w-full rounded-lg border p-3" />
              </label>
              <label className="block text-sm font-semibold">Note
                <textarea name="notes" maxLength={5000} rows={5} defaultValue={post.notes ?? ""} className="mt-1 w-full rounded-lg border p-3" />
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_private" defaultChecked={post.is_private} /> Make this update private</label>
              <p className="text-xs text-stone-600">Photos can be edited from the plant&apos;s care history.</p>
              {message && <p role="status" className="text-sm text-red-800">{message}</p>}
              <button type="submit" disabled={pending} className="rounded-lg bg-[#455411] px-4 py-3 font-semibold text-white disabled:opacity-50">{pending ? "Saving..." : "Save changes"}</button>
            </form>
          </div>
        </div>
      )}
      {!editing && message && <p role="status" className="sr-only">{message}</p>}
    </div>
  );
}
