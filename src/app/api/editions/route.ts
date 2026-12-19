import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { auth, ok } from "@/lib/api-helpers";
import { getSettings } from "@/lib/settings";
import { csvIds, intInRange } from "@/lib/settingsClient";
import { editionPeriodLabel, sortByPeriodDesc } from "@/lib/period";

const editionInclude = {
  magazine: {
    select: {
      id: true,
      name: true,
      logoImageId: true,
      frequency: true,
      category: { select: { id: true, name: true } },
      publisher: { select: { id: true, companyName: true } },
    },
  },
} satisfies Prisma.EditionInclude;

type EdRow = Prisma.EditionGetPayload<{ include: typeof editionInclude }>;

function toCard(e: EdRow) {
  return {
    id: e.id,
    title: e.title,
    issueNumber: e.issueNumber,
    thumbnailImageId: e.thumbnailImageId,
    publishedAt: e.publishedAt,
    // "Q3 2026" style placement label, when the publisher set a period.
    periodLabel: editionPeriodLabel(e.magazine.frequency, e.periodYear, e.periodIndex),
    magazine: e.magazine,
  };
}

/** Visibility every edition on the public newsstand must satisfy: the magazine
 *  belongs to an approved publisher and is not hidden by the admin, plus the
 *  admin's category / publisher filters and the "older than" age limit.
 *  (Filters default to "everything", so an unconfigured platform is unchanged.) */
function publicEditionWhere(opts: {
  categoryIds: string[];
  publisherIds: string[];
  hiddenMagazineIds: string[];
  publishedAfter?: Date | null;
}) {
  return {
    magazine: {
      publisher: { status: "APPROVED" },
      ...(opts.publisherIds.length ? { publisherId: { in: opts.publisherIds } } : {}),
      ...(opts.hiddenMagazineIds.length ? { id: { notIn: opts.hiddenMagazineIds } } : {}),
      ...(opts.categoryIds.length ? { categoryId: { in: opts.categoryIds } } : {}),
    },
    ...(opts.publishedAfter ? { publishedAt: { gte: opts.publishedAfter } } : {}),
  };
}

/** GET /api/editions — the Discover feed.
 *
 *  ?scope=all   admin only: every edition for the curation console (no feed
 *               limits, includes pending publishers so admins can see them).
 *  ?q=          search by edition, magazine or publisher name (search keeps
 *               the admin's visibility filters but ignores curation limits).
 *  ?categoryId= reader-facing category chip.
 *
 *  The feed itself is shaped by the admin's Discover settings: category /
 *  publisher filters, an optional "hide editions older than N days" limit,
 *  pinned editions on top, and either newest-first or a curated manual order.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;

  // ---- admin listing for the curation console -------------------------
  if (sp.get("scope") === "all") {
    const { res } = await auth(["ADMIN"]);
    if (res) return res;
    const list = await db.edition.findMany({
      include: {
        magazine: {
          select: {
            id: true,
            name: true,
            logoImageId: true,
            category: { select: { id: true, name: true } },
            publisher: { select: { id: true, companyName: true, status: true } },
          },
        },
      },
      orderBy: { publishedAt: "desc" },
      take: 300,
    });
    return ok(
      list.map((e) => ({
        id: e.id,
        title: e.title,
        issueNumber: e.issueNumber,
        thumbnailImageId: e.thumbnailImageId,
        publishedAt: e.publishedAt,
        periodYear: e.periodYear,
        periodIndex: e.periodIndex,
        magazine: { id: e.magazine.id, name: e.magazine.name },
        publisher: { id: e.magazine.publisher.id, companyName: e.magazine.publisher.companyName, status: e.magazine.publisher.status },
      }))
    );
  }

  // ---- public feed ------------------------------------------------------
  const q = sp.get("q")?.trim() || "";
  const categoryId = sp.get("categoryId")?.trim() || "";

  const s = await getSettings();
  const categoryIds = csvIds(s.discover_category_ids);
  const publisherIds = csvIds(s.discover_publisher_ids);
  const hiddenMagazineIds = csvIds(s.magazines_hidden_ids);
  const maxAgeDays = intInRange(s.discover_max_age_days, 0, 0, 365);
  const publishedAfter = maxAgeDays > 0 ? new Date(Date.now() - maxAgeDays * 86_400_000) : null;
  const pinned = csvIds(s.discover_pinned_ids);
  const rankIds = csvIds(s.discover_rank_ids);
  const limit = intInRange(s.discover_limit, 60, 1, 100);
  const orderMode = s.discover_order === "manual" ? "manual" : "newest";

  // reader-facing category chip narrows on top of the admin's own filter
  const chipCategory = categoryId ? [categoryId] : categoryIds;

  const where = {
    ...publicEditionWhere({ categoryIds: chipCategory, publisherIds, hiddenMagazineIds, publishedAfter }),
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { magazine: { name: { contains: q } } },
            { magazine: { publisher: { companyName: { contains: q } } } },
          ],
        }
      : {}),
  };

  // Search mode: filters apply, curation order/limits do not.
  if (q) {
    const list = await db.edition.findMany({
      where,
      include: editionInclude,
      orderBy: { publishedAt: "desc" },
      take: 60,
    });
    return ok(sortByPeriodDesc(list, (e) => e).map(toCard));
  }

  // 1) pinned editions first, in pin order. Explicit curation wins over the
  //    filters and the age limit, but never over magazine visibility.
  const pinnedRows: EdRow[] = pinned.length
    ? await db.edition.findMany({
        where: { id: { in: pinned }, ...publicEditionWhere({ categoryIds: [], publisherIds: [], hiddenMagazineIds }) },
        include: editionInclude,
      })
    : [];
  const pinnedSorted = pinned
    .flatMap((id) => {
      const e = pinnedRows.find((x) => x.id === id);
      return e ? [e] : [];
    })
    .slice(0, limit);

  const shownIds = pinnedSorted.map((e) => e.id);
  let rest: EdRow[] = [];

  if (orderMode === "manual") {
    // 2a) curated order: ranked editions in rank order (visibility only —
    //     the admin explicitly placed them), then unranked editions newest-first.
    const rankedRows: EdRow[] = rankIds.length
      ? await db.edition.findMany({
          where: {
            id: { in: rankIds, notIn: shownIds },
            ...publicEditionWhere({ categoryIds: [], publisherIds: [], hiddenMagazineIds }),
          },
          include: editionInclude,
        })
      : [];
    const rankedSorted = rankIds.flatMap((id) => {
      const e = rankedRows.find((x) => x.id === id);
      return e ? [e] : [];
    });

    const rankedIds = rankedSorted.map((e) => e.id);
    const slots = Math.max(0, limit - pinnedSorted.length - rankedSorted.length);
    const filler: EdRow[] = slots
      ? await db.edition.findMany({
          where: {
            ...where,
            id: { notIn: [...shownIds, ...rankedIds] },
          },
          include: editionInclude,
          orderBy: { publishedAt: "desc" },
          take: feedPool(slots),
        })
      : [];
    rest = [...rankedSorted, ...sortByPeriodDesc(filler, (e) => e).slice(0, slots)];
  } else {
    // 2b) newest-first (frequency placement aware), honouring every filter
    //     and the age limit. A slightly larger candidate pool is fetched so
    //     the chronological re-sort can still fill `slots` correctly even
    //     when older periodised editions outrank newer legacy ones.
    const slots = Math.max(0, limit - pinnedSorted.length);
    const pool: EdRow[] = slots
      ? await db.edition.findMany({
          where: { ...where, id: { notIn: shownIds } },
          include: editionInclude,
          orderBy: { publishedAt: "desc" },
          take: feedPool(slots),
        })
      : [];
    rest = sortByPeriodDesc(pool, (e) => e).slice(0, slots);
  }

  return ok([...pinnedSorted, ...rest].map(toCard));
}

/** How many candidate rows to fetch before the period re-sort trims the feed
 *  to its final size. Bounded so huge archives stay cheap. */
function feedPool(slots: number): number {
  return Math.min(300, Math.max(slots * 3, slots + 20));
}
