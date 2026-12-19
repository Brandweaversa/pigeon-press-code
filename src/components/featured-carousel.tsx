"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/lib/store";
import { imgSrc, SectionTitle } from "@/components/shared";
import { cn } from "@/lib/utils";

type FeaturedEd = {
  id: string;
  title: string;
  issueNumber?: string | null;
  thumbnailImageId: string;
  periodLabel?: string | null;
  magazine: { id: string; name: string; logoImageId?: string | null };
};

const SLIDE_MS = 450;

/** How many cards are visible at once. 2 on mobile, 4 on desktop (md+). */
function usePerView(): number {
  const [perView, setPerView] = useState(2);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setPerView(mq.matches ? 4 : 2);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return perView;
}

/**
 * Featured editions strip on Discover — a horizontally sliding carousel that
 * loops forever: stepping past the last card wraps seamlessly to the first
 * one (and vice versa) using head/tail clones, exactly like the ad banner
 * carousel but with a multi-card page. 2 cards are visible on mobile, 4 on
 * desktop; it auto-advances and can be swiped or driven with the arrows.
 * Renders nothing when the admin has not featured any editions.
 */
export function FeaturedCarousel() {
  const push = useApp((s) => s.push);
  const perView = usePerView();

  const { data } = useQuery({ queryKey: ["featured"], queryFn: () => api<FeaturedEd[]>("/api/featured"), staleTime: 60_000 });
  const items = (data ?? []).slice(0, 12);
  const count = items.length;

  // pos may temporarily point into the clone zone (-perView .. count-1+perView);
  // it is snapped back to a real position right after the slide finishes.
  const [pos, setPos] = useState(0);
  const [anim, setAnim] = useState(true);
  const [paused, setPaused] = useState(false);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchX = useRef<number | null>(null);

  const current = count ? ((pos % count) + count) % count : 0;

  const snapSoon = useCallback(() => {
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      setPos((p) => {
        if (p < 0 || p >= count) {
          setAnim(false); // jump between clones without a visible transition
          return ((p % count) + count) % count;
        }
        return p;
      });
    }, SLIDE_MS + 40);
  }, [count]);

  useEffect(() => {
    return () => {
      if (snapTimer.current) clearTimeout(snapTimer.current);
    };
  }, []);

  // reset position when the featured list or the card count changes —
  // adjusted during render (React's "derive state from props" pattern)
  const layoutKey = `${count}-${perView}`;
  const [lastLayoutKey, setLastLayoutKey] = useState(layoutKey);
  if (lastLayoutKey !== layoutKey) {
    setLastLayoutKey(layoutKey);
    setPos(0);
    setAnim(true);
  }

  const go = useCallback(
    (delta: number) => {
      if (count <= perView) return;
      if (snapTimer.current) clearTimeout(snapTimer.current);
      setAnim(true);
      setPos((p) => {
        const base = p < 0 || p >= count ? ((p % count) + count) % count : p;
        return base + delta;
      });
      snapSoon();
    },
    [count, perView, snapSoon]
  );

  // auto-advance one card at a time; restarts after manual navigation
  useEffect(() => {
    if (paused || count <= perView) return;
    const t = setInterval(() => go(1), 4000);
    return () => clearInterval(t);
  }, [paused, count, perView, go, pos]);

  if (count === 0) return null;

  // Single-page mode (fewer editions than fit on screen): a plain row, no loop.
  const looping = count > perView;
  const slides = looping ? [...items.slice(count - perView), ...items, ...items.slice(0, perView)] : items;
  const offset = looping ? pos + perView : 0;

  return (
    <section aria-roledescription="carousel" aria-label="Featured editions">
      <SectionTitle sub="Hand-picked by our editors — swipe through the picks">
        <span className="inline-flex items-center gap-1.5">
          <Star className="h-5 w-5 fill-amber-400 text-amber-400" /> Featured
        </span>
      </SectionTitle>

      <div
        className="relative mt-3"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={(e) => {
          setPaused(true);
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          const end = e.changedTouches[0]?.clientX ?? null;
          if (start !== null && end !== null && Math.abs(end - start) > 40) go(end < start ? 1 : -1);
          touchX.current = null;
          setPaused(false);
        }}
      >
        <div className="overflow-hidden">
          <div
            className={cn("flex", looping && anim && "transition-transform ease-in-out")}
            style={{
              transform: `translateX(-${offset * (100 / perView)}%)`,
              transitionDuration: `${SLIDE_MS}ms`,
            }}
          >
            {slides.map((ed, i) => {
              const isClone = looping && (i < perView || i >= perView + count);
              return (
                <div
                  key={`${ed.id}-${i}`}
                  className="shrink-0 grow-0 px-1.5 sm:px-2"
                  style={{ width: `${100 / perView}%` }}
                  aria-hidden={isClone || undefined}
                >
                  <button
                    type="button"
                    onClick={() => push({ name: "edition", params: { id: ed.id } })}
                    className="group block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl"
                    aria-label={`Open ${ed.title}`}
                    tabIndex={isClone ? -1 : 0}
                  >
                    <div className="relative overflow-hidden rounded-2xl bg-muted shadow-sm ring-1 ring-black/5 transition-shadow group-hover:shadow-xl">
                      <img
                        src={imgSrc(ed.thumbnailImageId, "/icons/icon-192.png")}
                        alt={`${ed.title} cover`}
                        loading={isClone ? "lazy" : "eager"}
                        draggable={false}
                        className="aspect-[3/4] w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3 pb-2.5 pt-8">
                        <p className="truncate text-sm font-bold text-white">{ed.title}</p>
                        <p className="truncate text-[11px] text-white/75">
                          {ed.magazine.name}
                          {ed.periodLabel ? ` · ${ed.periodLabel}` : ed.issueNumber ? ` · Issue ${ed.issueNumber}` : ""}
                        </p>
                      </div>
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Featured
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {looping && (
          <>
            <button
              type="button"
              aria-label="Previous featured editions"
              onClick={() => go(-1)}
              className="absolute left-1 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-md ring-1 ring-black/10 hover:bg-white md:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next featured editions"
              onClick={() => go(1)}
              className="absolute right-1 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-md ring-1 ring-black/10 hover:bg-white md:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="mt-2.5 flex items-center justify-center gap-1.5">
              {items.map((ed, i) => (
                <button
                  key={ed.id}
                  type="button"
                  aria-label={`Go to featured edition ${i + 1}`}
                  aria-current={i === current}
                  onClick={() => {
                    if (i === current) return;
                    if (snapTimer.current) clearTimeout(snapTimer.current);
                    setAnim(true);
                    setPos(i);
                    snapSoon();
                  }}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    i === current ? "w-5 bg-primary" : "w-1.5 bg-black/20 hover:bg-black/40"
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
