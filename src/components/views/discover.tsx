"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search, Sparkles, Newspaper } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/store";
import { useLiveSettings } from "@/components/use-live-settings";
import { csvIds } from "@/lib/settingsClient";
import { EditionCard, EditionSkeleton, SectionTitle, EmptyState, type EditionCardData } from "@/components/shared";
import { AdBannerCarousel } from "@/components/ad-banner-carousel";
import { FeaturedCarousel } from "@/components/featured-carousel";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

type FeedEdition = EditionCardData;
type Cat = { id: string; name: string; slug: string; magazines: number };

export function DiscoverView() {
  const push = useApp((s) => s.push);
  const settings = useLiveSettings();
  const [q, setQ] = useState("");
  const [catId, setCatId] = useState("");

  // Feed is admin-curated and changes rarely: keep each variant warm for a
  // minute and show the previous list while a search / chip filter refetches
  // instead of flashing a spinner.
  const { data: latest, isLoading } = useQuery({
    queryKey: ["editions", "latest", q, catId],
    queryFn: () =>
      api<FeedEdition[]>(`/api/editions?q=${encodeURIComponent(q)}${catId ? `&categoryId=${catId}` : ""}`),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  // category chips for the reader, narrowed to the admin's allowed set when
  // the feed is restricted to specific categories
  const { data: allCats } = useQuery({ queryKey: ["categories"], queryFn: () => api<Cat[]>("/api/categories"), staleTime: 300_000 });
  const allowedCats = csvIds(settings?.discover_category_ids);
  const cats = (allCats || []).filter((c) => !allowedCats.length || allowedCats.includes(c.id));
  const curated = settings?.discover_order === "manual";

  return (
    <div className="space-y-8">
      {/* sponsored banners — admin-managed, sit above everything on Discover */}
      <AdBannerCarousel />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-black">Discover</h1>
        <p className="mt-1 text-sm text-black/55 md:text-base">
          {curated
            ? "A hand-picked selection by our editors — tap one to start reading."
            : "The latest editions from every publisher on the newsstand — tap one to start reading."}
        </p>
        <div className="mt-4 relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black/40" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search editions, magazines or publishers…"
            className="rounded-full bg-white/80 pl-9 border-black/10"
            aria-label="Search editions"
          />
        </div>
      </motion.div>

      {/* category filter chips */}
      {cats.length > 0 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <button
            onClick={() => setCatId("")}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset transition",
              !catId ? "bg-primary text-primary-foreground ring-primary" : "bg-white/80 text-black/70 ring-black/10 hover:bg-white"
            )}
          >
            All categories
          </button>
          {cats.map((c) => (
            <button
              key={c.id}
              onClick={() => setCatId(c.id === catId ? "" : c.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset transition",
                catId === c.id
                  ? "bg-primary text-primary-foreground ring-primary"
                  : "bg-white/80 text-black/70 ring-black/10 hover:bg-white"
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* admin-curated featured strip — an infinite carousel above the feed */}
      {!q && !catId && <FeaturedCarousel />}

      <section>
        <SectionTitle
          sub={
            q
              ? "Matching editions, newest first"
              : curated
                ? catId
                  ? "Curated picks in this category"
                  : "Curated picks from the newsstand"
                : catId
                  ? "Latest editions in this category"
                  : "Fresh off the press, newest first"
          }
        >
          {q ? (
            `Results for “${q}”`
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-5 w-5 text-primary" /> Latest editions
            </span>
          )}
        </SectionTitle>
        {isLoading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <EditionSkeleton key={i} />
            ))}
          </div>
        ) : (latest || []).length === 0 ? (
          <EmptyState
            icon={<Newspaper className="h-6 w-6" />}
            title="No editions found"
            hint={q || catId ? "Try a different search or category." : "Publishers are setting up their shelves — check back soon."}
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {(latest || []).map((ed, i) => (
              <EditionCard
                key={ed.id}
                ed={ed}
                index={i}
                onOpen={(id) => push({ name: "edition", params: { id } })}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
