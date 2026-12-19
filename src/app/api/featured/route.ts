import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { ok } from "@/lib/api-helpers";
import { getSettings } from "@/lib/settings";
import { csvIds } from "@/lib/settingsClient";
import { editionPeriodLabel } from "@/lib/period";

const include = {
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

/** GET /api/featured — the admin-curated Featured strip shown above the
 *  Latest editions grid on Discover. Editions are returned in the exact
 *  order the admin arranged them (discover_featured_ids); hidden magazines
 *  and unapproved publishers never appear, but the admin's category /
 *  publisher feed filters don't apply — featuring is an explicit act. */
export async function GET(_req: NextRequest) {
  const s = await getSettings();
  const ids = csvIds(s.discover_featured_ids).slice(0, 12); // carousel caps at 12
  if (!ids.length) return ok([]);

  const rows = await db.edition.findMany({
    where: { id: { in: ids }, magazine: { publisher: { status: "APPROVED" } } },
    include,
  });

  const ordered = ids.flatMap((id) => {
    const e = rows.find((x) => x.id === id);
    if (!e) return [];
    return [
      {
        id: e.id,
        title: e.title,
        issueNumber: e.issueNumber,
        thumbnailImageId: e.thumbnailImageId,
        publishedAt: e.publishedAt,
        periodLabel: editionPeriodLabel(e.magazine.frequency, e.periodYear, e.periodIndex),
        magazine: e.magazine,
      },
    ];
  });
  return ok(ordered);
}
