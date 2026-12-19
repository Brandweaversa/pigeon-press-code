import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";

/** Resolve the publisher profile for an admin action. `id` may be either the
 *  publisher profile id (Approvals / Curation lists) or the account (user) id
 *  (Accounts list) — both appear in the admin console. */
async function loadPublisher(id: string) {
  return (
    (await db.publisher.findUnique({ where: { id } })) ??
    (await db.publisher.findFirst({ where: { userId: id } }))
  );
}

/** GET /api/admin/publishers/:id — a publisher's profile, magazines and
 *  editions, so an admin can inspect and fix logos / thumbnails in one place.
 *  Includes content from PENDING / REJECTED publishers, unlike the public routes. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { res } = await auth(["ADMIN"]);
  if (res) return res;

  const pub = await loadPublisher(id);
  if (!pub) return bad("No publisher profile found for that account.", 404);

  const [acct, magazines] = await Promise.all([
    db.user.findUnique({ where: { id: pub.userId }, select: { id: true, name: true, email: true, role: true } }),
    db.magazine.findMany({
      where: { publisherId: pub.id },
      orderBy: { updatedAt: "desc" },
      include: { category: { select: { id: true, name: true } }, editions: { orderBy: { sortOrder: "asc" } } },
    }),
  ]);

  return ok({
    user: acct,
    publisher: {
      id: pub.id,
      userId: pub.userId,
      companyName: pub.companyName,
      contactEmail: pub.contactEmail,
      about: pub.about,
      logoImageId: pub.logoImageId,
      status: pub.status,
      rejectionReason: pub.rejectionReason,
    },
    magazines: magazines.map((m) => ({
      id: m.id,
      name: m.name,
      logoImageId: m.logoImageId,
      frequency: m.frequency,
      featured: m.featured,
      category: m.category,
      editions: m.editions.map((e) => ({
        id: e.id,
        title: e.title,
        issueNumber: e.issueNumber,
        thumbnailImageId: e.thumbnailImageId,
        flipbookUrl: e.flipbookUrl,
        publishedAt: e.publishedAt,
      })),
    })),
  });
}

/** PATCH /api/admin/publishers/:id — an admin corrects the company profile
 *  itself (name, contact email, about, logo). Same validation as the
 *  publisher's own PATCH /api/publishers/me; no review notifications — the
 *  admin is the one making the change. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { res } = await auth(["ADMIN"]);
  if (res) return res;

  const pub = await loadPublisher(id);
  if (!pub) return bad("No publisher profile found for that account.", 404);

  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.companyName !== undefined) {
    const c = String(body.companyName).trim();
    if (c.length < 2) return bad("Please enter the company or publication name.");
    data.companyName = c;
  }
  if (body.contactEmail !== undefined) data.contactEmail = String(body.contactEmail).toLowerCase().trim();
  if (body.about !== undefined) data.about = String(body.about).trim() || null;
  if (body.logoImageId !== undefined) data.logoImageId = body.logoImageId ? String(body.logoImageId) : null;

  const updated = await db.publisher.update({ where: { id: pub.id }, data });
  return ok({ id: updated.id, status: updated.status });
}
