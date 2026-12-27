import { useEffect, useRef, useState } from "react";
import { FiMic, FiX, FiPhoneOff, FiArrowUpRight, FiArrowUp } from "react-icons/fi";
import { personalInfo } from "@/data/portfolio";
import { useVoiceAgent, type Status, type MessageForm } from "@/components/agent/useVoiceAgent";

/* "Talk to my agent": a voice panel pinned to the corner of the page.
 * Any <AgentButton /> opens it, through a window event, so the buttons
 * can sit anywhere without sharing state. */

const OPEN_EVENT = "open-voice-agent";
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/* Off in production until NEXT_PUBLIC_AGENT_ENABLED=true is set on the host
 * (it's read at build time). Shipping the code before the keys exist must not
 * put a button on the live site that only ever shows an error. */
export const AGENT_ON =
  process.env.NEXT_PUBLIC_AGENT_ENABLED === "true" || process.env.NODE_ENV !== "production";

export function AgentButton({ className = "", label = "Talk to my agent" }: { className?: string; label?: string }) {
  if (!AGENT_ON) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className={`stamp flex cursor-pointer items-center gap-2 border border-vermilion px-4 py-3 text-vermilion transition-colors hover:bg-vermilion hover:text-paper ${className}`}
    >
      <FiMic size={12} /> {label}
    </button>
  );
}

const STATUS_LABEL: Record<Status, string> = {
  idle: "Ready",
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  ended: "Call ended",
  error: "Couldn't connect",
};

type TurnstileApi = {
  render: (el: HTMLElement, o: { sitekey: string; callback: (t: string) => void; "expired-callback": () => void; theme?: string; size?: string }) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

/* Cloudflare's bot check, loaded only when the panel opens. The box is a
 * callback ref held in state, so render never reads a ref. */
function useTurnstile(enabled: boolean) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [widget, setWidget] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !SITE_KEY || !box) return;
    const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    let id: string | null = null;
    const mount = () => {
      const ts = api();
      if (!ts || id) return;
      id = ts.render(box, {
        sitekey: SITE_KEY,
        callback: setToken,
        "expired-callback": () => setToken(null),
        theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
        size: "flexible",
      });
      setWidget(id);
    };
    const existing = document.getElementById("cf-turnstile");
    if (api()) mount();
    else if (!existing) {
      const s = document.createElement("script");
      s.id = "cf-turnstile";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    } else existing.addEventListener("load", mount);

    return () => {
      existing?.removeEventListener("load", mount);
      if (id) api()?.remove(id);
      setWidget(null);
      setToken(null);
    };
  }, [enabled, box]);

  const reset = () => {
    setToken(null);
    if (widget) (window as unknown as { turnstile?: TurnstileApi }).turnstile?.reset(widget);
  };

  return { setBox, token, needed: Boolean(SITE_KEY), reset };
}

function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const FORM_TITLE: Record<MessageForm["kind"], string> = {
  call_request: "Ask for a call",
  chat: "Say hello",
  feedback: "Send feedback",
  other: "Message Vishal",
};

function MessageFormView({
  form,
  onSend,
  onCancel,
}: {
  form: MessageForm;
  onSend: (name: string, email: string, message: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(form.summary);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const field = "mt-2 w-full border border-rule bg-raised px-3 py-2 text-[14px] outline-none focus:border-ink";

  return (
    <form
      className="border border-vermilion bg-paper p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(await onSend(name.trim(), email.trim(), message.trim()));
        setBusy(false);
      }}
    >
      <p className="stamp text-vermilion">{FORM_TITLE[form.kind]}</p>
      <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" className={field} />
      <input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" autoComplete="email" className={field} />
      <textarea required maxLength={2000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className={`${field} resize-y leading-snug`} />
      {err && <p className="mt-2 text-[12.5px] text-vermilion">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button
          disabled={busy}
          className="stamp flex-1 cursor-pointer border border-ink bg-ink px-3 py-2.5 text-paper transition-colors hover:border-vermilion hover:bg-vermilion disabled:opacity-50"
        >
          {busy ? "Sending" : "Send"}
        </button>
        <button type="button" onClick={onCancel} className="stamp cursor-pointer border border-rule px-3 py-2.5 text-soft hover:text-ink">
          Cancel
        </button>
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-faint">The agent drafted this from your call. Edit it if you like. It goes to Vishal by email and he replies there.</p>
    </form>
  );
}

export default function VoiceAgent() {
  return AGENT_ON ? <VoiceAgentPanel /> : null;
}

function VoiceAgentPanel() {
  const [open, setOpen] = useState(false);
  const agent = useVoiceAgent();
  const { status } = agent;
  const live = status === "connecting" || status === "listening" || status === "thinking" || status === "speaking";
  const { setBox: turnstileBox, token: turnstileToken, needed: turnstileNeeded, reset: resetTurnstile } = useTurnstile(open && !live);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [agent.lines, agent.form]);

  if (!open) return null;

  const close = () => {
    if (live) agent.end();
    setOpen(false);
  };

  const canStart = !turnstileNeeded || Boolean(turnstileToken);

  return (
    <aside
      role="dialog"
      aria-label="Talk to Vishal's AI agent"
      // position is inline on purpose: the unlayered `.ticked { position: relative }`
      // in globals.css beats Tailwind's layered `fixed` utility
      style={{ position: "fixed" }}
      className="plate ticked rise inset-x-3 bottom-3 z-[60] flex max-h-[80vh] flex-col shadow-[0_18px_50px_var(--shadow)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[390px]"
    >
      {/* header */}
      <div className="flex items-center gap-3 border-b border-rule px-4 py-3">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{
            background: live ? "var(--vermilion)" : "var(--ink-faint)",
            animation: status === "speaking" || status === "listening" ? "caret 1.1s steps(1) infinite" : undefined,
          }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="display text-[17px] leading-tight">Vishal&apos;s agent</p>
          <p className="stamp mt-0.5 text-faint" aria-live="polite">
            AI · {STATUS_LABEL[status]}
            {live && status !== "connecting" ? ` · ${mmss(agent.secondsLeft)} left` : ""}
          </p>
        </div>
        <button onClick={close} aria-label="Close" className="cursor-pointer p-1.5 text-faint hover:text-ink">
          <FiX size={16} />
        </button>
      </div>

      {/* body */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {!live && (
          <div>
            {status === "ended" ? (
              <p className="text-[14.5px] leading-relaxed text-ink">
                Thanks for talking to it.{" "}
                {agent.sent ? "Your message went to Vishal; he'll reply by email." : ""}
              </p>
            ) : (
              <p className="text-[14.5px] leading-relaxed text-ink">
                Ask about Vishal&apos;s work, skills, projects, or how he learns. It can also pass him a message: a call request, a hello, or feedback.
              </p>
            )}
            <p className="marginalia mt-3 text-[14px]">
              It&apos;s an AI, so it can get things wrong. Chats are saved for 30 days so Vishal can improve it. Calls
              last up to 4 minutes.
            </p>
            {agent.error && <p className="mt-3 text-[13.5px] text-vermilion">{agent.error}</p>}
            <div ref={turnstileBox} className="mt-4 min-h-[1px]" />
            <button
              disabled={!canStart}
              onClick={() => {
                void agent.start(turnstileToken || undefined);
                resetTurnstile();
              }}
              className="stamp mt-4 flex w-full cursor-pointer items-center justify-center gap-2 border border-ink bg-ink px-4 py-3.5 text-paper transition-colors hover:border-vermilion hover:bg-vermilion disabled:cursor-default disabled:opacity-40"
            >
              <FiMic size={13} /> {status === "ended" ? "Talk again" : "Start talking"}
            </button>
            <a
              href={`mailto:${personalInfo.email}`}
              className="stamp mt-2 block py-2 text-center text-faint transition-colors hover:text-vermilion"
            >
              Rather type? Email Vishal
            </a>
          </div>
        )}

        {(live || status === "ended") && agent.lines.length > 0 && (
          <ol className={`space-y-3 ${!live ? "mt-5 border-t border-rule pt-4" : ""}`}>
            {agent.lines
              .filter((l) => l.text.trim() || !l.done)
              .map((l) => (
                <li key={l.id} className={l.who === "visitor" ? "pl-8 text-right" : "pr-6"}>
                  <p className="stamp mb-0.5 text-faint">{l.who === "visitor" ? "You" : "Agent"}</p>
                  <p className={`text-[14.5px] leading-snug ${l.who === "visitor" ? "text-soft" : "text-ink"}`}>
                    {l.text || <span className="caret" aria-label="transcribing" />}
                  </p>
                </li>
              ))}
          </ol>
        )}

        {live && status === "connecting" && (
          <p className="stamp text-faint">Allow the microphone, then say hi…</p>
        )}

        {live && agent.form && (
          <div className="mt-4">
            <MessageFormView key={agent.form.summary} form={agent.form} onSend={agent.submitMessage} onCancel={agent.cancelMessage} />
          </div>
        )}
      </div>

      {/* project cards the agent has talked about */}
      {agent.cards.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-t border-rule px-4 py-3">
          {agent.cards.map((c) =>
            c.href ? (
              <a
                key={c.id}
                href={c.href}
                target={c.href.startsWith("#") ? undefined : "_blank"}
                rel="noreferrer"
                className="project-plate flex shrink-0 items-center gap-2 border border-rule bg-paper px-3 py-2"
              >
                <span className="text-[13px] text-ink">{c.title}</span>
                {c.href.startsWith("#") ? <FiArrowUp size={12} className="text-faint" /> : <FiArrowUpRight size={12} className="text-faint" />}
              </a>
            ) : (
              <span key={c.id} className="flex shrink-0 items-center border border-rule bg-paper px-3 py-2 text-[13px] text-soft">
                {c.title}
              </span>
            ),
          )}
        </div>
      )}

      {live && (
        <div className="border-t border-rule px-4 py-3">
          <button
            onClick={agent.end}
            className="stamp flex w-full cursor-pointer items-center justify-center gap-2 border border-rule px-4 py-2.5 text-soft transition-colors hover:border-vermilion hover:text-vermilion"
          >
            <FiPhoneOff size={12} /> End call
          </button>
        </div>
      )}
    </aside>
  );
}
