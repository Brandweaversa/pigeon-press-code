import { db } from "@/lib/db";
import { auth, ok } from "@/lib/api-helpers";

/** GET /api/admin/ads/clicks — live per-banner click counters, polled by the
 *  admin's toast feed. Static path wins over the /api/admin/ads/[id] route. */
export async function GET() {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const rows = await db.adBanner.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      clickCount: true,
      lastClickAt: true,
      publisher: { select: { companyName: true } },
    },
  });
  return ok(
    rows.map((b) => ({
      id: b.id,
      title: b.title,
      publisher: b.publisher?.companyName ?? null,
      clicks: b.clickCount,
      lastClickAt: b.lastClickAt,
    }))
  );
}
