import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad, isHttpUrl } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/ads/:id — edit, show/hide or reorder a banner.
 *  Body: any of { title, linkUrl, imageId, active, sortOrder, publisherId } */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const banner = await db.adBanner.findUnique({ where: { id } });
  if (!banner) return bad("Banner not found.", 404);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid JSON body.");
  }

  const data: {
    title?: string;
    linkUrl?: string | null;
    imageId?: string;
    active?: boolean;
    sortOrder?: number;
    publisherId?: string | null;
  } = {};

  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (title.length < 1 || title.length > 120) return bad("Title is required (max 120 characters).");
    data.title = title;
  }
  if (body.linkUrl !== undefined) {
    const linkUrl = String(body.linkUrl ?? "").trim();
    if (linkUrl && !isHttpUrl(linkUrl)) return bad("Link must be a full URL starting with http:// or https://.");
    data.linkUrl = linkUrl || null;
  }
  if (body.imageId !== undefined) {
    const imageId = String(body.imageId).trim();
    const img = await db.image.findUnique({ where: { id: imageId } });
    if (!img) return bad("Banner image not found — upload it again.");
    data.imageId = imageId;
  }
  if (body.active !== undefined) data.active = body.active === true;
  if (body.sortOrder !== undefined) {
    const n = Number(body.sortOrder);
    if (!Number.isInteger(n) || n < 0) return bad("sortOrder must be a whole number of 0 or more.");
    data.sortOrder = n;
  }
  if (body.publisherId !== undefined) {
    if (body.publisherId === null || body.publisherId === "") {
      data.publisherId = null; // clear the assignment
    } else {
      const pid = String(body.publisherId).trim();
      const pub = await db.publisher.findUnique({ where: { id: pid }, select: { id: true } });
      if (!pub) return bad("Publisher not found — pick one from the list.");
      data.publisherId = pid;
    }
  }
  if (!Object.keys(data).length) return bad("Nothing to update.");

  const updated = await db.adBanner.update({ where: { id }, data });
  return ok(updated);
}

/** DELETE /api/admin/ads/:id — remove a banner (its image row goes with it). */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const banner = await db.adBanner.findUnique({ where: { id } });
  if (!banner) return bad("Banner not found.", 404);
  await db.adBanner.delete({ where: { id } });
  return ok({ deleted: true });
}
