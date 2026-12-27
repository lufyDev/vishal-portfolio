import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";
import { guard, ipKey, clientIp } from "@/lib/agent/http";
import { allow, today } from "@/lib/agent/limits";
import { newSessionToken } from "@/lib/agent/sign";
import { sessionConfig, MAX_CALL_SECONDS, REALTIME_MODEL } from "@/lib/agent/config";

/* Mints a short-lived OpenAI client secret for one voice session.
 * This is the choke point for cost: bot check, then per-IP and global
 * daily caps, and only then does any money get spent. */

const PER_IP_HOUR = Number(process.env.AGENT_SESSIONS_PER_IP_HOUR || 4);
// ~$0.06 per voice call (measured 2026-12-27). The monthly budget on the OpenAI
// project is the real cap (~80 calls at $5); this daily cap only stops one spike
// day from using up the month and leaving the agent dead for weeks.
const PER_DAY = Number(process.env.AGENT_SESSIONS_PER_DAY || 8);

async function turnstileOk(token: unknown, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // Optional: off when no secret is set. Without it, the per-IP and daily caps
  // below plus the OpenAI project's hard budget are what bound the spend.
  if (!secret) return true;
  if (typeof token !== "string" || !token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  });
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!guard(req, res)) return;
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "agent_off" });

  if (!(await turnstileOk(req.body?.turnstileToken, clientIp(req)))) {
    return res.status(403).json({ error: "bot_check_failed" });
  }
  const ip = ipKey(req);
  if (!(await allow(`sess:ip:${ip}`, PER_IP_HOUR, 3600))) return res.status(429).json({ error: "too_many_calls" });
  if (!(await allow(`sess:day:${today()}`, PER_DAY, 86400 * 2))) return res.status(429).json({ error: "resting" });

  const { token, sid } = newSessionToken(MAX_CALL_SECONDS + 300);

  const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
      // lets OpenAI tie abuse to one visitor without me sending who they are
      "OpenAI-Safety-Identifier": createHash("sha256").update(`safety:${ip}`).digest("hex"),
    },
    // the secret only has to survive the WebRTC handshake
    body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: 60 }, session: sessionConfig() }),
  });

  if (!r.ok) {
    console.error("[agent] client_secrets failed", r.status, (await r.text()).slice(0, 500));
    return res.status(502).json({ error: "upstream" });
  }
  const data = (await r.json()) as { value?: string; client_secret?: { value?: string } };
  const clientSecret = data.value || data.client_secret?.value;
  if (!clientSecret) return res.status(502).json({ error: "upstream" });

  console.log(`[agent] session ${sid} started`);
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ clientSecret, sessionToken: token, maxSeconds: MAX_CALL_SECONDS, model: REALTIME_MODEL });
}
