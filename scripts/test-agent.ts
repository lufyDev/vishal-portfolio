/* Unit checks for the parts code owns: signed session tokens.
 *   npm run test:agent */
import assert from "node:assert/strict";
import { newSessionToken, readSessionToken } from "../lib/agent/sign";

let n = 0;
const test = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log(`ok  ${name}`);
};

test("session token round-trips", () => {
  const { token, sid } = newSessionToken(60);
  assert.equal(readSessionToken(token)?.sid, sid);
});

test("tampered or expired session token is rejected", () => {
  const { token } = newSessionToken(60);
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sid: "x", exp: 9e9 })).toString("base64url");
  assert.equal(readSessionToken(`${forged}.${sig}`), null);
  // change the last character to a *different* one (swapping in a fixed "A" passed 1 run in 64)
  const flipped = sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A");
  assert.equal(readSessionToken(`${body}.${flipped}`), null);
  assert.equal(readSessionToken(newSessionToken(-1).token), null);
  assert.equal(readSessionToken("junk"), null);
});

console.log(`\n${n} passed`);
