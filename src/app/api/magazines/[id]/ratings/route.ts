import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";

export type RatingSummary = {
  average: number; // 1 decimal, e.g. 4.7 — 0 when unrated
  count: number;
  distribution: number[]; // counts for [5, 4, 3, 2, 1] stars
  mine: number | null; // the signed-in reader's own rating, if any
};

/** Aggregate a magazine's ratings into the overall summary shown on the
 *  magazine and edition pages. */
async function summarize(magazineId: string, userId?: string | null): Promise<RatingSummary> {
  const rows = await db.magazineRating.groupBy({
    by: ["rating"],
    where: { magazineId },
    _count: { rating: true },
  });
  const buckets: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let total = 0;
  for (const r of rows) {
    const n = r._count.rating;
    buckets[r.rating] = n;
    count += n;
    total += n * r.rating;
  }
  const average = count ? Math.round((total / count) * 10) / 10 : 0;

  let mine: number | null = null;
  if (userId) {
    const own = await db.magazineRating.findUnique({
      where: { userId_magazineId: { userId, magazineId } },
      select: { rating: true },
    });
    mine = own?.rating ?? null;
  }

  return {
    average,
    count,
    distribution: [buckets[5], buckets[4], buckets[3], buckets[2], buckets[1]],
    mine,
  };
}

/** Shared visibility rule, identical to the magazine / edition detail pages:
 *  APPROVED publishers are public; owners and admins always get access. */
async function loadVisibleMagazine(id: string) {
  const mag = await db.magazine.findUnique({
    where: { id },
    include: { publisher: { select: { status: true, userId: true } } },
  });
  return mag;
}

/** GET /api/magazines/:id/ratings — overall rating summary for the magazine.
 *  Includes the current reader's own rating when signed in. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mag = await loadVisibleMagazine(id);
  if (!mag) return bad("Magazine not found.", 404);
  const { user } = await auth();
  const isOwner = !!user && (user.role === "ADMIN" || user.id === mag.publisher.userId);
  if (mag.publisher.status !== "APPROVED" && !isOwner) return bad("Magazine not found.", 404);
  return ok(await summarize(id, user?.id ?? null));
}

/** POST /api/magazines/:id/ratings — rate the magazine. Body: { rating: 1..5 }.
 *  Readers can rate once and update their rating at any time. The magazine's
 *  owner (publisher) cannot rate their own title. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, res } = await auth();
  if (res) return res;

  const body = await req.json();
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return bad("Please choose a rating from 1 to 5 stars.");

  const mag = await loadVisibleMagazine(id);
  if (!mag || (mag.publisher.status !== "APPROVED" && user!.role !== "ADMIN" && user!.id !== mag.publisher.userId))
    return bad("Magazine not found.", 404);
  if (user!.id === mag.publisher.userId)
    return bad("You cannot rate your own magazine.");

  await db.magazineRating.upsert({
    where: { userId_magazineId: { userId: user!.id, magazineId: id } },
    create: { userId: user!.id, magazineId: id, rating },
    update: { rating },
  });

  return ok(await summarize(id, user!.id));
}
