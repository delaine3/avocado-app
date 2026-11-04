import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";

export type FeedFilters = {
  q: string; searchIn: "notes" | "plant"; action: string;
  sort: "newest" | "oldest"; mine: boolean; since: string;
};
export function getFeedFilters(params: Record<string,string|undefined>): FeedFilters {
  const q = (params.q ?? "").trim().slice(0,80);
  return {
    q,
    searchIn: params.search_in === "plant" ? "plant" : "notes",
    action: /^[a-z_]{1,32}$/.test(params.action ?? "") ? params.action! : "",
    sort: params.sort === "oldest" ? "oldest" : "newest",
    mine: params.mine === "1",
    since: /^\d{4}-\d{2}-\d{2}$/.test(params.since ?? "") ? params.since! : "",
  };
}

export default function FeedFilterForm({ filters, signedIn }: { filters: FeedFilters; signedIn: boolean }) {
  const input = "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900";
  const actions = [
    ["watered","Watered"],["water_change","Water change"],["repotted","Repotted"],
    ["leaf_growth","Leaf growth"],["root_growth","Root growth"],
    ["fertilized","Fertilized"],["pruned","Pruned"],["pest_check","Pest check"],
    ["harvest","Harvest"],["flowering","Flowering"],["fruiting","Fruiting"],
    ["general_update","General update"],
  ];
  return (
    <form action="/feed" method="GET" className="mt-5 rounded-2xl border border-white/60 bg-white/85 p-4 shadow-sm">
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-300 bg-white px-3">
          <Search size={18} aria-hidden="true" className="shrink-0 text-[#455411]" />
          <span className="sr-only">Search feed</span>
          <input type="search" name="q" defaultValue={filters.q} maxLength={80} placeholder="Search updates or plants..."
            className="min-h-11 min-w-0 w-full bg-transparent text-base outline-none" />
        </label>
        <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-[#455411] px-4 text-sm font-bold text-white">Search</button>
      </div>
      <details className="group mt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-[#455411] [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal size={17} aria-hidden="true" /> Filter &amp; sort
        </summary>
        <div className="mt-4 grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Search in
            <select name="search_in" defaultValue={filters.searchIn} className={input}>
              <option value="notes">Update notes</option>
              <option value="plant">Plant names</option>
            </select>
          </label>
          <label className="text-sm font-semibold">Order
            <select name="sort" defaultValue={filters.sort} className={input}>
              <option value="newest">Newest updates first</option>
              <option value="oldest">Oldest updates first</option>
            </select>
          </label>
          <label className="text-sm font-semibold">Care activity
            <select name="action" defaultValue={filters.action} className={input}>
              <option value="">All activities</option>
              {actions.map(([v,label])=><option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Posted since
            <input type="date" name="since" defaultValue={filters.since} className={input} />
          </label>
          {signedIn && <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 p-3 text-sm font-semibold">
            <input type="checkbox" name="mine" value="1" defaultChecked={filters.mine} className="h-5 w-5 accent-[#455411]" />
            Show only my public updates
          </label>}
        </div>
        <div className="mt-4 flex items-center gap-4">
          <button type="submit" className="rounded-xl bg-[#455411] px-4 py-2.5 text-sm font-semibold text-white">Apply filters</button>
          <Link href="/feed" className="text-sm font-semibold text-[#455411] underline">Clear all</Link>
        </div>
      </details>
    </form>
  );
}
