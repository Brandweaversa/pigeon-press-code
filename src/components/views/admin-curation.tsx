"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pin, Eye, EyeOff, Star, X, ChevronUp, ChevronDown, Sparkles, LibraryBig, LayoutGrid, CalendarClock, Filter } from "lucide-react";
import { api, post, put } from "@/lib/api";
import { withBusy } from "@/lib/busy";
import { imgSrc } from "@/components/shared";
import { useLiveSettings } from "@/components/use-live-settings";
import { csvIds, intInRange, type SettingsKey } from "@/lib/settingsClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Cat = { id: string; name: string; slug: string; magazines: number };
type AdminEd = {
  id: string;
  title: string;
  issueNumber?: string | null;
  thumbnailImageId?: string;
  publishedAt: string;
  periodYear?: number | null;
  periodIndex?: number | null;
  magazine: { id: string; name: string };
  publisher: { id: string; companyName: string; status: string };
};
type AdminMag = {
  id: string;
  name: string;
  logoImageId: string;
  featured: boolean;
  editionsCount?: number;
  publisher?: { id?: string; companyName: string } | null;
};

/** Bounded integer field — commits on blur / Enter like the design console,
 *  snapping back to the saved value when the input is invalid. Pass `key` set
 *  to the saved value so the field remounts (and re-syncs) when it changes
 *  server-side. */
function NumberField({
  value,
  min,
  max,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (v: string) => void;
}) {
  const [text, setText] = useState(String(value));
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = Number(text);
        if (text.trim() && Number.isFinite(n) && n >= min && n <= max && Number.isInteger(n)) onCommit(String(Math.round(n)));
        else setText(String(value));
      }}
      className="bg-white"
    />
  );
}

/** Chip toggle used for the category / publisher multi-select filters. */
function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition",
        active ? "bg-primary text-primary-foreground ring-primary" : "bg-white/80 text-black/60 ring-black/10 hover:bg-white"
      )}
    >
      {children}
    </button>
  );
}

/** One ordered row with move up / down controls. When `thumbId` is set the
 *  row shows the edition's full cover so the admin can see what they order. */
function OrderRow({
  title,
  sub,
  thumbId,
  issue,
  onUp,
  onDown,
  first,
  last,
  trailing,
}: {
  title: string;
  sub?: string;
  thumbId?: string | null;
  issue?: string | null;
  onUp: () => void;
  onDown: () => void;
  first: boolean;
  last: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-white/70 px-3 py-2 ring-1 ring-black/5">
      {thumbId && (
        <div className="h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-black/10">
          <img
            src={imgSrc(thumbId, "/icons/icon-192.png")}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-black">
          {title}
          {issue ? <span className="font-normal text-black/45"> · Issue {issue}</span> : null}
        </p>
        {sub ? <p className="truncate text-xs text-black/50">{sub}</p> : null}
      </div>
      {trailing}
      <div className="flex shrink-0 flex-col">
        <button type="button" aria-label={`Move ${title} up`} disabled={first} onClick={onUp} className="text-black/35 hover:text-primary disabled:opacity-25">
          <ChevronUp className="h-4 w-4" />
        </button>
        <button type="button" aria-label={`Move ${title} down`} disabled={last} onClick={onDown} className="text-black/35 hover:text-primary disabled:opacity-25">
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

function SectionCard({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white/85 p-5 ring-1 ring-black/5">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-primary">{icon}</span>
        <h3 className="font-bold text-black">{title}</h3>
      </div>
      {hint ? <p className="mb-3 text-xs text-black/50">{hint}</p> : null}
      {children}
    </section>
  );
}

/**
 * Admin "Content curation" console — Discover feed settings and the public
 * Magazines catalogue settings. Everything is stored in the Setting table via
 * /api/settings and saved immediately (optimistically) on each change, like
 * the design console.
 */
export function CurationConsole() {
  const qc = useQueryClient();
  const settings = useLiveSettings();

  const { data: cats } = useQuery({ queryKey: ["categories"], queryFn: () => api<Cat[]>("/api/categories") });
  const { data: allEds } = useQuery({ queryKey: ["editions", "admin-all"], queryFn: () => api<AdminEd[]>("/api/editions?scope=all") });
  const { data: allMags } = useQuery({ queryKey: ["magazines", "admin-all"], queryFn: () => api<AdminMag[]>("/api/magazines?scope=all") });

  /** Optimistically update the settings cache, then persist. */
  const save = useMutation({
    mutationFn: (b: Partial<Record<SettingsKey, string>>) => put<Record<SettingsKey, string>>("/api/settings", b),
    onSuccess: (s) => qc.setQueryData(["settings"], s),
    onError: (e) => toast.error((e as Error).message),
  });

  const featureMut = useMutation({
    mutationFn: (b: { id: string; action: string }) => withBusy("Updating…", () => post("/api/admin/review", { type: "magazine", id: b.id, action: b.action })),
    onSuccess: (_r, b) => {
      toast.success(b.action === "feature" ? "Featured on the Magazines catalogue." : "Removed from featured.");
      qc.invalidateQueries({ queryKey: ["magazines"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!settings) return <div className="h-64 animate-pulse rounded-2xl bg-muted" />;

  const set = (key: SettingsKey, value: string) => save.mutate({ [key]: value });
  const saveList = (key: SettingsKey, ids: string[]) => set(key, ids.join(","));

  const edById = new Map((allEds || []).map((e) => [e.id, e]));
  const magById = new Map((allMags || []).map((m) => [m.id, m]));

  // ---- discover ----
  const pinned = csvIds(settings.discover_pinned_ids);
  const edOrder = csvIds(settings.discover_rank_ids);
  const featured = csvIds(settings.discover_featured_ids);
  const orderMode = settings.discover_order === "manual" ? "manual" : "newest";
  const discoverCats = csvIds(settings.discover_category_ids);
  const discoverPubs = csvIds(settings.discover_publisher_ids);
  const feedPublishers = [...new Map((allEds || []).filter((e) => e.publisher.status === "APPROVED").map((e) => [e.publisher.id, e.publisher])).values()];

  // ---- magazines ----
  const magSort = settings.magazines_sort;
  const hiddenMags = csvIds(settings.magazines_hidden_ids);
  const magCats = csvIds(settings.magazines_category_ids);
  const magOrder = csvIds(settings.magazines_rank_ids);

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const move = (arr: string[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return arr;
    const next = [...arr];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };

  // combined curated orders: ranked first, then everything else newest-first
  const edCombined = [...edOrder.filter((id) => edById.has(id)), ...(allEds || []).map((e) => e.id).filter((id) => !edOrder.includes(id) && !pinned.includes(id) && edById.has(id))];
  const magCombined = [...magOrder.filter((id) => magById.has(id)), ...(allMags || []).map((m) => m.id).filter((id) => !magOrder.includes(id) && magById.has(id))];

  const unPinnedEds = (allEds || []).filter((e) => !pinned.includes(e.id));
  const unFeaturedEds = (allEds || []).filter((e) => !featured.includes(e.id));
  /** Edition row sub-line: magazine, issue number and publish date. */
  const edSub = (e: AdminEd) =>
    `${e.magazine.name} · published ${new Date(e.publishedAt).toLocaleDateString()}`;

  return (
    <div className="space-y-6">
      {/* ============================ DISCOVER ============================ */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-black">
          <Sparkles className="h-5 w-5 text-primary" /> Discover feed
        </h3>
        <div className="space-y-4">
          <SectionCard icon={<LayoutGrid className="h-4.5 w-4.5" />} title="Feed basics" hint="How many editions to show and in what order.">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label className="text-xs text-black/55">Editions to show (1–100)</Label>
                <NumberField
                  key={settings.discover_limit}
                  value={intInRange(settings.discover_limit, 60, 1, 100)}
                  min={1}
                  max={100}
                  onCommit={(v) => set("discover_limit", v)}
                />
              </div>
              <div>
                <Label className="text-xs text-black/55">Order</Label>
                <Select value={orderMode} onValueChange={(v) => set("discover_order", v)}>
                  <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="manual">Manual / curated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-black/55">Hide editions older than (days)</Label>
                <NumberField
                  key={settings.discover_max_age_days}
                  value={intInRange(settings.discover_max_age_days, 0, 0, 365)}
                  min={0}
                  max={365}
                  onCommit={(v) => set("discover_max_age_days", v)}
                />
                <p className="mt-1 text-[11px] text-black/45">0 = no age limit.</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard icon={<Filter className="h-4.5 w-4.5" />} title="Category filter" hint="Restrict the feed to selected categories — none selected means every category. Readers can still filter further with the chips on Discover.">
            <div className="flex flex-wrap gap-2">
              {(cats || []).length === 0 && <p className="text-sm text-black/45">No categories yet.</p>}
              {(cats || []).map((c) => (
                <FilterChip key={c.id} active={discoverCats.includes(c.id)} onClick={() => saveList("discover_category_ids", toggle(discoverCats, c.id))}>
                  {c.name}
                </FilterChip>
              ))}
            </div>
          </SectionCard>

          <SectionCard icon={<Filter className="h-4.5 w-4.5" />} title="Publisher filter" hint="Restrict the feed to selected publishers — none selected means every approved publisher.">
            <div className="flex flex-wrap gap-2">
              {feedPublishers.length === 0 && <p className="text-sm text-black/45">No editions published yet.</p>}
              {feedPublishers.map((p) => (
                <FilterChip key={p.id} active={discoverPubs.includes(p.id)} onClick={() => saveList("discover_publisher_ids", toggle(discoverPubs, p.id))}>
                  {p.companyName}
                </FilterChip>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            icon={<Pin className="h-4.5 w-4.5" />}
            title="Pinned editions"
            hint="Pinned editions float to the top of the feed in this order — even outside the filters and the age limit."
          >
            {(allEds || []).length === 0 ? (
              <p className="text-sm text-black/45">No editions yet.</p>
            ) : (
              <>
                <Select onValueChange={(id) => id && saveList("discover_pinned_ids", [...pinned, id])}>
                  <SelectTrigger className="w-full bg-white"><SelectValue placeholder="Pin an edition to the top…" /></SelectTrigger>
                  <SelectContent>
                    {unPinnedEds.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title} — {e.magazine.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {pinned.length === 0 ? (
                  <p className="mt-2 text-sm text-black/45">Nothing pinned.</p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {pinned.map((id, i) => {
                      const e = edById.get(id);
                      return (
                        <OrderRow
                          key={id}
                          title={e ? e.title : id}
                          sub={e ? edSub(e) : undefined}
                          thumbId={e?.thumbnailImageId}
                          issue={e?.issueNumber}
                          first={i === 0}
                          last={i === pinned.length - 1}
                          onUp={() => saveList("discover_pinned_ids", move(pinned, i, -1))}
                          onDown={() => saveList("discover_pinned_ids", move(pinned, i, 1))}
                          trailing={
                            <button type="button" aria-label={`Unpin ${e?.title ?? id}`} onClick={() => saveList("discover_pinned_ids", pinned.filter((x) => x !== id))} className="text-black/35 hover:text-red-600">
                              <X className="h-4 w-4" />
                            </button>
                          }
                        />
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </SectionCard>

          {orderMode === "manual" && (
            <SectionCard
              icon={<CalendarClock className="h-4.5 w-4.5" />}
              title="Curated order"
              hint="Drag-free ordering: use the arrows. Editions you leave untouched follow newest-first at the end. Pinned editions are managed above and always come first."
            >
              {(allEds || []).length === 0 ? (
                <p className="text-sm text-black/45">No editions yet.</p>
              ) : (
                <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
                  {edCombined.map((id, i) => {
                    const e = edById.get(id);
                    if (!e) return null;
                    return (
                      <OrderRow
                        key={id}
                        title={e.title}
                        sub={edSub(e)}
                        thumbId={e.thumbnailImageId}
                        issue={e.issueNumber}
                        first={i === 0}
                        last={i === edCombined.length - 1}
                        onUp={() => saveList("discover_rank_ids", move(edCombined, i, -1))}
                        onDown={() => saveList("discover_rank_ids", move(edCombined, i, 1))}
                      />
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          )}

          <SectionCard
            icon={<Star className="h-4.5 w-4.5" />}
            title="Featured carousel"
            hint="Editions shown in the Featured strip at the top of Discover — an auto-sliding carousel above the Latest editions grid. Order with the arrows; the strip slides in a loop."
          >
            {(allEds || []).length === 0 ? (
              <p className="text-sm text-black/45">No editions yet.</p>
            ) : (
              <>
                <Select onValueChange={(id) => id && saveList("discover_featured_ids", [...featured, id])}>
                  <SelectTrigger className="w-full bg-white"><SelectValue placeholder="Add an edition to Featured…" /></SelectTrigger>
                  <SelectContent>
                    {unFeaturedEds.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.title} — {e.magazine.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {featured.length === 0 ? (
                  <p className="mt-2 text-sm text-black/45">Nothing featured yet — the strip stays hidden until you add editions.</p>
                ) : (
                  <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                    {featured.map((id, i) => {
                      const e = edById.get(id);
                      if (!e) return null;
                      return (
                        <OrderRow
                          key={id}
                          title={e.title}
                          sub={edSub(e)}
                          thumbId={e.thumbnailImageId}
                          issue={e.issueNumber}
                          first={i === 0}
                          last={i === featured.length - 1}
                          onUp={() => saveList("discover_featured_ids", move(featured, i, -1))}
                          onDown={() => saveList("discover_featured_ids", move(featured, i, 1))}
                          trailing={
                            <button
                              type="button"
                              aria-label={`Remove ${e.title} from featured`}
                              onClick={() => saveList("discover_featured_ids", featured.filter((x) => x !== id))}
                              className="text-black/35 hover:text-red-600"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          }
                        />
                      );
                    })}
                  </ul>
                )}
                {featured.some((id) => !edById.has(id)) && (
                  <p className="mt-2 text-[11px] text-amber-700">
                    One or more featured editions no longer exist — they are skipped until removed.
                  </p>
                )}
              </>
            )}
          </SectionCard>
        </div>
      </div>

      {/* ============================ MAGAZINES ============================ */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-black">
          <LibraryBig className="h-5 w-5 text-primary" /> Magazines catalogue
        </h3>
        <div className="space-y-4">
          <SectionCard icon={<LayoutGrid className="h-4.5 w-4.5" />} title="Catalogue basics" hint="Sort order and how many magazines the public catalogue shows.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-xs text-black/55">Sort order</Label>
                <Select value={magSort} onValueChange={(v) => set("magazines_sort", v)}>
                  <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="featured">Featured first</SelectItem>
                    <SelectItem value="newest">Newest</SelectItem>
                    <SelectItem value="alpha">Alphabetical</SelectItem>
                    <SelectItem value="manual">Manual / curated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-black/55">Magazines to show (1–200)</Label>
                <NumberField
                  key={settings.magazines_limit}
                  value={intInRange(settings.magazines_limit, 200, 1, 200)}
                  min={1}
                  max={200}
                  onCommit={(v) => set("magazines_limit", v)}
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard icon={<Filter className="h-4.5 w-4.5" />} title="Category filter" hint="Restrict the catalogue to selected categories — none selected means every category. Readers can organize further with the category chips on the Magazines screen.">
            <div className="flex flex-wrap gap-2">
              {(cats || []).length === 0 && <p className="text-sm text-black/45">No categories yet.</p>}
              {(cats || []).map((c) => (
                <FilterChip key={c.id} active={magCats.includes(c.id)} onClick={() => saveList("magazines_category_ids", toggle(magCats, c.id))}>
                  {c.name}
                </FilterChip>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            icon={<Eye className="h-4.5 w-4.5" />}
            title="Magazines"
            hint="Feature titles for the catalogue, hide them from the public catalogue and Discover (deep links still work), and — in manual mode — curate the order."
          >
            {(allMags || []).length === 0 ? (
              <p className="text-sm text-black/45">No magazines yet.</p>
            ) : (
              <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
                {(magSort === "manual" ? magCombined : (allMags || []).map((m) => m.id)).map((id, i, arr) => {
                  const m = magById.get(id);
                  if (!m) return null;
                  const isHidden = hiddenMags.includes(id);
                  const ordered = magSort === "manual";
                  return (
                    <li key={id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/70 px-3 py-2 ring-1 ring-black/5">
                      <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/60 ring-1 ring-black/10">
                        <img src={imgSrc(m.logoImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-contain" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-black">{m.name}</p>
                          {m.featured && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Featured" />}
                          {isHidden && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">HIDDEN</span>}
                        </div>
                        <p className="truncate text-xs text-black/50">
                          {m.publisher?.companyName || "Unknown publisher"}
                          {m.editionsCount !== undefined ? ` · ${m.editionsCount} edition${m.editionsCount === 1 ? "" : "s"}` : ""}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={m.featured ? "default" : "outline"}
                        className="h-8 gap-1 px-2 text-xs"
                        onClick={() => featureMut.mutate({ id, action: m.featured ? "unfeature" : "feature" })}
                      >
                        <Star className={cn("h-3.5 w-3.5", m.featured && "fill-current")} /> {m.featured ? "Featured" : "Feature"}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-black/40 hover:text-primary"
                        aria-label={isHidden ? `Show ${m.name}` : `Hide ${m.name}`}
                        onClick={() => saveList("magazines_hidden_ids", toggle(hiddenMags, id))}
                      >
                        {isHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                      {ordered && (
                        <div className="flex shrink-0 flex-col">
                          <button type="button" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => saveList("magazines_rank_ids", move(magCombined, i, -1))} className="text-black/35 hover:text-primary disabled:opacity-25">
                            <ChevronUp className="h-4 w-4" />
                          </button>
                          <button type="button" aria-label={`Move ${m.name} down`} disabled={i === arr.length - 1} onClick={() => saveList("magazines_rank_ids", move(magCombined, i, 1))} className="text-black/35 hover:text-primary disabled:opacity-25">
                            <ChevronDown className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
