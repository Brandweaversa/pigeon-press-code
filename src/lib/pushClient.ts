"use client";

import { api } from "@/lib/api";

/** Browser/OS support states for system (Web Push) notifications. */
export type PushState = "unsupported" | "denied" | "on" | "off";

/** Current push status on this device. "unsupported" covers browsers without
 *  Web Push (e.g. iOS Safari unless the PWA was installed on iOS 16.4+). */
export async function getPushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub ? "on" : "off";
  } catch {
    return "off";
  }
}

function urlB64ToUint8Array(b64: string) {
  const padding = "=".repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Ask permission, subscribe this device and store the subscription on the
 *  server. Must be called from a user gesture (Android requires one). */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.ready);
  if (!reg) throw new Error("The app is still loading its service worker — try again in a moment.");
  const { publicKey } = await api<{ publicKey: string }>("/api/push");
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlB64ToUint8Array(publicKey),
  });
  const s = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api("/api/push", { method: "POST", body: JSON.stringify({ endpoint: s.endpoint, keys: s.keys }) });
}

/** Unsubscribe this device (browser + server) and stop system notifications. */
export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  const s = sub.toJSON() as { endpoint?: string };
  if (s.endpoint) {
    await api("/api/push", { method: "DELETE", body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => {});
  }
  await sub.unsubscribe();
}
