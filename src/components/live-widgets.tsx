"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { MousePointerClick } from "lucide-react";
import { api } from "@/lib/api";

const HEARTBEAT_MS = 30_000; // session heartbeat cadence
const ONLINE_WINDOW_MS = 90_000; // server-side: heartbeat newer than this = online
const CLICK_POLL_MS = 15_000; // how often the admin hears about banner clicks
const ONLINE_POLL_MS = 30_000; // how often the online pill refreshes

/** Stable per-install session id used for the online-users count. */
function getSessionId(): string {
  const KEY = "dot54_sid";
  try {
    let sid = localStorage.getItem(KEY);
    if (!sid || !/^[A-Za-z0-9_-]{8,64}$/.test(sid)) {
      sid =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID().replace(/-/g, "")
          : Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(KEY, sid);
    }
    return sid;
  } catch {
    // Storage blocked (private mode) — a per-page-load session still counts.
    return "anon" + Math.random().toString(36).slice(2, 12);
  }
}

/** Heartbeat every open app sends so admins can see how many users are
 *  online. Runs for every visitor (no sign-in needed), pauses while the
 *  app is in the background, and beats immediately on return. */
export function PresenceBeacon() {
  useEffect(() => {
    const sid = getSessionId();
    let stopped = false;
    const beat = () => {
      if (stopped || document.visibilityState === "hidden") return;
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid }),
        keepalive: true,
      }).catch(() => {});
    };
    beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}

type ClickRow = {
  id: string;
  title: string;
  publisher: string | null;
  clicks: number;
  lastClickAt: string | null;
};

/** The admin's live nerve centre: a sticky "N online" pill plus a toast
 *  whenever a reader clicks a sponsored banner, showing the banner's client
 *  and the running total for that client's banner. */
export function AdminLiveHub() {
  const { data: clickRows } = useQuery({
    queryKey: ["admin-ad-clicks"],
    queryFn: () => api<ClickRow[]>("/api/admin/ads/clicks"),
    refetchInterval: CLICK_POLL_MS,
  });

  // Diff each poll against the previous counts — every banner whose total
  // went up since the last check earns one toast.
  const lastClicks = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!clickRows) return;
    const prev = lastClicks.current;
    for (const r of clickRows) {
      if (prev && r.clicks > (prev.get(r.id) ?? 0)) {
        toast(`“${r.title}” clicked`, {
          description: `${r.publisher ? `${r.publisher} · ` : ""}${r.clicks} click${r.clicks === 1 ? "" : "s"} in total`,
          icon: <MousePointerClick className="h-4 w-4 text-primary" />,
          duration: 6000,
        });
      }
    }
    lastClicks.current = new Map(clickRows.map((r) => [r.id, r.clicks]));
  }, [clickRows]);

  const { data: presence } = useQuery({
    queryKey: ["admin-presence"],
    queryFn: () => api<{ online: number }>("/api/admin/presence"),
    refetchInterval: ONLINE_POLL_MS,
  });

  return (
    // Sticky pill, above the mobile tab bar / floating on desktop. Every open
    // app heartbeats (PresenceBeacon), the server counts heartbeats in the
    // last ONLINE_WINDOW_MS.
    <div
      className="pointer-events-none fixed bottom-[74px] right-3 z-40 md:bottom-5 md:right-5"
      title={`Users with the app open in the last ${Math.round(ONLINE_WINDOW_MS / 1000)} seconds`}
      aria-live="polite"
    >
      <div className="flex items-center gap-2 rounded-full bg-white/90 py-1.5 pl-2.5 pr-3.5 shadow-md ring-1 ring-black/10 backdrop-blur">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
        </span>
        <span className="text-xs font-bold text-black">{presence ? presence.online : "—"}</span>
        <span className="text-xs font-medium text-black/55">online</span>
      </div>
    </div>
  );
}
