import { createHmac, timingSafeEqual, randomBytes } from "crypto";

/* Small signed tokens, so the server needs no session store:
 *   a session token, handed out with the client secret, required by every tool call
 *   and by the message form. */

function secret(): string {
  const s = process.env.AGENT_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("AGENT_SECRET must be set (32+ chars)");
  return "dev-only-secret-dev-only-secret-dev-only";
}

function mac(data: string, len = 22): string {
  return createHmac("sha256", secret()).update(data).digest("base64url").slice(0, len);
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type SessionClaims = { sid: string; exp: number };

export function newSessionToken(ttlSeconds: number): { token: string; sid: string } {
  const sid = randomBytes(9).toString("base64url");
  const body = Buffer.from(JSON.stringify({ sid, exp: Math.floor(Date.now() / 1000) + ttlSeconds })).toString(
    "base64url",
  );
  return { token: `${body}.${mac(`s:${body}`)}`, sid };
}

export function readSessionToken(token: unknown): SessionClaims | null {
  if (typeof token !== "string" || token.length > 300) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !same(sig, mac(`s:${body}`))) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as SessionClaims;
    if (typeof claims.sid !== "string" || typeof claims.exp !== "number") return null;
    if (claims.exp < Date.now() / 1000) return null;
    return claims;
  } catch {
    return null;
  }
}
