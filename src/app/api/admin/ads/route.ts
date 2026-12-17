import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad, isHttpUrl } from "@/lib/api-helpers";

/** GET /api/admin/ads — every banner, including hidden ones, in display order. */
export async function GET() {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const rows = await db.adBanner.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  return ok(rows);
}

/** POST /api/admin/ads — publish a new banner. Body: { title, imageId, linkUrl?, active? } */
export async function POST(req: NextRequest) {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid JSON body.");
  }

  const title = String(body.title ?? "").trim();
  const imageId = String(body.imageId ?? "").trim();
  const linkUrl = String(body.linkUrl ?? "").trim();
  const active = body.active === false ? false : true;
  if (title.length < 1 || title.length > 120) return bad("Title is required (max 120 characters).");
  if (!imageId) return bad("Upload a banner image first.");
  const img = await db.image.findUnique({ where: { id: imageId } });
  if (!img) return bad("Banner image not found — upload it again.");
  if (linkUrl && !isHttpUrl(linkUrl)) return bad("Link must be a full URL starting with http:// or https://.");

  const last = await db.adBanner.aggregate({ _max: { sortOrder: true } });
  const banner = await db.adBanner.create({
    data: {
      title,
      imageId,
      linkUrl: linkUrl || null,
      active,
      sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
  });
  return ok(
    {
      id: banner.id,
      title: banner.title,
      imageId: banner.imageId,
      linkUrl: banner.linkUrl,
      active: banner.active,
      sortOrder: banner.sortOrder,
      createdAt: banner.createdAt,
    },
    201
  );
}
