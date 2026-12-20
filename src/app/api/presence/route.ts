import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { ok, bad } from "@/lib/api-helpers";

/** POST /api/presence — anonymous session heartbeat from every open app.
 *  Body: { sessionId }. Keeps lastSeenAt fresh so the admin's "users online"
 *  pill can count sessions seen in the last 90 seconds. */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid JSON body.");
  }
  const sessionId = String(body.sessionId ?? "").trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) return bad("Invalid session id.");

  const now = new Date();
  await db.presence.upsert({
    where: { sessionId },
    update: { lastSeenAt: now },
    create: { sessionId, lastSeenAt: now },
  });

  // Opportunistic sweep (~1 in 20 heartbeats) of rows idle for over an hour
  // keeps the table small without a cron job.
  if (Math.random() < 0.05) {
    await db.presence.deleteMany({ where: { lastSeenAt: { lt: new Date(now.getTime() - 3_600_000) } } });
  }
  return ok({ ok: true });
}
