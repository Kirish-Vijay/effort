// The step-sync rules, and the real /days route run against a small in-memory database.  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { cleanInfo, parseDays, shouldSave, wholeDays } from "../supabase/functions/effort/sync.ts";

test("reads the iPhone's list, commas and all", () => {
  assert.deepEqual(parseDays("2026-12-27=5,781_2026-12-26=8216.0"), [{ day: "2026-12-26", steps: 8216 }, { day: "2026-12-27", steps: 5781 }]);
});
test("skips junk without losing the good days, and an empty reading isn't zero", () => {
  assert.deepEqual(parseDays("2026-12-27=_2026-13-40=5_nonsense_2026-02-30=9_2026-12-25=100_2026-12-24=999999"), [{ day: "2026-12-25", steps: 100 }]);
  assert.deepEqual(parseDays(null), []); assert.deepEqual(parseDays(""), []); assert.deepEqual(parseDays([1, 2]), []);
});
test("a day sent twice counts once", () => assert.deepEqual(parseDays("2026-12-25=100_2026-12-25=300"), [{ day: "2026-12-25", steps: 300 }]));

test("days only go up, except where a better source corrects a worse one", () => {
  const ios = { steps: 73311, source: "shortcut" };
  assert.equal(shouldSave(null, 0, "ios-days"), true);
  assert.equal(shouldSave({ steps: 500, source: "ios-days" }, 400, "ios-days"), false);
  assert.equal(shouldSave({ steps: 500, source: "ios-days" }, 600, "ios-days"), true);
  assert.equal(shouldSave(ios, 21000, "ios-days"), true, "a double-counted day is corrected");
  assert.equal(shouldSave(ios, 0, "ios-days"), false, "but never wiped by an empty reading");
  assert.equal(shouldSave(ios, 21000, "ios-days", { whole: false }), false, "or by half a day");
  assert.equal(shouldSave({ steps: 21000, source: "ios-days" }, 73311, "shortcut"), false, "and the old Shortcut can't put it back");
  assert.equal(shouldSave({ steps: 9000, source: "android-hc" }, 9500, "android-app"), false);
});
test("the owner's correction to a finished day survives resends", () => {
  assert.equal(shouldSave({ steps: 5000, source: "admin" }, 9000, "android-hc", { over: true }), false);
  assert.equal(shouldSave({ steps: 5000, source: "admin" }, 9000, "android-hc"), true);
});
test("today and the iPhone's oldest day aren't whole", () => {
  const d = parseDays("2026-12-21=1_2026-12-22=2_2026-12-28=3");
  assert.deepEqual([...wholeDays(d, "2026-12-28", "ios-days")], ["2026-12-22"]);
  assert.deepEqual([...wholeDays(d, "2026-12-28", "android-hc")], ["2026-12-21", "2026-12-22"]);
});
test("phone reports keep known keys only", () => {
  assert.deepEqual(cleanInfo({ app: "1.20", battery: false, bucket: 40, steps: 99, x: "y" }), { app: "1.20", battery: false, bucket: 40 });
  assert.equal(cleanInfo("hi"), null);
});

// ---------- the real route ----------
const DB = { players: [], daily_steps: [], broken: false };
class Q {
  constructor(t) { this.t = t; this.f = []; }
  select() { return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  lte(k, v) { this.f.push((r) => r[k] <= v); return this; }
  update(p) { this.p = p; return this; }
  upsert(rows) { for (const r of [rows].flat()) { const T = DB[this.t], i = T.findIndex((x) => x.player_id === r.player_id && x.day === r.day); i < 0 ? T.push(r) : (T[i] = { ...T[i], ...r }); } return Promise.resolve({ error: null }); }
  run() { if (DB.broken) return { data: null, error: new Error("connection lost") }; const rows = DB[this.t].filter((r) => this.f.every((f) => f(r))); if (this.p) rows.forEach((r) => Object.assign(r, this.p)); return { data: rows, error: null }; }
  maybeSingle() { const r = this.run(); return Promise.resolve({ ...r, data: r.data?.[0] ?? null }); }
  then(a, b) { return Promise.resolve(this.run()).then(a, b); }
}
globalThis.__db = { from: (t) => new Q(t) };
let handler;
globalThis.Deno = { env: { get: () => "x" }, serve: (h) => { handler = h; } };
registerHooks({
  resolve: (s, c, next) => (s.startsWith("npm:") ? { url: "data:text/javascript,export const createClient = () => globalThis.__db;", shortCircuit: true } : next(s, c)),
});
await import("../supabase/functions/effort/index.ts");
const day = (back) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now() - back * 86400000);
const reset = () => { DB.players = [{ id: "p1", token: "tok", tz: "Europe/London" }]; DB.daily_steps = []; DB.broken = false; };
const get = (d, t = "tok") => handler(new Request(`https://x/effort/days?t=${t}&d=${d}`));
const post = (body) => handler(new Request("https://x/effort/days", { method: "POST", body: JSON.stringify(body) }));
const steps = (back) => DB.daily_steps.find((r) => r.day === day(back))?.steps;

test("one iPhone run fills every missed day and corrects a doubled one", async () => {
  reset();
  DB.daily_steps.push({ player_id: "p1", day: day(3), steps: 73311, source: "shortcut" }, { player_id: "p1", day: day(7), steps: 9000, source: "shortcut" });
  const r = await get([7, 6, 5, 4, 3, 2, 1, 0].map((b) => `${day(b)}=${b === 7 ? 120 : 1000 * (b + 1)}`).join("_"));
  assert.equal(r.status, 200); assert.match(await r.text(), /^✅ 8 days synced · 1,000 steps today$/);
  assert.equal(DB.daily_steps.length, 8); assert.equal(steps(5), 6000); assert.equal(steps(3), 4000);
  assert.equal(steps(7), 9000, "the part-day at the start of the search doesn't shrink that day");
  assert.equal(DB.players[0].steps_source, "ios-days");
});
test("a locked iPhone sends nothing, says so, and isn't counted as a sync", async () => {
  reset(); const r = await get("");
  assert.equal(r.status, 422); assert.equal(DB.players[0].steps_synced_at, undefined); assert.equal(DB.daily_steps.length, 0);
});
test("Android catches up nine days and reports its settings", async () => {
  reset();
  const r = await post({ token: "tok", days: Object.fromEntries([9, 8, 7, 1, 0].map((b) => [day(b), 5000 + b])), info: { app: "1.20", battery: false } });
  assert.equal((await r.json()).saved.length, 5); assert.equal(steps(9), 5009); assert.equal(DB.players[0].sync_info.battery, false);
});
test("nothing older than 60 days or in the future gets in", async () => { reset(); await get(`${day(90)}=5_${day(-5)}=5_${day(1)}=5`); assert.equal(DB.daily_steps.length, 1); });
test("a database slip is an error, not an unknown account", async () => {
  reset(); DB.broken = true; assert.equal((await get(`${day(0)}=5`)).status, 500);
  DB.broken = false; assert.equal((await get(`${day(0)}=5`, "nope")).status, 401);
});
