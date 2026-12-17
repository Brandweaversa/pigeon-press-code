import { db } from "@/lib/db";
import { ok } from "@/lib/api-helpers";

/** GET /api/ads — active ad banners for the public carousel, in display order. */
export async function GET() {
  const rows = await db.adBanner.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { image: { select: { id: true } } },
  });
  return ok(
    rows.map((b) => ({
      id: b.id,
      title: b.title,
      imageId: b.imageId,
      linkUrl: b.linkUrl || null,
    }))
  );
}
