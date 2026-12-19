import { NextRequest } from "next/server";
import { randomBytes } from "crypto";
import { hashSync } from "bcryptjs";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";

/** A typeable temporary password: 12 unambiguous characters (no 0/O/1/l/I)
 *  followed by a short suffix that guarantees digit + letter mix. */
function generateTempPassword(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(12);
  const core = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${core}5xK`;
}

/** POST /api/admin/users/:id/password — set a new password for any account.
 *  Body: { password } (6+ chars) or { generate: true } to have the server
 *  mint a strong temporary password that is returned once in the response.
 *  The person is notified in-app; their next sign-in uses the new password. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, res } = await auth(["ADMIN"]);
  if (res) return res;

  const body = await req.json().catch(() => ({}));
  const password = body?.generate ? generateTempPassword() : String(body?.password || "");
  if (password.length < 6) return bad("Password must be at least 6 characters.");

  const target = await db.user.findUnique({ where: { id } });
  if (!target) return bad("Account not found.", 404);

  await db.user.update({ where: { id }, data: { passwordHash: hashSync(password, 10) } });

  // In-app notification: the platform has no email delivery, so the admin
  // shares the new password through their own channel.
  await db.notification
    .create({
      data: {
        userId: id,
        title: "Your password was reset",
        body:
          id === user!.id
            ? "You set a new password for your account. Use it on your next sign-in."
            : "An administrator set a new password for your account. Sign in with the password they shared with you.",
      },
    })
    .catch(() => {
      // A failed notification must never fail the reset itself.
    });

  return ok({ reset: true, ...(body?.generate ? { generated: password } : {}) });
}
