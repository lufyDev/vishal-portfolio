import type { NextApiRequest, NextApiResponse } from "next";
import { guard, ipKey, clip } from "@/lib/agent/http";
import { allow, store, today } from "@/lib/agent/limits";
import { readSessionToken } from "@/lib/agent/sign";
import { emailConfigured, sendMessageEmail } from "@/lib/agent/email";

/* The visitor pressed "send" on the message form. The model isn't involved:
 * name, email and message are what the visitor typed (the agent only
 * pre-filled a draft), and nothing is sent without that click. */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const LABEL: Record<string, string> = {
  call_request: "Call request",
  chat: "Wants to chat",
  feedback: "Feedback",
  other: "Message",
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!guard(req, res)) return;
  const claims = readSessionToken(req.body?.sessionToken);
  if (!claims) return res.status(401).json({ error: "bad_session" });
  if (!emailConfigured()) return res.status(503).json({ error: "email_off" });

  const name = clip(req.body?.name, 80);
  const email = clip(req.body?.email, 254);
  // keep the visitor's line breaks; clip() would flatten them
  const message = typeof req.body?.message === "string" ? req.body.message.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 2000) : "";
  const kind = LABEL[req.body?.kind] ? (req.body.kind as string) : "other";
  if (!name || !EMAIL.test(email) || !message) return res.status(400).json({ error: "bad_input" });

  if (!(await allow(`msg:sess:${claims.sid}`, 1, 86400))) return res.status(429).json({ error: "already_sent" });
  if (!(await allow(`msg:ip:${ipKey(req)}:${today()}`, 3, 86400))) return res.status(429).json({ error: "too_many" });

  const transcript = Array.isArray(req.body?.transcript)
    ? (req.body.transcript as { who?: string; text?: string }[])
        .slice(-60)
        .map((l) => `${l.who === "agent" ? "Agent" : "Visitor"}: ${clip(l.text, 600)}`)
        .join("\n")
    : "";

  try {
    await sendMessageEmail({
      replyTo: email,
      subject: `${LABEL[kind]} from ${name} (portfolio agent)`,
      text: [
        `${LABEL[kind]} from ${name} <${email}>, sent through the voice agent on your portfolio.`,
        ``,
        message,
        ``,
        `Reply to this email to answer them.`,
        ``,
        `--- transcript (session ${claims.sid}) ---`,
        transcript || "(none)",
      ].join("\n"),
    });
    await store(`message:${claims.sid}`, JSON.stringify({ name, email, kind, message, at: Date.now() }), 30 * 86400);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("[agent] message failed", e);
    return res.status(502).json({ error: "send_failed" });
  }
}
