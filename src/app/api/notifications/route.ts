import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";

/** GET /api/notifications — the user's notifications + unread count. */
export async function GET() {
  const { user, res } = await auth();
  if (res) return res;
  const list = await db.notification.findMany({
    where: { userId: user!.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const unread = await db.notification.count({ where: { userId: user!.id, read: false } });
  return ok({
    unread,
    items: list.map((n) => ({ id: n.id, title: n.title, body: n.body, imageId: n.imageId, linkUrl: n.linkUrl, read: n.read, createdAt: n.createdAt })),
  });
}

/** POST /api/notifications — mark read. Body: { ids?: string[], all?: boolean } */
export async function POST(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // empty or invalid body — treated as a no-op below
  }
  if (body.all === true) {
    await db.notification.updateMany({ where: { userId: user!.id, read: false }, data: { read: true } });
  } else if (Array.isArray(body.ids) && body.ids.length) {
    await db.notification.updateMany({
      where: { userId: user!.id, id: { in: body.ids.map(String) } },
      data: { read: true },
    });
  }
  const unread = await db.notification.count({ where: { userId: user!.id, read: false } });
  return ok({ unread });
}

/** DELETE /api/notifications — the signed-in user deletes their own alerts.
 *  Query:  ?all=true     → remove every notification for this user.
 *          ?ids=a,b,c    → remove just those (ids belonging to other users are
 *                          silently skipped — the where clause is always scoped
 *                          to the caller's userId).
 *  A JSON body { all?: boolean, ids?: string[] } is also accepted, mirroring
 *  the POST contract, so clients may use either transport. */
export async function DELETE(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;

  let all = false;
  const ids = new Set<string>();
  const params = new URL(req.url).searchParams;
  for (const raw of params.getAll("ids")) {
    for (const part of raw.split(",")) {
      const v = part.trim();
      if (v) ids.add(v);
    }
  }
  if (params.get("all") === "true") all = true;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (body.all === true) all = true;
    if (Array.isArray(body.ids)) {
      for (const v of body.ids) {
        const s = String(v).trim();
        if (s) ids.add(s);
      }
    }
  } catch {
    // no / invalid body — query params only
  }

  let deleted = 0;
  if (all) {
    deleted = (await db.notification.deleteMany({ where: { userId: user!.id } })).count;
  } else if (ids.size) {
    deleted = (await db.notification.deleteMany({
      where: { userId: user!.id, id: { in: [...ids] } },
    })).count;
  } else {
    return bad("Nothing to delete. Pass ?all=true or ?ids=...");
  }

  const unread = await db.notification.count({ where: { userId: user!.id, read: false } });
  return ok({ unread, deleted });
}
