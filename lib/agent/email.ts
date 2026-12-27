/* Sends a visitor's message to Vishal through Resend's HTTP API.
 * Plain text only, so nothing a visitor types can render as HTML. */

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MEETING_TO_EMAIL);
}

export async function sendMessageEmail(opts: {
  subject: string;
  text: string;
  replyTo: string;
}): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.MEETING_FROM_EMAIL || "Portfolio agent <onboarding@resend.dev>",
      to: [process.env.MEETING_TO_EMAIL],
      reply_to: opts.replyTo,
      subject: opts.subject,
      text: opts.text,
    }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
