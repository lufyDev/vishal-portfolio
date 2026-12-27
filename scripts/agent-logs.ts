/* The weekly review: print saved transcripts from the last N days.
 *
 *   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... npm run agent:logs -- 7
 *
 * Read for one thing: what did people ask that it couldn't answer?
 * Those questions are what's missing from lib/agent/profile.ts. */

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!URL_ || !TOKEN) {
  console.error("Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN");
  process.exit(1);
}
const days = Number(process.argv[2]) || 7;

async function cmd(...args: (string | number)[]) {
  const r = await fetch(URL_!, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  return ((await r.json()) as { result: unknown }).result;
}

async function main() {
  const keys: string[] = [];
  let cursor = "0";
  do {
    const [next, batch] = (await cmd("SCAN", cursor, "MATCH", "agent:log:*", "COUNT", 200)) as [string, string[]];
    cursor = next;
    keys.push(...batch);
  } while (cursor !== "0");

  const since = Date.now() - days * 86_400_000;
  const logs = [];
  for (const k of keys) {
    const raw = (await cmd("GET", k)) as string | null;
    if (!raw) continue;
    const log = JSON.parse(raw) as { at: number; seconds: number; lines: { who: string; text: string }[] };
    if (log.at >= since) logs.push({ key: k, ...log });
  }
  logs.sort((a, b) => a.at - b.at);

  for (const l of logs) {
    console.log(`\n=== ${new Date(l.at).toISOString()} · ${l.seconds}s · ${l.key}`);
    for (const line of l.lines) console.log(`${line.who === "agent" ? "  agent" : "visitor"}: ${line.text}`);
  }
  console.log(`\n${logs.length} calls in the last ${days} days`);
}

main();
