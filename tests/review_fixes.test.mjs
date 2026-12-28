// Bugs the December 2026 review found, each played out the way it was found.
import test from "node:test";
import assert from "node:assert/strict";
import { server, rules } from "./helpers.mjs";
const real = Date.now;
let clock = Date.parse("2027-01-06T12:00:00Z"); // a Wednesday
Date.now = () => clock;
const S = await server({ today: "2027-01-06" }), Q = S.sql, go = (iso) => { clock = Date.parse(iso); };
// The step and health routes read the real clock, not the pretend one.
const realDay = (back) => new Date(real() - back * 86400000).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const id = async (t) => (await Q("select id from players where token = $1", [t]))[0].id;
const steps = (t, day, n, src = "test") => Q("insert into daily_steps (player_id, day, steps, source) values ((select id from players where token = $1), $2, $3, $4) on conflict (player_id, day) do update set steps = excluded.steps, source = excluded.source", [t, day, n, src]);
const gift = (t, ref, n) => Q("insert into ledger (player_id, kind, ref, amount) values ((select id from players where token = $1), 'gift', $2, $3)", [t, ref, n]);
test.after(() => { Date.now = real; return S.db.pg.close(); });

test("opening the main screen before the camp costs nobody their walking", async () => {
  await Q("update groups set camp_from = '2027-01-11'"); go("2027-01-12T09:00:00Z");
  for (const t of ["tok1", "tok2"]) { await gift(t, "x", 5000); await steps(t, "2027-01-11", 20000); await steps(t, "2027-01-12", 8000); }
  const a = await S.call("camp", {}, "tok1");
  await S.call("game", {}, "tok2"); await S.call("game", {}, "tok2");
  const b = await S.call("camp", {}, "tok2");
  assert.equal(a.wallet, 1000 + 300 + 200 + 130); assert.equal(b.wallet, a.wallet);
});
test("old gear can't be cashed in past the carry-over, new gear can be sold", async () => {
  const [x, y] = rules("items.js").EffortItems.ITEMS;
  await Q("insert into ledger (player_id, kind, ref, amount, at) values ($1, 'buy', $2, -7500, '2027-01-05T10:00:00Z')", [await id("tok1"), x.id]);
  await Q("update ledger set at = '2027-01-11T09:00:00Z' where kind = 'camp-start'");
  await Q("insert into ledger (player_id, kind, ref, amount, at) values ($1, 'buy', $2, -100, '2027-01-12T09:30:00Z')", [await id("tok1"), y.id]);
  const r = await S.call("sell", { item: x.id }); assert.equal(r.ok, false); assert.match(r.error, /before the horde/);
  assert.deepEqual((await S.call("game")).keepsakes, [x.id]);
  assert.equal((await S.call("sell", { item: y.id })).ok, true);
});
test("the day's pay is always in what the app gets, however much you've built since", async () => {
  await Q("insert into ledger (player_id, kind, ref, amount, at) select $1, 'camp', 'many' || g, -1, '2027-01-12T10:00:00Z' from generate_series(1, 40) g", [await id("tok1")]);
  assert.ok((await S.call("game")).ledger.some((r) => r.kind === "walk" && r.ref === "2027-01-12"));
});
test("turning one health permission off keeps what was saved, and drops what was deleted at the source", async () => {
  await S.call("health_consent", { on: true });
  const day = realDay(2), hours = Array(24).fill(10), last = async () => (await S.call("fitness")).health.find((h) => h.day.slice(0, 10) === day);
  const first = await S.call("health", { days: { [day]: { dist: 4000, kcal: 200, sleep: 430, hours } }, can: ["dist", "kcal", "sleep", "hours"] }); assert.equal(first.saved, 1, JSON.stringify(first));
  await S.call("health", { days: { [day]: { dist: 4100 } }, can: ["dist", "kcal"] });
  const h = await last(); assert.deepEqual(h.m, { dist: 4100, sleep: 430 }); assert.deepEqual(h.hours, hours);
});
test("a player's build goes to nobody, by any route", async () => {
  await S.call("body", { height_cm: 190, weight_kg: 95, consent: true });
  const mine = await S.call("game"), theirs = await S.call("game", {}, "tok2"), me = await id("tok1");
  assert.equal(mine.me.character.lean, "speed brains power guard", "the player's own copy still has it");
  assert.ok(!JSON.stringify(theirs).includes("lean")); assert.ok(theirs.squad.members.find((m) => m.id === me).stats.power > 0);
  assert.ok(!JSON.stringify(mine.squad.members.filter((m) => m.id !== me)).includes("lean"));
  const code = (await Q("select code from groups limit 1"))[0].code, board = await (await S.handler(new Request("https://x/effort/board?code=" + code))).text();
  assert.ok(board.includes(me)); assert.ok(!board.includes("lean"));
});
test("a linked phone with nothing opened is calm; one that was never linked isn't", async () => {
  await Q("update players set scroll_source = 'auto' where token = 'tok1'"); await Q("update players set scroll_source = 'manual' where token = 'tok2'");
  await Q("delete from daily_scroll where day = '2027-01-12'"); await Q("insert into daily_scroll (player_id, day, minutes) values ($1, '2027-01-12', 0)", [await id("tok2")]);
  for (const t of ["tok1", "tok2"]) await S.call("camp", {}, t);
  const C = rules("camp.js").Camp, seen = [];
  await Q("update camps set created_at = '2027-01-12T10:00:00Z'"); go("2027-01-12T22:05:00Z"); await S.call("camp");
  for (const t of ["tok1", "tok2"]) { const o = (await Q("select o from camp_nights where player_id = $1 and day = '2027-01-12'", [await id(t)]))[0].o; seen.push([o.cls, o.budget]); assert.equal(o.ver, C.VER); }
  await Q("delete from camp_nights"); await Q("update players set scroll_source = 'manual' where token = 'tok1'"); await S.call("camp");
  const one = (await Q("select o from camp_nights where player_id = $1", [await id("tok1")]))[0].o; assert.ok(one.budget > seen[0][1], "linked and quiet meant a smaller horde");
  await Q("delete from camp_nights"); await Q("delete from daily_scroll where day = '2027-01-12'"); await S.call("camp");
  assert.equal((await Q("select o from camp_nights where player_id = $1", [await id("tok2")]))[0].o.budget, seen[1][1], "typing in 0 minutes without linking changes nothing");
});
test("leaving and rejoining on Friday doesn't rescue a slow week", async () => {
  for (const [d, n] of [["11", 100], ["12", 100], ["13", 100], ["14", 100], ["15", 20000], ["16", 20000], ["17", 20000]]) await steps("tok1", "2027-01-" + d, n);
  go("2027-01-17T12:00:00Z"); const me = await id("tok1"), row = async () => (await S.call("camp")).table.find((r) => r.id === me), before = (await row()).walk;
  await Q("update memberships set joined_at = '2027-01-15T08:00:00Z' where player_id = $1", [me]);
  await Q("update camps set created_at = '2027-01-11T09:00:00Z' where player_id = $1", [me]);
  assert.equal((await row()).walk, before);
});
test("weeks nobody closed are closed later, so the trophy still comes", async () => {
  go("2027-02-08T13:00:00Z"); // four Mondays on, and nobody's opened the app
  const r = await S.call("camp"); assert.equal(r.ok, true);
  assert.deepEqual((await Q("select week::text from camp_weeks order by week")).map((x) => x.week), ["2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"]);
  assert.equal(r.season.trophies.length, 1); assert.equal(r.season.n, 2);
});
test("the owner's correction to a finished day stands against every kind of sync", async () => {
  const day = realDay(2), at = async () => (await Q("select steps from daily_steps where player_id = $1 and day = $2", [await id("tok3"), day]))[0].steps;
  const everySync = async () => { await S.call("log", { steps: 12000, date: day, source: "android-hc" }, "tok3"); const a = await at(); await S.call("hc?t=tok3", { steps: [{ start_time: day + "T00:00:00Z", end_time: day + "T23:59:00Z", count: 13000 }] }, "tok3"); return [a, await at()]; };
  await steps("tok3", day, 3000, "admin"); assert.deepEqual(await everySync(), [3000, 3000]);
  await steps("tok3", day, 3000, "test"); assert.deepEqual(await everySync(), [12000, 13000], "an ordinary day still climbs");
});
test("someone with a camp keeps it when they start their own squad", async () => {
  const r = await S.call("squad_create", { name: "New lot" }, "tok2"); assert.ok(r.ok, r.error);
  assert.equal((await S.call("camp", {}, "tok2")).ok, true);
});
