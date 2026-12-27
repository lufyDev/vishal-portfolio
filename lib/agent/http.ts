import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";

export function clientIp(req: NextApiRequest): string {
  // On Vercel and most proxies the first x-forwarded-for entry is the visitor.
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || req.socket.remoteAddress || "unknown";
}

/** Hashed so raw IPs never end up in keys or logs. */
export function ipKey(req: NextApiRequest): string {
  return createHash("sha256").update(`ip:${clientIp(req)}`).digest("hex").slice(0, 32);
}

/** POST-only, JSON, and from this site (a cheap guard against other pages spending my budget). */
export function guard(req: NextApiRequest, res: NextApiResponse): boolean {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "method_not_allowed" });
    return false;
  }
  const origin = req.headers.origin;
  if (origin) {
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {}
    const allowed = [req.headers.host, ...(process.env.AGENT_ALLOWED_HOSTS || "").split(",")]
      .map((h) => h?.trim())
      .filter(Boolean);
    if (!allowed.includes(host)) {
      res.status(403).json({ error: "bad_origin" });
      return false;
    }
  }
  if (process.env.AGENT_ENABLED === "false") {
    res.status(503).json({ error: "agent_off" });
    return false;
  }
  return true;
}

export const clip = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
