#!/usr/bin/env node
/* Fails the build if the agent's profile leaks something it shouldn't.
 *
 * Generic patterns live here. Names that must never appear (employers,
 * clients, internal systems) live in scripts/profile-denylist.local.txt,
 * one per line, which is git-ignored: listing them in a public repo would
 * be the leak. */
import { readFileSync, existsSync } from "node:fs";

// the profile is what the agent knows; config.ts names forbidden topics on purpose,
// so it is only scanned for secrets
const profile = readFileSync("lib/agent/profile.ts", "utf8");
const config = readFileSync("lib/agent/config.ts", "utf8");

const patterns = [
  [/\b(salary|ctc|lpa|lakhs?|crore|compensation package|notice period)\b/i, "money / notice talk"],
  [/(?:₹|\bINR\b|\bRs\.?\s?\d)/, "rupee amounts"],
  [/\+?\d[\d\s-]{9,}\d/, "phone-number-like digits"],
  [/\b(sk-[A-Za-z0-9_-]{10,}|ek_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{12,}|re_[A-Za-z0-9]{10,})/, "API key"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/i, "email address (the agent should point to the site's link instead)"],
];

const local = "scripts/profile-denylist.local.txt";
if (existsSync(local)) {
  for (const raw of readFileSync(local, "utf8").split("\n")) {
    const w = raw.trim();
    if (w && !w.startsWith("#")) patterns.push([new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "denylisted name"]);
  }
} else {
  console.warn(`check-profile: ${local} not found, only generic checks ran`);
}

const hits = [];
for (const [re, why] of patterns) {
  const m = profile.match(re);
  if (m) hits.push(`  profile.ts, ${why}: "${m[0]}"`);
}
const key = config.match(patterns[3][0]);
if (key) hits.push(`  config.ts, API key: "${key[0]}"`);
if (hits.length) {
  console.error("check-profile: the agent profile contains things it must not:\n" + hits.join("\n"));
  process.exit(1);
}
console.log("check-profile: ok");
