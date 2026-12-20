import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad, isHttpUrl } from "@/lib/api-helpers";
import { notifyUsers, siteOrigin, imageUrl } from "@/lib/push";

const ROLES = ["READER", "PUBLISHER", "ADMIN"];

/** GET /api/admin/notifications — recently sent notifications (newest first). */
export async function GET() {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const rows = await db.notification.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { name: true, email: true, role: true } } },
  });
  return ok(
    rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      imageId: n.imageId,
      linkUrl: n.linkUrl,
      read: n.read,
      createdAt: n.createdAt,
      user: n.user,
    }))
  );
}

/** POST /api/admin/notifications — send a notification to users.
 *  Body: { title, body, mode: "all" | "role" | "users", role?, userIds?, imageId?, linkUrl? }
 *  An optional marketing image (uploaded via /api/images kind=notification) is
 *  stored on every in-app notification and, as its public URL, displayed by
 *  Android/Chrome as the big picture in the expanded notification tray.
 *  An optional linkUrl is stored on the in-app rows (the alerts screen makes
 *  the attachment clickable) and carried in the push payload so tapping the
 *  system-tray notification opens that address. */
export async function POST(req: NextRequest) {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid JSON body.");
  }

  const title = String(payload.title ?? "").trim();
  const body = String(payload.body ?? "").trim();
  if (title.length < 1 || title.length > 120) return bad("Title is required (max 120 characters).");
  if (body.length < 1 || body.length > 2000) return bad("Message is required (max 2000 characters).");

  // Optional attached image: must reference an uploaded image. Its absolute
  // URL goes to the devices (the OS fetches it when rendering the tray) and
  // the id is persisted on the in-app rows.
  const rawImageId = String(payload.imageId ?? "").trim();
  let imageId: string | undefined;
  let image: string | undefined;
  if (rawImageId) {
    const img = await db.image.findUnique({ where: { id: rawImageId }, select: { id: true } });
    if (!img) return bad("Attached image not found — upload it again.");
    imageId = img.id;
    image = imageUrl(siteOrigin(req), img.id);
  }

  // Optional tap destination: validated, stored on the in-app rows and sent
  // in the push payload (notifyUsers maps it to the device url).
  const linkUrl = String(payload.linkUrl ?? "").trim();
  if (linkUrl && !isHttpUrl(linkUrl)) return bad("Link must be a full URL starting with http:// or https://.");

  const mode = String(payload.mode ?? "");
  const where =
    mode === "all"
      ? {}
      : mode === "role"
        ? ROLES.includes(String(payload.role))
          ? { role: String(payload.role) }
          : null
        : null;
  if (!where) {
    if (mode !== "users") return bad("Mode must be all, role or users.");
    const ids = Array.isArray(payload.userIds) ? payload.userIds.map(String).filter(Boolean) : [];
    if (!ids.length) return bad("Select at least one user.");
    const found = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (!found.length) return bad("None of the selected users exist.");
    await notifyUsers(found.map((u) => u.id), { title, body, imageId, image, linkUrl: linkUrl || undefined });
    return ok({ sent: found.length });
  }

  // all / role: resolve recipients first so the admin gets an accurate "sent" figure.
  const recipients = await db.user.findMany({ where, select: { id: true } });
  if (!recipients.length) return bad("No users match this target.");
  await notifyUsers(recipients.map((u) => u.id), { title, body, imageId, image, linkUrl: linkUrl || undefined });
  return ok({ sent: recipients.length });
}
