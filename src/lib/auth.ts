import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

// A missing or rotated NEXTAUTH_SECRET is the one failure that locks out
// every user at once: existing session cookies stop decrypting and sign-in
// tokens issued by one part of the app stop being accepted by another
// (JWEDecryptionFailed). Never let that happen silently.
if (!process.env.NEXTAUTH_SECRET) {
  console.error(
    "[auth] NEXTAUTH_SECRET is not set — sessions will fail to decrypt (JWEDecryptionFailed) and every user can be locked out. Set one stable value in the deployment environment."
  );
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  // Fail loudly when the secret is missing — never fall back to a hardcoded value.
  secret: process.env.NEXTAUTH_SECRET,
  pages: {},
  providers: [
    Credentials({
      name: "Email & password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.toLowerCase().trim();
        const password = credentials?.password;
        if (!email || !password) return null;
        const user = await db.user.findUnique({ where: { email } });
        if (!user) return null;
        // Trim guards against hashes padded by manual SQL edits / imports,
        // and the format check makes a damaged hash shout in the server log
        // instead of silently failing as "wrong password" forever.
        const stored = (user.passwordHash || "").trim();
        if (!stored.startsWith("$2")) {
          console.error(
            `[auth] "${email}" (user ${user.id}) has a non-bcrypt passwordHash — reset their password from Admin → Accounts.`
          );
          return null;
        }
        try {
          const match = await compare(password, stored);
          if (!match) return null;
        } catch (err) {
          // A single unreadable hash must not turn into a thrown error for
          // every sign-in attempt; log it and fail this attempt only.
          console.error(`[auth] password check failed for "${email}":`, err);
          return null;
        }
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as { id?: string; role?: string; name?: string };
        token.id = u.id || "";
        token.role = u.role || "READER";
        token.name = u.name || token.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as SessionUser).id = (token.id as string) || "";
        (session.user as SessionUser).role = (token.role as string) || "READER";
        session.user.name = (token.name as string) || session.user.name;
      }
      return session;
    },
  },
};
