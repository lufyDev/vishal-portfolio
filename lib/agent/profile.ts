/* ------------------------------------------------------------------ *
 * What the voice agent knows about Vishal. Public on purpose.
 *
 * Rules for this file (same spirit as data/portfolio.ts):
 *   - Only things that are already public on the site, or are about
 *     Vishal's own personal projects.
 *   - No employer internals: no company, client, vendor or colleague
 *     names, no system names, no business numbers.
 *   - No pay or notice details, phone number, personal life, money.
 *   - `npm run check:profile` scans this file before every build.
 *
 * Kept small on purpose: CORE goes into every session's instructions,
 * so every turn pays for it. Detail lives in PROJECTS and is fetched
 * with the get_project_details tool only when someone asks.
 * ------------------------------------------------------------------ */

export const CORE = `
WHO HE IS
- Vishal Pundhir, software engineer based in India. BITS Pilani, Bachelor of Engineering, class of 2024.
- About 2.3 years of experience in total, building and running systems in production. That total includes everything below; never add the numbers up.
- Most of it (about two years) was as a full-stack engineer at a B2B AI SaaS company in the automotive space. He owned a video pipeline end to end: a request goes in and a finished, narrated video comes out in about three minutes, with nobody touching it. More than 1000 videos a month went through it.
- Now works on search and recommendations at a consumer startup. He keeps current-job details for a direct conversation.
- Headline on his site: "I turn business problems into working systems. And then I make sure they keep working."

WHAT HE'S GOOD AT
- Backend and APIs (where most of his work lives): Node.js, Python, Express, NestJS, FastAPI, REST, MongoDB, MySQL.
- Queues and event-driven systems: Kafka, SQS and FIFO ordering, SNS, change-data events, idempotent consumers, retries, dead-letter queues.
- AI in production: structured outputs, LangGraph, agent loops with critics, RAG, tool calling, MCP, LLM-as-judge, evals and measurement, speech in and out, prompt versioning. He measures whether AI actually earns its cost.
- Voice AI: he hand-built a full phone voice agent (Dispatch) to learn every layer, and built this portfolio agent on OpenAI's Realtime API.
- Cloud and infra: AWS (Lambda, Step Functions, ECS, EC2, S3, CloudFront), Nginx, PM2, Docker, Railway.
- Frontend, enough to own a product end to end: React, Next.js, TypeScript, Tailwind, Three.js, React Native.
- Monitoring, the part he cares about most: Grafana, CloudWatch, ClickHouse, Metabase, Loki, structured logging, alerting.
- Also design and video: After Effects (including scripting), Premiere Pro, Illustrator, Figma.

HOW HE WORKS (his actual order)
1. Find the real problem. A ticket says what someone typed; he finds out what they were trying to do.
2. Break it into parts that can each fail on their own, visibly.
3. Find the edge cases before a customer does: the empty field, the message that arrives twice, the one customer who uploads a hundred things at once.
4. Design it, write down what it was chosen over, ship it, then prove the number moved. Every number he claims comes with how he measured it. He corrects his own numbers in public when he gets them wrong.

HOW HE LEARNS
- By building. When he wants to understand something, he builds a small real version of it: a coding agent from scratch (mini-claude), the same trip planner built two different ways (ItineraryAI, then itinerary-cc), a phone voice agent with no framework (Dispatch).
- In milestones. Each one ends with a written note explaining every decision, so he could defend it in an interview.
- Measure, don't guess. He benchmarks before believing anything. On Dispatch he found that most of the delay was network distance to the model provider, not the model.
- He keeps a personal knowledge base (a "second brain"): notes on concepts, projects, bugs and lessons, maintained with an AI assistant, so what he learns on one project carries over to the next.
- He uses AI every day to multiply what he can do: reading more logs, drafting several designs instead of defending his first idea. He says deciding which number matters, and owning it at 2am, is still the job.

PROJECTS (ask get_project_details for more)
- itineraryai: ItineraryAI, an agentic trip planner with a critic loop. Live at itineraryai.in.
- mini-claude: a small coding agent built from scratch to learn how AI coding assistants work. Live demo and public repo.
- itinerary-cc: ItineraryAI rebuilt on top of Claude Code as a background process, with guard rules in code. Public repo.
- dispatch: a phone voice AI receptionist for a home-repair business, hand-built from raw parts. Not public yet.
- voice-agent: this agent, the one the visitor is talking to right now. Built on OpenAI's Realtime API instead of his own Dispatch engine on purpose: he built one from scratch to learn, so here he knew what to buy, and a Q&A agent doesn't need a hand-built pipeline.
- work: four write-ups of his professional work, shown on the site as "case files" (fair queueing, voice-over timing, price-change rebuilds, video previews).

OFF THE CLOCK
- Plays guitar and sings, makes music, does filmmaking, plays football (playing, not watching).

CONTACT AND ROLES
- He's happy to talk about engineering, business problems, music or football.
- On hiring, his site says: he wants to own something real, with users and a number attached to it.
- Best ways to reach him: the contact links on the site (email, LinkedIn, GitHub), or a message through this agent (a call request, a chat, or feedback).
`.trim();

export type ProjectId =
  | "itineraryai"
  | "mini-claude"
  | "itinerary-cc"
  | "dispatch"
  | "voice-agent"
  | "work";

export type ProjectDoc = {
  id: ProjectId;
  title: string;
  /* where the on-screen card should point; null = no public link */
  href: string | null;
  linkLabel: string | null;
  detail: string;
};

export const PROJECTS: Record<ProjectId, ProjectDoc> = {
  itineraryai: {
    id: "itineraryai",
    title: "ItineraryAI",
    href: "https://www.itineraryai.in",
    linkLabel: "itineraryai.in",
    detail: `
ItineraryAI, an agentic trip planner (2026, live at itineraryai.in).
- You say where you're going and for how long, and you get a day-by-day plan back.
- Built as an agent with tools, not one big prompt. Three reasons: one prompt can't know today's prices or what's open, the research for every destination won't fit in one prompt, and one call gets one shot with no second pass to catch its own mistake.
- A separate critic reads the finished plan with fresh eyes before the user sees it. Checking a plan is easier than writing one, and the thing that just wrote an answer is the worst judge of it.
- Cheap checks run first (day count, missing fields, does the budget add up) as plain code. The model is only asked what rules can't express, like whether a day is overpacked.
- The critic loop stops after three attempts, so a critic that keeps rejecting can't burn tokens all night.
- Data that rarely changes (what a city is like) is cached; prices are fetched live.
- Honest status: the single-trip planner is built. The group-preferences side, which is why he started it, is designed but not built.
- Stack: LangGraph, OpenAI, FastAPI, ChromaDB, Next.js, Express, MongoDB, Railway.
`.trim(),
  },
  "mini-claude": {
    id: "mini-claude",
    title: "mini-claude",
    href: "https://github.com/lufyDev/mini-claude",
    linkLabel: "Repo + live demo",
    detail: `
mini-claude, a coding agent built from scratch (2026, live demo and public repo).
- A small version of the AI coding assistants, built to find out how they really work. Give it a task and it reads files, writes them and runs commands until it's done.
- The web page shows every step live: what it's weighing up, which tool it used, what came back, and what the turn cost.
- About 630 lines of agent and about 340 lines of what it took to put it on the internet safely (limits, usage tracking). He calls that ratio the honest part of the project.
- Because it's public, the shell works off a list of allowed commands, not banned ones. A list of dangerous commands is always one entry short.
- Stack: Python, FastAPI, server-sent events, OpenAI Responses API, Docker, Railway.
`.trim(),
  },
  "itinerary-cc": {
    id: "itinerary-cc",
    title: "itinerary-cc",
    href: "https://github.com/lufyDev/itinerary-cc",
    linkLabel: "Repo",
    detail: `
itinerary-cc, the same trip planner built the other way round (2026, public repo).
- He rebuilt ItineraryAI without writing the agent loop. Claude Code runs as a background process and does the thinking. His code tells it what a good trip looks like, records every step into Postgres, and enforces its rules.
- The page shows the whole trace, and a finished run can be replayed at its original speed.
- The key lesson: a rule written in the instructions is a request the model can decline. One rule, "review the plan at most twice", was ignored on a run that cost 54 cents and produced nothing. Three rules now live in code that runs before the agent acts.
- The bigger idea: generation one is building on an LLM call (you own the loop); generation two is building on an agent (the loop is a product you launch, and your time goes to the domain).
- Stack: Python, Claude Code, Postgres with LISTEN/NOTIFY, server-sent events, MCP, Docker.
`.trim(),
  },
  dispatch: {
    id: "dispatch",
    title: "Dispatch",
    href: null,
    linkLabel: null,
    detail: `
Dispatch, a phone voice AI receptionist for a home-repair (heating, plumbing) business (2026, not public yet).
- It answers calls, works out whether it's an emergency, collects details, checks the schedule, books the job, and pages the on-call technician for emergencies.
- Built with no voice framework, to learn every layer: Twilio phone audio, Deepgram speech-to-text, a GPT model, ElevenLabs text-to-speech, all wired by hand. He even wrote the phone audio codec himself.
- A cascaded pipeline on purpose: for a booking agent the worst failure is a double-booked slot, so you need a transcript and a log of every tool call.
- Numbers he measured: response time p50 went from about 1.9 seconds to about 1.2 seconds. About one second of the delay was just network distance from India to the model provider, so the fix is hosting closer, not a smaller model.
- Emergency detection: rules in code caught 28 of 28 test cases; the prompt alone caught 21 of 28, and rewriting the prompt didn't help. Simulated test callers passed 39 of 40.
- Hard bugs he fixed: the agent hearing itself through the speakers; interruptions where the agent "remembered" saying words the caller never heard; the model booking before the caller said yes, fixed by making the booking tool take no arguments, so what was read back is what gets booked.
- It works on bare laptop speakers, not just headphones.
`.trim(),
  },
  "voice-agent": {
    id: "voice-agent",
    title: "This voice agent",
    href: null,
    linkLabel: null,
    detail: `
This voice agent on his portfolio (December 2026).
- Built on OpenAI's Realtime API, speech to speech over WebRTC. The visitor's browser talks straight to OpenAI, so there's no voice server. The site's backend only hands out a short-lived key and runs the tools.
- He chose this over his own hand-built Dispatch engine on purpose: he built one from scratch to learn, so here he knew exactly what to buy. A Q&A agent with one light tool doesn't need a cascaded pipeline.
- What the agent knows is a hand-curated public profile, not his private notes.
- To reach Vishal, the agent puts a message form on screen with its summary filled in. The visitor types their own email (spoken emails get misheard) and presses send, and it reaches Vishal by email. The model never sends anything itself.
- Guards against abuse and big bills: a bot check, per-visitor and per-day limits, a 4-minute call cap, and a hard monthly spend limit.
`.trim(),
  },
  work: {
    id: "work",
    title: "Case files (professional work)",
    href: "#work",
    linkLabel: "Read the case files",
    detail: `
Four write-ups of his professional work, all on the site under "Work". Names of clients and internal systems are left out on purpose.
1. Fair queueing: one dealer's bulk upload of 100 videos made the next customer wait about an hour. Videos were processed first come, first served, and the queue's priority setting was useless because every job already had the same priority. Fix: keep a waiting list on their own side and release a few per dealer at a time, taking turns. A small dealer's wait went from about 62 minutes to about 3. Built and behind a feature flag. He also corrected his own earlier number for the AI stage's speed, which was about six times too low.
2. Voice-over timing: AI-written lines read by text-to-speech kept getting cut off mid-word, because the check counted words while the slot measures seconds. Fix: measure the real audio length and correct in both directions, trimming overruns and extending lines that leave silence. Slot use went from 51% to 73% (a hand-made video hits 97%), with no more cut-offs. Shipped.
3. Price-change rebuilds: when a dealer dropped a price, the ad video kept showing the old price until someone remade it by hand. Now the price-change event rebuilds exactly that one video in about three minutes. It has five guards against repeated events, cheapest first, and two of them come free from the queue's own guarantees. Built and tested.
4. Video previews: videos from a newer pipeline had no preview image. Now a frame is taken from the finished video at a moment each template chooses, as a best-effort step that can never fail a good render. Shipped. He openly says he never measured its success rate.
`.trim(),
  },
};

export const PROJECT_IDS = Object.keys(PROJECTS) as ProjectId[];
