/* Counters for rate limits and a tiny key-value store for transcripts.
 * Upstash Redis over REST when configured (needed on serverless, where
 * memory isn't shared between instances); an in-memory map otherwise,
 * which is only good enough for local dev. */

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

const mem = new Map<string, { n: number; until: number; v?: string }>();

async function redis(commands: (string | number)[][]): Promise<{ result?: unknown; error?: string }[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return res.json();
}

/** Adds one to `key` and returns the new count. The window starts at the first hit. */
export async function hit(key: string, windowSeconds: number): Promise<number> {
  const k = `agent:${key}`;
  if (URL_ && TOKEN) {
    const [incr] = await redis([
      ["INCR", k],
      ["EXPIRE", k, windowSeconds, "NX"],
    ]);
    return Number(incr.result);
  }
  const now = Date.now();
  const cur = mem.get(k);
  if (!cur || cur.until < now) {
    mem.set(k, { n: 1, until: now + windowSeconds * 1000 });
    return 1;
  }
  cur.n += 1;
  return cur.n;
}

/** True if this hit is still within `max` for the window. */
export async function allow(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    return (await hit(key, windowSeconds)) <= max;
  } catch (e) {
    // fail closed: if the counter is down, nobody gets to spend money
    console.error("[agent] limit store failed", e);
    return false;
  }
}

export async function store(key: string, value: string, ttlSeconds: number): Promise<void> {
  const k = `agent:${key}`;
  if (URL_ && TOKEN) {
    await redis([["SET", k, value, "EX", ttlSeconds]]);
    return;
  }
  mem.set(k, { n: 0, until: Date.now() + ttlSeconds * 1000, v: value });
  console.log(`[agent] stored ${k} (${value.length} bytes, in memory only)`);
}

export const today = () => new Date().toISOString().slice(0, 10);
