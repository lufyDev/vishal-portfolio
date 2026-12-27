import { useCallback, useEffect, useRef, useState } from "react";

/* The browser half of the voice agent.
 *
 * Mic → WebRTC → OpenAI Realtime → audio back. Events come over the
 * "oai-events" data channel. Tool calls are relayed to /api/agent/tool,
 * which re-checks everything; the result goes back to the model. */

export type Line = { id: string; who: "visitor" | "agent"; text: string; done: boolean };
export type Card = { id: string; title: string; href: string | null; linkLabel: string | null };
export type MessageKind = "call_request" | "chat" | "feedback" | "other";
export type MessageForm = { kind: MessageKind; summary: string };
export type Status = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "ended" | "error";

type Ev = Record<string, unknown> & { type: string };

const ERRORS: Record<string, string> = {
  too_many_calls: "That's a few calls in a row. Try again in an hour, or just email Vishal.",
  resting: "The agent has hit its daily limit. Email Vishal instead, he reads everything.",
  agent_off: "The agent is switched off right now. Email Vishal instead.",
  bot_check_failed: "The bot check didn't pass. Refresh and try again.",
  mic: "No microphone access. Allow the mic in your browser to talk.",
};

const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
};

export function useVoiceAgent() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [form, setForm] = useState<MessageForm | null>(null);
  const [sent, setSent] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const pc = useRef<RTCPeerConnection | null>(null);
  const dc = useRef<RTCDataChannel | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const session = useRef<string | null>(null);
  const linesRef = useRef<Line[]>([]);
  const startedAt = useRef(0);
  const timers = useRef<number[]>([]);
  const ending = useRef(false);
  const maxSeconds = useRef(240);

  const updateLines = useCallback((fn: (l: Line[]) => Line[]) => {
    linesRef.current = fn(linesRef.current);
    setLines(linesRef.current);
  }, []);

  /* upsert by item id, so a late visitor transcript lands in its own slot */
  const upsert = useCallback(
    (id: string, who: Line["who"], text: string, mode: "append" | "replace", done: boolean) =>
      updateLines((ls) => {
        const i = ls.findIndex((l) => l.id === id);
        if (i === -1) return [...ls, { id, who, text, done }];
        const next = ls.slice();
        next[i] = { ...ls[i], text: mode === "append" ? ls[i].text + text : text, done };
        return next;
      }),
    [updateLines],
  );

  const send = useCallback((ev: object) => {
    if (dc.current?.readyState === "open") dc.current.send(JSON.stringify(ev));
  }, []);

  /* a note the model should act on, without the visitor having said it */
  const nudge = useCallback(
    (text: string) => {
      send({
        type: "conversation.item.create",
        item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
      });
      send({ type: "response.create" });
    },
    [send],
  );

  const transcript = () =>
    linesRef.current.filter((l) => l.text.trim()).map((l) => ({ who: l.who, text: l.text }));

  const teardown = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    dc.current?.close();
    pc.current?.close();
    mic.current?.getTracks().forEach((t) => t.stop());
    if (audio.current) audio.current.srcObject = null;
    dc.current = null;
    pc.current = null;
    mic.current = null;
  }, []);

  const end = useCallback(() => {
    if (ending.current) return;
    ending.current = true;
    const token = session.current;
    if (token && linesRef.current.length) {
      const body = JSON.stringify({
        sessionToken: token,
        transcript: transcript(),
        seconds: Math.round((Date.now() - startedAt.current) / 1000),
      });
      // beacon survives the tab closing; plain fetch as a fallback
      if (!navigator.sendBeacon?.("/api/agent/log", body)) {
        fetch("/api/agent/log", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
      }
    }
    teardown();
    setStatus((s) => (s === "error" ? s : "ended"));
  }, [teardown]);

  /* hang up only once the goodbye has actually been heard */
  const endAfterSpeech = useRef(false);

  const runTool = useCallback(
    async (name: string, callId: string, args: string) => {
      let result: { output: Record<string, unknown>; ui?: Record<string, unknown> };
      try {
        const r = await fetch("/api/agent/tool", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionToken: session.current, name, arguments: args, tz: tz() }),
        });
        result = r.ok ? await r.json() : { output: { error: "Tool unavailable. Suggest emailing Vishal." } };
      } catch {
        result = { output: { error: "Network problem. Suggest emailing Vishal." } };
      }

      const ui = result.ui || {};
      if (ui.card) setCards((cs) => [ui.card as Card, ...cs.filter((c) => c.id !== (ui.card as Card).id)].slice(0, 3));
      if (ui.form) setForm(ui.form as MessageForm);

      send({
        type: "conversation.item.create",
        item: { type: "function_call_output", call_id: callId, output: JSON.stringify(result.output) },
      });
      if (ui.end) {
        endAfterSpeech.current = true;
        // backstop in case the "audio stopped" event never comes
        timers.current.push(window.setTimeout(end, 6000));
        return;
      }
      send({ type: "response.create" });
    },
    [send, end],
  );

  const onEvent = useCallback(
    (ev: Ev) => {
      switch (ev.type) {
        case "input_audio_buffer.speech_started":
          setStatus("listening");
          break;
        case "input_audio_buffer.committed":
          // reserve the visitor's line now, so it sits above the reply in order
          if (ev.item_id) upsert(String(ev.item_id), "visitor", "", "replace", false);
          setStatus("thinking");
          break;
        case "conversation.item.input_audio_transcription.delta":
          upsert(String(ev.item_id), "visitor", String(ev.delta ?? ""), "append", false);
          break;
        case "conversation.item.input_audio_transcription.completed":
          upsert(String(ev.item_id), "visitor", String(ev.transcript ?? ""), "replace", true);
          break;
        case "response.output_audio_transcript.delta":
          upsert(String(ev.item_id), "agent", String(ev.delta ?? ""), "append", false);
          break;
        case "response.output_audio_transcript.done":
          if (typeof ev.transcript === "string") upsert(String(ev.item_id), "agent", ev.transcript, "replace", true);
          break;
        case "output_audio_buffer.started":
          setStatus("speaking");
          break;
        case "output_audio_buffer.stopped":
        case "output_audio_buffer.cleared":
          setStatus("listening");
          if (endAfterSpeech.current) timers.current.push(window.setTimeout(end, 400));
          break;
        case "response.function_call_arguments.done":
          void runTool(String(ev.name), String(ev.call_id), String(ev.arguments ?? "{}"));
          break;
        case "error": {
          const e = ev.error as { message?: string } | undefined;
          console.warn("[agent] realtime error", e?.message);
          break;
        }
      }
    },
    [upsert, runTool, end],
  );

  const start = useCallback(
    async (turnstileToken?: string) => {
      setError(null);
      setLines([]);
      linesRef.current = [];
      setCards([]);
      setForm(null);
      setSent(false);
      ending.current = false;
      endAfterSpeech.current = false;
      setStatus("connecting");

      try {
        // mic first: no point spending a session if the visitor says no
        try {
          mic.current = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          throw new Error("mic");
        }

        const r = await fetch("/api/agent/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ turnstileToken }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "upstream");
        session.current = data.sessionToken;

        const conn = new RTCPeerConnection();
        pc.current = conn;
        if (!audio.current) {
          audio.current = new Audio();
          audio.current.autoplay = true;
        }
        conn.ontrack = (e) => {
          if (audio.current) audio.current.srcObject = e.streams[0];
        };
        mic.current.getTracks().forEach((t) => conn.addTrack(t, mic.current!));
        conn.onconnectionstatechange = () => {
          if (conn.connectionState === "failed" || conn.connectionState === "disconnected") {
            if (!ending.current) {
              setError("The connection dropped. Try again, or email Vishal.");
              setStatus("error");
              end();
            }
          }
        };

        const channel = conn.createDataChannel("oai-events");
        dc.current = channel;
        channel.onmessage = (m) => {
          try {
            onEvent(JSON.parse(m.data));
          } catch {}
        };
        channel.onopen = () => {
          startedAt.current = Date.now();
          setStatus("listening");
          send({ type: "response.create" }); // the agent says hello first

          const max = Number(data.maxSeconds) || 240;
          maxSeconds.current = max;
          setSecondsLeft(max);
          timers.current.push(
            window.setTimeout(
              () => nudge("(Time note from the website, not the visitor: about 20 seconds left. Wrap up in one sentence, mention the email link or a call, and say goodbye.)"),
              (max - 20) * 1000,
            ),
            window.setTimeout(end, max * 1000),
          );
        };

        const offer = await conn.createOffer();
        await conn.setLocalDescription(offer);
        const sdp = await fetch("https://api.openai.com/v1/realtime/calls", {
          method: "POST",
          body: offer.sdp,
          headers: { Authorization: `Bearer ${data.clientSecret}`, "Content-Type": "application/sdp" },
        });
        if (!sdp.ok) throw new Error("upstream");
        await conn.setRemoteDescription({ type: "answer", sdp: await sdp.text() });
      } catch (e) {
        const code = e instanceof Error ? e.message : "upstream";
        setError(ERRORS[code] || "Couldn't connect to the agent. Try again, or email Vishal.");
        setStatus("error");
        teardown();
      }
    },
    [onEvent, send, nudge, end, teardown],
  );

  const submitMessage = useCallback(
    async (name: string, email: string, message: string): Promise<string | null> => {
      if (!form) return "Nothing to send.";
      const r = await fetch("/api/agent/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: session.current,
          kind: form.kind,
          name,
          email,
          message,
          transcript: transcript(),
        }),
      }).catch(() => null);
      const data = r ? await r.json().catch(() => ({})) : {};
      if (!r || !r.ok) {
        return data.error === "bad_input"
          ? "Check the name, email and message."
          : data.error === "already_sent"
            ? "A message was already sent from this call."
            : "Couldn't send it. Email Vishal directly instead.";
      }
      setForm(null);
      setSent(true);
      nudge("(Website note: the visitor's message was sent to Vishal. Tell them he'll reply by email, and ask if there's anything else.)");
      return null;
    },
    [form, nudge],
  );

  const cancelMessage = useCallback(() => {
    setForm(null);
    nudge("(Website note: the visitor closed the message form without sending it.)");
  }, [nudge]);

  /* countdown for the panel, from the real start time so it can't drift */
  const live = status === "listening" || status === "thinking" || status === "speaking";
  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(() => {
      const used = Math.floor((Date.now() - startedAt.current) / 1000);
      setSecondsLeft(Math.max(0, maxSeconds.current - used));
    }, 1000);
    return () => window.clearInterval(t);
  }, [live]);

  // leaving the page mid-call still hangs up and logs (only if a call exists:
  // strict mode runs this cleanup once on mount too)
  useEffect(() => () => {
    if (pc.current) end();
  }, [end]);

  return { status, error, lines, cards, form, sent, secondsLeft, start, end, submitMessage, cancelMessage };
}
