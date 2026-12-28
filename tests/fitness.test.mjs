import test from "node:test";
import assert from "node:assert/strict";
import { server, rules } from "./helpers.mjs";
const S = await server(), { cleanHealth, leanFor } = await import("../supabase/functions/effort/fitness.ts");
const day = (n = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(Date.now() - n * 86400000);

test("only known, believable readings are kept", () => {
  const r = cleanHealth({ "2026-12-27": { rhr: 61, sleep: 9999, vo2: "40", name: "x", ex: [{ t: "running", min: 32 }, { t: "<b>", min: 5 }], hours: Array(24).fill(10) }, "2026-12-26": { junk: 1 }, bad: { rhr: 60 } }, (d) => /^\d{4}/.test(d));
  assert.deepEqual(r, { "2026-12-27": { m: { rhr: 61, ex: [{ t: "running", min: 32 }] }, hours: Array(24).fill(10) } });
});
test("nothing is saved without consent, and saying no deletes it", async () => {
  assert.equal((await S.call("body", { height_cm: 180, weight_kg: 80 })).ok, false);
  assert.equal((await S.call("health", { days: { [day()]: { rhr: 60 } } })).off, true);
  assert.equal((await S.sql("select count(*)::int n from health_days"))[0].n, 0);
  await S.call("health_consent", { on: true });
  assert.equal((await S.call("health", { days: { [day()]: { rhr: 60 }, [day(90)]: { rhr: 60 } } })).saved, 1);
  assert.equal((await S.call("fitness")).health[0].m.rhr, 60);
  await S.call("health_consent", { on: false });
  assert.equal((await S.sql("select count(*)::int n from health_days"))[0].n, 0);
});
test("a build leans the class once, then not again for 28 days, and deleting undoes it", async () => {
  const r = await S.call("body", { height_cm: 188, weight_kg: 95, consent: true });
  assert.equal(r.leaned, true);
  const lean = async () => (await S.sql("select character->>'lean' l from players where token = 'tok1'"))[0].l;
  assert.equal(await lean(), "speed brains power guard");
  const again = await S.call("body", { height_cm: 160, weight_kg: 50 });
  assert.equal(again.leaned, false); assert.match(again.next, /^\d{4}-/); assert.equal(await lean(), "speed brains power guard");
  await S.call("update_me", { character: { time: "dawn", lean: "luck luck luck luck" } });
  assert.equal(await lean(), "speed brains power guard", "new answers keep it, and a phone can't choose it");
  await S.call("body_delete"); assert.equal(await lean(), null); assert.equal((await S.call("fitness")).body, null);
});
test("a squad mate never receives body or health data", async () => {
  await S.call("health_consent", { on: true }); await S.call("health", { days: { [day()]: { rhr: 61.5, sleep: 433 } } });
  await S.call("body", { height_cm: 187, weight_kg: 93.4, consent: true });
  for (const res of [await S.call("game", {}, "tok2"), await (await S.handler(new Request("https://x/effort/board?code=WALKRS"))).json()]) {
    const text = JSON.stringify(res); assert.ok(res.ok);
    for (const secret of ["height_cm", "weight_kg", "93.4", "rhr", "61.5", "health_ok", "sync_info", "sleep\":433"]) assert.ok(!text.includes(secret), secret);
  }
});
test("silly numbers are refused in plain words", async () => {
  for (const b of [{ height_cm: 18, weight_kg: 80 }, { height_cm: 180, weight_kg: 900 }, { height_cm: "x", weight_kg: 80 }]) { const r = await S.call("body", { ...b, consent: true }); assert.equal(r.status, 400); assert.match(r.error, /should be between/); }
});
test("every build can be any class, and none is a foregone conclusion", () => {
  const { Game: G } = rules("items.js", "game.js"); let s = 5; const r = () => ((s = (s * 48271) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(r() * a.length)];
  const Q = { time: ["dawn", "noon", "golden", "night"], pace: ["amble", "stroll", "march", "strut", "wander", "dash"], land: ["mountains", "coast", "forest", "city", "desert", "tundra"], carry: ["backpack", "umbrella", "camera", "headphones", "book", "stick", "none"], creature: ["fox", "owl", "frog", "cat", "crow", "snail", "bear", "moth"], morning: ["coffee", "out", "snooze", "music", "stretch", "scroll"], laugh: ["giggle", "snort", "cackle", "silent", "boom", "wheeze"], hat: ["beanie", "cap", "bucket", "flowers", "wizard", "band", "none"] };
  for (const cm of [155, 172, 190]) for (const kg of [50, 72, 100]) {
    const c = {}, n = 3000;
    for (let i = 0; i < n; i++) { const a = { lean: leanFor(cm, kg), hue: i, month: i % 12, number: i % 97, word: "w" + i }; for (const q in Q) a[q] = pick(Q[q]); const st = G.stats(a); assert.equal(Object.values(st).reduce((x, y) => x + y), 30); const id = G.classOf(st).id; c[id] = (c[id] || 0) + 1; }
    assert.equal(Object.keys(c).length, 10, `${cm}/${kg}`); assert.ok(Math.max(...Object.values(c)) / n < 0.33, `${cm}/${kg} ${JSON.stringify(c)}`);
  }
});
