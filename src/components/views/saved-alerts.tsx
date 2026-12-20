"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BookmarkX, BellOff, BellRing, ExternalLink, LogIn, Trash2 } from "lucide-react";
import { api, post, patch, del } from "@/lib/api";
import { withBusy } from "@/lib/busy";
import { useApp } from "@/lib/store";
import { useSession } from "next-auth/react";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/pushClient";
import { LogoSkeleton, SectionTitle, EmptyState, fmtDate, imgSrc, openExternal } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/* ---------------- Saved (favourites) ---------------- */

type Fav = {
  id: string;
  notify: boolean;
  magazine: {
    id: string;
    name: string;
    logoImageId: string;
    category?: { id: string; name: string } | null;
    publisher?: { companyName: string } | null;
    latestEdition?: { id: string; title: string; publishedAt?: string | null } | null;
  };
};

export function SavedView() {
  const { data: session } = useSession();
  const push = useApp((s) => s.push);
  const qc = useQueryClient();

  const { data: favs, isLoading } = useQuery({
    queryKey: ["favourites"],
    queryFn: () => api<Fav[]>("/api/favourites"),
    enabled: !!session?.user,
  });

  const toggleNotify = useMutation({
    mutationFn: (f: Fav) => withBusy("Updating…", () => patch<{ notify: boolean }>("/api/favourites", { magazineId: f.magazine.id, notify: !f.notify })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["favourites"] });
      toast.success("Notification preference updated.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const unfav = useMutation({
    mutationFn: (f: Fav) => withBusy("Removing…", () => post<{ favourited: boolean }>("/api/favourites", { magazineId: f.magazine.id })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["favourites"] });
      toast.success("Removed from saved.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!session?.user) {
    return (
      <EmptyState
        icon={<LogIn className="h-6 w-6" />}
        title="Sign in to save favourites"
        hint="Your saved magazines and alerts live here once you are signed in."
        action={<Button onClick={() => push({ name: "auth" })}>Sign in</Button>}
      />
    );
  }
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <LogoSkeleton key={i} />)}
      </div>
    );
  }
  if (!favs || favs.length === 0) {
    return (
      <EmptyState
        icon={<BookmarkX className="h-6 w-6" />}
        title="Nothing saved yet"
        hint="Tap the bookmark on any magazine to keep it here and get alerts for new editions."
        action={<Button variant="outline" onClick={() => push({ name: "discover" })}>Discover editions</Button>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <SectionTitle sub="Your saved magazines — flip the switch to get alerts for new editions">Saved</SectionTitle>
      <ul className="space-y-2">
        {favs.map((f) => (
          <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-white/85 p-3 ring-1 ring-black/5">
            <button onClick={() => push({ name: "magazine", params: { id: f.magazine.id } })} className="shrink-0" aria-label={`Open ${f.magazine.name}`}>
              <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-muted/60 ring-1 ring-black/10">
                <img src={imgSrc(f.magazine.logoImageId, "/icons/icon-192.png")} alt="" className="h-full w-full object-contain" />
              </div>
            </button>
            <div className="min-w-0 flex-1">
              <button onClick={() => push({ name: "magazine", params: { id: f.magazine.id } })} className="block max-w-full text-left">
                <p className="truncate font-semibold text-black">{f.magazine.name}</p>
                <p className="truncate text-xs text-black/50">
                  {f.magazine.category?.name || "Magazine"}
                  {f.magazine.latestEdition ? ` · latest: ${f.magazine.latestEdition.title}` : ""}
                </p>
              </button>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-black/55" title="Notify me about new editions">
                <BellOff className="h-3.5 w-3.5" />
                <Switch checked={f.notify} onCheckedChange={() => toggleNotify.mutate(f)} aria-label="Notify about new editions" />
              </label>
              <Button size="icon" variant="ghost" className="text-black/40 hover:text-red-600" onClick={() => unfav.mutate(f)} aria-label={`Remove ${f.magazine.name}`}>
                <BookmarkX className="h-4 w-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Alerts (notifications) ---------------- */

/** System notifications: Web Push delivers alerts to the Android tray even
 *  when the app is closed. Enabled per device from a user gesture. */
function PushNotificationsCard() {
  const [state, setState] = useState<PushState | null>(null);

  useEffect(() => {
    getPushState().then(setState);
  }, []);

  const enable = useMutation({
    mutationFn: () => withBusy("Enabling notifications…", enablePush),
    onSuccess: () => {
      setState("on");
      toast.success("System notifications are on — you will hear from us here.");
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const disable = useMutation({
    mutationFn: () => withBusy("Turning off…", disablePush),
    onSuccess: () => {
      setState("off");
      toast.success("System notifications turned off on this device.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (state === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/85 p-3.5 ring-1 ring-black/5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10">
        <BellRing className="h-5 w-5 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-black">System notifications</p>
        <p className="text-xs text-black/55">
          {state === "on" && "On for this device — new editions and alerts reach your notification tray even when the app is closed."}
          {state === "off" && "Get notified on this device even when the app is closed."}
          {state === "denied" && "Notifications are blocked for this site. Allow them in your browser or Android settings (App → Notifications) and reload."}
          {state === "unsupported" && "This browser can't show system notifications. On iPhone/iPad: install the app to your home screen first (iOS 16.4+); on Android, use Chrome or Firefox."}
        </p>
      </div>
      {(state === "off" || state === "on") && (
        <Button
          size="sm"
          variant={state === "on" ? "outline" : "default"}
          onClick={() => (state === "on" ? disable.mutate() : enable.mutate())}
          disabled={enable.isPending || disable.isPending}
        >
          {state === "on" ? "Turn off" : "Turn on"}
        </Button>
      )}
    </div>
  );
}

type Notif = { id: string; title: string; body: string; imageId?: string | null; linkUrl?: string | null; read: boolean; createdAt: string };

/** Swipe-left-to-delete wrapper for a notification row on touch devices.
 *  Dragging the card left reveals a red delete area; releasing past the
 *  threshold slides the card out and removes the alert, otherwise it springs
 *  back. The gesture is captured here (stopPropagation) so the app shell's
 *  tab swipe never reacts to swipes that begin on a notification row. Mouse
 *  users (and everyone else) still have the trash button inside the card. */
function SwipeDeleteRow({
  n, disabled, onDelete, children,
}: {
  n: Notif;
  disabled: boolean;
  onDelete: (n: Notif) => void;
  children: React.ReactNode;
}) {
  const REVEAL = 88;    // width of the red delete area, px
  const THRESHOLD = 64; // release distance that commits the delete, px
  const [offset, setOffset] = useState(0);
  const [animating, setAnimating] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const horizontal = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation(); // keep the shell's tab swipe out of this gesture
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
    horizontal.current = false;
    if (timer.current) clearTimeout(timer.current);
    setAnimating(false);
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    // Commit to the gesture only once it is clearly horizontal, so vertical
    // scrolling over the list stays untouched.
    if (!horizontal.current) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      horizontal.current = true;
    }
    setOffset(Math.max(-REVEAL - 24, Math.min(0, dx))); // resist past the reveal
  };

  const onTouchEnd = () => {
    if (!start.current) return;
    start.current = null;
    horizontal.current = false;
    setAnimating(true);
    if (offset <= -THRESHOLD) {
      setOffset(-window.innerWidth); // slide fully out, then remove
      timer.current = setTimeout(() => onDelete(n), 150);
    } else {
      setOffset(0); // spring back
    }
  };

  const dragging = offset < 0;
  return (
    <li className="relative overflow-hidden rounded-2xl" style={{ touchAction: "pan-y" }}>
      {/* red delete area revealed behind the card */}
      <div
        aria-hidden
        className={`absolute inset-0 grid place-items-center rounded-2xl bg-red-600 text-white ${animating ? "transition-opacity duration-150" : ""}`}
        style={{ opacity: dragging ? 1 : 0 }}
      >
        <div className="flex flex-col items-center gap-1">
          <Trash2 className="h-5 w-5" />
          <span className="text-xs font-semibold">Delete</span>
        </div>
      </div>
      {/* the card itself, sliding */}
      <div
        className={`relative rounded-2xl p-4 ring-1 ring-inset ${
          n.read ? "bg-white/70 ring-black/5" : "bg-primary/5 ring-primary/25"
        } ${animating ? "transition-transform duration-150 ease-out" : ""}`}
        style={{ transform: `translateX(${offset}px)`, backgroundColor: dragging ? "#ffffff" : undefined }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {children}
      </div>
    </li>
  );
}

export function AlertsView() {
  const { data: session } = useSession();
  const qc = useQueryClient();
  const [confirmClear, setConfirmClear] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ unread: number; items: Notif[] }>("/api/notifications"),
    enabled: !!session?.user,
    refetchInterval: 30_000,
  });

  const markAll = useMutation({
    mutationFn: () => withBusy("Updating…", () => post("/api/notifications", { all: true })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  /** Delete one alert. Immediate — like dismissing a notification on a phone. */
  const removeOne = useMutation({
    mutationFn: (n: Notif) =>
      withBusy("Deleting…", () => del<{ unread: number }>(`/api/notifications?ids=${encodeURIComponent(n.id)}`)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Alert deleted.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  /** Delete every alert at once, behind a confirmation dialog. */
  const clearAll = useMutation({
    mutationFn: () => withBusy("Clearing…", () => del<{ unread: number }>("/api/notifications?all=true")),
    onSuccess: () => {
      setConfirmClear(false);
      qc.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("All alerts cleared.");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!session?.user) {
    return (
      <EmptyState
        icon={<LogIn className="h-6 w-6" />}
        title="Sign in to see alerts"
        hint="We notify you in-app when a magazine you saved releases a new edition."
        action={<Button onClick={() => useApp.getState().push({ name: "auth" })}>Sign in</Button>}
      />
    );
  }
  if (isLoading) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />;

  const items = data?.items || [];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <SectionTitle sub="New editions and platform updates">{data?.unread ? `${data.unread} unread` : "Alerts"}</SectionTitle>
        {items.length > 0 && (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => markAll.mutate()} className="text-primary">
              Mark all read
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmClear(true)}
              className="text-black/45 hover:text-red-600"
              aria-label="Clear all alerts"
            >
              <Trash2 className="h-4 w-4" />
              Clear all
            </Button>
          </div>
        )}
      </div>
      <PushNotificationsCard />
      {items.length === 0 ? (
        <EmptyState icon={<BellOff className="h-6 w-6" />} title="No alerts yet" hint="Save magazines with notifications on and new editions will show up here." />
      ) : (
        <>
          <ul className="space-y-2">
            {items.map((n) => (
              <SwipeDeleteRow key={n.id} n={n} disabled={removeOne.isPending} onDelete={(row) => removeOne.mutate(row)}>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 truncate font-semibold text-black">{n.title}</p>
                  {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="unread" />}
                  <span className="ml-auto shrink-0 text-xs text-black/45">{fmtDate(n.createdAt)}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0 text-black/35 hover:text-red-600"
                    onClick={() => removeOne.mutate(n)}
                    disabled={removeOne.isPending}
                    aria-label={`Delete alert: ${n.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <p className="mt-1 text-sm text-black/65">{n.body}</p>
                {n.imageId &&
                  (n.linkUrl ? (
                    // The attachment doubles as the tap target: it opens the
                    // destination the admin set when sending the alert.
                    <a
                      href={n.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 block"
                      aria-label={`Open link attached to ${n.title}`}
                      onClick={(e) => openExternal(e, n.linkUrl!)}
                    >
                      <img
                        src={imgSrc(n.imageId)}
                        alt=""
                        loading="lazy"
                        // Marketing banner shown IN FULL: full width of the
                        // alert, natural aspect ratio, never cropped.
                        className="h-auto w-full rounded-xl ring-1 ring-black/10"
                      />
                    </a>
                  ) : (
                    <img
                      src={imgSrc(n.imageId)}
                      alt=""
                      loading="lazy"
                      // Marketing banner shown IN FULL: full width of the alert,
                      // natural aspect ratio, never cropped.
                      className="mt-2 h-auto w-full rounded-xl ring-1 ring-black/10"
                    />
                  ))}
                {n.linkUrl && (
                  <a
                    href={n.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    onClick={(e) => openExternal(e, n.linkUrl!)}
                  >
                    <ExternalLink className="h-3 w-3" /> Open link
                  </a>
                )}
              </SwipeDeleteRow>
            ))}
          </ul>
          <p className="text-xs text-black/40">Swipe left on an alert to delete it.</p>
        </>
      )}

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear all alerts?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-black/65">
            Every alert in your list is deleted immediately — including unread ones. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmClear(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => clearAll.mutate()} disabled={clearAll.isPending}>
              Yes, clear all
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
