import { db } from "@/lib/db";
import { auth, ok } from "@/lib/api-helpers";

/** GET /api/admin/presence — how many app sessions are online right now
 *  (heartbeat seen within the last 90 seconds). */
export async function GET() {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const online = await db.presence.count({
    where: { lastSeenAt: { gte: new Date(Date.now() - 90_000) } },
  });
  return ok({ online });
}
