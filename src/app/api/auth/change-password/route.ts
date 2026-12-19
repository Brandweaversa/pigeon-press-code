import { NextRequest } from "next/server";
import { compare, hashSync } from "bcryptjs";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";

/** POST /api/auth/change-password — a signed-in user changes their own
 *  password. Body: { current, next }. Verifies the current password first
 *  so a borrowed device cannot silently take over the account. */
export async function POST(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;

  const body = await req.json().catch(() => ({}));
  const current = String(body?.current || "");
  const next = String(body?.next || "");

  if (next.length < 6) return bad("New password must be at least 6 characters.");

  const row = await db.user.findUnique({ where: { id: user!.id } });
  if (!row) return bad("Account not found.", 404);

  const stored = (row.passwordHash || "").trim();
  let match = false;
  try {
    match = stored.startsWith("$2") ? await compare(current, stored) : false;
  } catch {
    match = false;
  }
  if (!match) return bad("Your current password is incorrect.");

  await db.user.update({ where: { id: user!.id }, data: { passwordHash: hashSync(next, 10) } });
  return ok({ changed: true });
}
