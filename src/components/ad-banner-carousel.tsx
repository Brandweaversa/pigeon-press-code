"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { imgSrc, openExternal } from "@/components/shared";
import { useLiveSettings } from "@/components/use-live-settings";
import { adsIntervalSec, adsRadiusPx } from "@/lib/settingsClient";

type Ad = { id: string; title: string; imageId: string; linkUrl: string | null };

const SLIDE_MS = 500;

/** Count a banner tap on the server. sendBeacon survives the page handing the
 *  visitor over to the browser/custom tab, which a plain fetch would not. */
function trackClick(id: string) {
  const url = `/api/ads/${id}/click`;
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url);
      return;
    }
  } catch {
    // fall through to keepalive fetch
  }
  fetch(url, { method: "POST", keepalive: true }).catch(() => {});
}

/** Rotating sponsored banners shown above the Discover feed. Infinite loop,
 *  slide transition, swipe + arrow + dot navigation. Corner radius and the
 *  seconds per slide come from the ads design settings. Renders nothing
 *  when there are no active banners. */
export function AdBannerCarousel() {
  const settings = useLiveSettings();
  // Banners are admin-managed; a short warm window avoids refetching the
  // carousel on every view change.
  const { data } = useQuery({ queryKey: ["ads"], queryFn: () => api<Ad[]>("/api/ads"), staleTime: 60_000 });
  const banners = data ?? [];
  const count = banners.length;

  // pos may temporarily point at a clone (-1 or count); it is snapped back to
  // a real slide right after the slide transition finishes.
  const [pos, setPos] = useState(0);
  const [anim, setAnim] = useState(true);
  const [paused, setPaused] = useState(false);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchX = useRef<number | null>(null);

  const radius = adsRadiusPx(settings?.ads_radius);
  const interval = adsIntervalSec(settings?.ads_interval);
  const current = count ? ((pos % count) + count) % count : 0;

  const snapSoon = useCallback(() => {
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => {
      setPos((p) => {
        if (p < 0 || p > count - 1) {
          setAnim(false); // jump between clones without a visible transition
          return ((p % count) + count) % count;
        }
        return p;
      });
    }, SLIDE_MS + 30);
  }, [count]);

  useEffect(() => () => {
    if (snapTimer.current) clearTimeout(snapTimer.current);
  }, []);

  const go = useCallback(
    (delta: number) => {
      if (count < 2) return;
      if (snapTimer.current) clearTimeout(snapTimer.current);
      setAnim(true);
      setPos((p) => {
        const base = p < 0 || p > count - 1 ? ((p % count) + count) % count : p;
        return base + delta;
      });
      snapSoon();
    },
    [count, snapSoon]
  );

  // auto-rotate; restarts after manual navigation so every slide gets a full interval
  useEffect(() => {
    if (paused || count < 2) return;
    const t = setInterval(() => go(1), interval * 1000);
    return () => clearInterval(t);
  }, [paused, count, interval, go, pos]);

  if (count === 0) return null;

  const slides = count > 1 ? [banners[count - 1], ...banners, banners[0]] : banners;
  const offset = count > 1 ? pos + 1 : 0;
  const jump = (i: number) => {
    if (i === current) return;
    if (snapTimer.current) clearTimeout(snapTimer.current);
    setAnim(true);
    setPos(i);
    snapSoon();
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Sponsored banners"
      className="relative"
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
      <div className="relative overflow-hidden bg-muted shadow-sm ring-1 ring-black/10" style={{ borderRadius: radius }}>
        <div
          className={cn("flex", count > 1 && anim && "transition-transform ease-in-out")}
          style={{
            transform: `translateX(-${offset * 100}%)`,
            transitionDuration: `${SLIDE_MS}ms`,
          }}
        >
          {slides.map((ad, i) => {
            const inner = (
              <>
                <img
                  src={imgSrc(ad.imageId)}
                  alt={ad.title}
                  className="h-[150px] w-full object-cover sm:h-[200px] md:h-[240px]"
                  loading={i === 1 || count === 1 ? "eager" : "lazy"}
                  draggable={false}
                />
                <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Ad
                </span>
              </>
            );
            return (
              <div
                key={`${ad.id}-${i}`}
                className="relative w-full shrink-0 grow-0 basis-full"
                aria-hidden={count > 1 && (i === 0 || i === slides.length - 1)}
              >
                {ad.linkUrl ? (
                  // openExternal keeps the native new tab in a browser and
                  // makes the tap actually open in the installed app (TWA);
                  // trackClick logs the tap for the admin's live click feed.
                  <a
                    href={ad.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block"
                    onClick={(e) => {
                      trackClick(ad.id);
                      openExternal(e, ad.linkUrl!);
                    }}
                  >
                    {inner}
                  </a>
                ) : (
                  inner
                )}
              </div>
            );
          })}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous banner"
              onClick={() => go(-1)}
              className="absolute left-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-black shadow-md hover:bg-white sm:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next banner"
              onClick={() => go(1)}
              className="absolute right-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-black shadow-md hover:bg-white sm:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
              {banners.map((ad, i) => (
                <button
                  key={ad.id}
                  type="button"
                  aria-label={`Go to banner ${i + 1}`}
                  aria-current={i === current}
                  onClick={() => jump(i)}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    i === current ? "w-5 bg-white" : "w-1.5 bg-white/60 hover:bg-white/90"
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
