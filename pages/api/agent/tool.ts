import type { NextApiRequest, NextApiResponse } from "next";
import { guard } from "@/lib/agent/http";
import { allow } from "@/lib/agent/limits";
import { readSessionToken } from "@/lib/agent/sign";
import { PROJECTS, type ProjectId } from "@/lib/agent/profile";
import { emailConfigured } from "@/lib/agent/email";

/* Runs the model's tool calls. The browser only relays them; everything
 * is re-checked here, because the browser can be edited by anyone. */

type Out = { output: Record<string, unknown>; ui?: Record<string, unknown> };

const KINDS = ["call_request", "chat", "feedback", "other"] as const;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!guard(req, res)) return;
  const claims = readSessionToken(req.body?.sessionToken);
  if (!claims) return res.status(401).json({ error: "bad_session" });
  if (!(await allow(`tool:${claims.sid}`, 40, 900))) return res.status(429).json({ error: "too_many_tools" });

  const name = req.body?.name;
  let args: Record<string, unknown> = {};
  try {
    args = typeof req.body?.arguments === "string" ? JSON.parse(req.body.arguments || "{}") : {};
  } catch {
    return res.status(200).json({ output: { error: "Arguments were not valid JSON. Try again." } });
  }

  let out: Out;
  switch (name) {
    case "get_project_details": {
      const p = PROJECTS[args.project as ProjectId];
      out = p
        ? { output: { project: p.title, notes: p.detail }, ui: { card: { id: p.id, title: p.title, href: p.href, linkLabel: p.linkLabel } } }
        : { output: { error: "Unknown project. Use one of the ids listed in the profile." } };
      break;
    }
    case "leave_message": {
      if (!emailConfigured()) {
        out = { output: { ok: false, say: "Messages aren't set up right now. Suggest the email link on the site." } };
        break;
      }
      const kind = KINDS.includes(args.kind as (typeof KINDS)[number]) ? (args.kind as string) : "other";
      const summary = typeof args.summary === "string" ? args.summary.slice(0, 600) : "";
      out = {
        output: {
          ok: true,
          status: "form_shown",
          say: "The form is on screen with your summary. Ask them to add their name and email, check the message, and press send.",
        },
        ui: { form: { kind, summary } },
      };
      break;
    }
    case "end_call":
      out = { output: { ok: true }, ui: { end: true } };
      break;
    default:
      out = { output: { error: `No tool called ${String(name)}.` } };
  }
  return res.status(200).json(out);
}
