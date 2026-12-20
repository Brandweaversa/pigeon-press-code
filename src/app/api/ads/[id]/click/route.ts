import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ok, bad } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/ads/:id/click — a reader tapped a banner. Fire-and-forget from
 *  the carousel (navigator.sendBeacon / keepalive fetch), so it must not
 *  require auth or do anything slow. Increments the banner's click counter
 *  that powers the admin's live click toasts and per-client reporting. */
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const banner = await db.adBanner.findUnique({ where: { id }, select: { id: true } });
  if (!banner) return bad("Banner not found.", 404);
  await db.adBanner.update({
    where: { id },
    data: { clickCount: { increment: 1 }, lastClickAt: new Date() },
  });
  return ok({ ok: true });
}
