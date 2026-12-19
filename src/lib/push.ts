import webpush from "web-push";
import { db } from "@/lib/db";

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

export type PushPayload = { title: string; body: string; url?: string };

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
 *  channels always stay in sync. */
export async function notifyUsers(
  users: string[] | { userId: string }[],
  n: { title: string; body: string; url?: string }
) {
  const ids: string[] = [];
  for (const u of users) ids.push(typeof u === "string" ? u : u.userId);
  const recipients = [...new Set(ids)].filter(Boolean);
  if (!recipients.length) return;
  try {
    await db.notification.createMany({ data: recipients.map((userId) => ({ userId, title: n.title, body: n.body })) });
  } catch {
    // even the in-app rows are best-effort
  }
  await sendPush(recipients, n);
}

/** notifyUsers for a single recipient. */
export async function notifyUser(userId: string, n: { title: string; body: string; url?: string }) {
  await notifyUsers([userId], n);
}
