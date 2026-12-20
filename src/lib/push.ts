import webpush from "web-push";
import { db } from "@/lib/db";
import type { NextRequest } from "next/server";

/** VAPID identity for the server's push messages. Subject can be overridden
 *  with PIGEON_PUSH_SUBJECT; keys are generated once and persisted in the
 *  Setting table so they survive restarts and stay stable per deployment. */
const SUBJECT = process.env.PIGEON_PUSH_SUBJECT || "mailto:admin@pigeonpress.app";
let cachedKeys: { publicKey: string; privateKey: string } | null = null;

export async function getVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (cachedKeys) return cachedKeys;
  const [pub, priv] = await Promise.all([
    db.setting.findUnique({ where: { key: "vapid_public_key" } }),
    db.setting.findUnique({ where: { key: "vapid_private_key" } }),
  ]);
  let publicKey = pub?.value;
  let privateKey = priv?.value;
  if (!publicKey || !privateKey) {
    const keys = webpush.generateVAPIDKeys();
    await db.setting.upsert({ where: { key: "vapid_public_key" }, update: { value: keys.publicKey }, create: { key: "vapid_public_key", value: keys.publicKey } });
    await db.setting.upsert({ where: { key: "vapid_private_key" }, update: { value: keys.privateKey }, create: { key: "vapid_private_key", value: keys.privateKey } });
    publicKey = keys.publicKey;
    privateKey = keys.privateKey;
  }
  cachedKeys = { publicKey, privateKey };
  return cachedKeys;
}

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  /** Absolute image URL fetched by the device and shown as the big preview
   *  in the expanded system tray (Android/Chrome, Firefox). */
  image?: string;
  /** Stored image id persisted on the in-app Notification rows so the alerts
   *  screen can show the same visual. Stripped from the device payload. */
  imageId?: string;
  /** Destination persisted on the in-app Notification rows and, unless an
   *  explicit url is given, also sent as the device payload's url so tapping
   *  the tray notification opens it. Stripped from the device payload itself. */
  linkUrl?: string;
};

/** Public origin of this deployment, used for links and images inside push
 *  payloads (those are fetched by the device, not the app). NEXTAUTH_URL is
 *  the canonical origin; behind a proxy the forwarded host is used, and the
 *  request URL itself is the last resort. */
export function siteOrigin(req?: NextRequest): string {
  const env = process.env.NEXTAUTH_URL || process.env.PIGEON_SITE_URL;
  if (env) return env.replace(/\/+$/, "");
  if (req) {
    const proto = req.headers.get("x-forwarded-proto");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (host) return `${proto || "https"}://${host}`;
    try {
      const origin = new URL(req.url).origin;
      if (origin && origin !== "null") return origin;
    } catch {
      // unparseable request URL — leave empty, payload just omits the image
    }
  }
  return "";
}

/** Absolute public URL for a stored image. The OS fetches notification
 *  images itself — /api/images is public and immutably cached, so that
 *  works without a session. */
export function imageUrl(origin: string, imageId: string): string | undefined {
  return origin && imageId ? `${origin}/api/images/${imageId}` : undefined;
}

/** Send a Web Push message to every device of the given users. Android shows
 *  these in the system tray even when the app is closed. Best-effort: failures
 *  are swallowed, and expired endpoints (404/410) are cleaned up. */
export async function sendPush(userIds: string[], payload: PushPayload) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  try {
    const keys = await getVapidKeys();
    const subs = await db.pushSubscription.findMany({ where: { userId: { in: ids } } });
    if (!subs.length) return;
    const dead: string[] = [];
    await Promise.allSettled(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(payload),
            { TTL: 60 * 60 * 24 * 7, vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey } }
          );
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) dead.push(s.endpoint); // subscription gone — drop it
        }
      })
    );
    if (dead.length) await db.pushSubscription.deleteMany({ where: { endpoint: { in: dead } } });
  } catch {
    // push is best-effort; never fail the action that triggered it
  }
}

/** Create the in-app notifications AND fire the matching system push.
 *  Replaces a bare db.notification.createMany at every call site so both
 *  channels always stay in sync. When a marketing image is attached (imageId),
 *  every in-app row carries it and the tray payload carries its public URL.
 *  A linkUrl is stored on every in-app row (the alerts screen links the
 *  attachment there) and doubles as the tray payload's url when the caller
 *  did not set one — so tapping the notification opens the destination. */
export async function notifyUsers(
  users: string[] | { userId: string }[],
  n: PushPayload
) {
  const ids: string[] = [];
  for (const u of users) ids.push(typeof u === "string" ? u : u.userId);
  const recipients = [...new Set(ids)].filter(Boolean);
  if (!recipients.length) return;
  const { imageId, linkUrl, ...payload } = n; // imageId / linkUrl are app-side only
  try {
    await db.notification.createMany({
      data: recipients.map((userId) => ({ userId, title: n.title, body: n.body, imageId: imageId ?? null, linkUrl: linkUrl ?? null })),
    });
  } catch (err) {
    // The in-app rows are best-effort — the push still goes out below. But a
    // failure here must never be invisible: schema drift (e.g. the imageId
    // column missing because `prisma db push` wasn't run against this DB)
    // otherwise looks like a successful send with an empty alerts list.
    console.error("notifyUsers: could not store in-app notifications:", err);
  }
  await sendPush(recipients, { ...payload, url: payload.url ?? linkUrl });
}

/** notifyUsers for a single recipient. */
export async function notifyUser(userId: string, n: PushPayload) {
  await notifyUsers([userId], n);
}
