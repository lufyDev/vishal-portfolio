import type { NextApiRequest, NextApiResponse } from "next";
import { guard, clip } from "@/lib/agent/http";
import { allow, store } from "@/lib/agent/limits";
import { readSessionToken } from "@/lib/agent/sign";

/* End-of-call transcript, kept 30 days for the weekly "what couldn't it
 * answer?" review. Visitors are told before the mic turns on. */

export const config = { api: { bodyParser: { sizeLimit: "64kb" } } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!guard(req, res)) return;
  // sendBeacon posts text/plain, so the body may arrive as a string
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "bad_input" });
    }
  }
  const claims = readSessionToken(body?.sessionToken);
  if (!claims) return res.status(401).json({ error: "bad_session" });
  if (!(await allow(`log:${claims.sid}`, 3, 86400))) return res.status(429).json({ error: "too_many" });

  const lines = Array.isArray(body?.transcript)
    ? (body.transcript as { who?: string; text?: string }[]).slice(-80).map((l) => ({
        who: l.who === "agent" ? "agent" : "visitor",
        text: clip(l.text, 800),
      }))
    : [];
  const seconds = Number(body?.seconds) || 0;
  await store(`log:${claims.sid}`, JSON.stringify({ at: Date.now(), seconds, lines }), 30 * 86400);
  return res.status(200).json({ ok: true });
}
