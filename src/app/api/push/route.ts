import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";
import { getVapidKeys } from "@/lib/push";

/** GET /api/push — the VAPID public key the browser needs to subscribe.
 *  Also makes sure the server's keys exist (generated once, stored in Settings). */
export async function GET() {
  const { res } = await auth();
  if (res) return res;
  const { publicKey } = await getVapidKeys();
  return ok({ publicKey });
}

/** POST /api/push — store this device's push subscription for the signed-in
 *  user. One row per browser endpoint; a re-subscribe (new keys) updates it. */
export async function POST(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;

  const body = await req.json();
  const endpoint = String(body.endpoint || "");
  const p256dh = String(body.keys?.p256dh || "");
  const authKey = String(body.keys?.auth || "");
  if (!/^https:\/\/.+/.test(endpoint)) return bad("The subscription endpoint must be an https URL.");
  if (!p256dh || !authKey) return bad("The subscription is missing its encryption keys.");

  // The endpoint belongs to one browser — if another account registered it
  // (e.g. someone signed out and a different user signed in), take it over.
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: { not: user!.id } } });
  await db.pushSubscription.upsert({
    where: { endpoint },
    update: { userId: user!.id, p256dh, auth: authKey },
    create: { userId: user!.id, endpoint, p256dh, auth: authKey },
  });
  return ok({ subscribed: true });
}

/** DELETE /api/push — stop system notifications on this device. Body: { endpoint }. */
export async function DELETE(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;
  const body = await req.json();
  const endpoint = String(body.endpoint || "");
  if (!endpoint) return bad("Missing subscription endpoint.");
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: user!.id } });
  return ok({ unsubscribed: true });
}
