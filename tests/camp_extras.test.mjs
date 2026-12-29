// Camps for people without a squad, the week's bounties, the red dot, and the two notifications.
import test from "node:test";
import assert from "node:assert/strict";
import { server, rules } from "./helpers.mjs";
import { loadFunction } from "../dev/fn.mjs";
const real = Date.now;
let clock = Date.parse("2027-01-13T12:00:00Z"); // a Wednesday
Date.now = () => clock;
const S = await server({ today: "2027-01-13" }), Q = S.sql, push = await loadFunction("effort-push", S.db);
const go = (iso) => { clock = Date.parse(iso); }, sent = () => (globalThis.__pushes ?? []).splice(0);
const id = async (t) => (await Q("select id from players where token = $1", [t]))[0].id;
await Q("insert into app_config (key, value) values ('cron_key', 'k')");
const solosFrom = (d) => Q("update app_files set body = regexp_replace(body, 'campsFrom: [^,]+,', 'campsFrom: ''" + d + "'',') where name = 'game.js'");
await solosFrom("2027-01-25");
for (const t of ["tok1", "tok2", "tok3"]) await Q("insert into push_subs (endpoint, player_id, p256dh, auth) values ($1, $2, 'p', 'a')", [t, await id(t)]);
const tick = async () => { const r = await push(new Request("https://x/effort-push/tick", { method: "POST", headers: { "x-cron-key": "k" }, body: "{}" })); assert.equal(r.status, 200); return sent().sort((a, b) => (a.to < b.to ? -1 : 1)); };
test.after(() => { Date.now = real; return S.db.pg.close(); });

test("a squad still on the old game keeps its old pings", async () => {
  go("2027-01-14T08:05:00Z"); assert.deepEqual(await tick(), []);
  go("2027-01-14T18:05:00Z"); const p = await tick(); assert.equal(p.length, 3); assert.ok(p.every((x) => !/horde|HQ|Camp/.test(x.title + x.body)));
});
test("camp pings: 9pm for everyone, 8am only for a night you haven't watched, each once", async () => {
  await Q("update groups set camp_from = '2027-01-18'");
  go("2027-01-18T09:00:00Z"); for (const t of ["tok1", "tok2"]) assert.ok((await S.call("camp", {}, t)).ok);
  go("2027-01-18T18:05:00Z"); assert.deepEqual(await tick(), [], "nothing at 6pm any more");
  go("2027-01-18T21:05:00Z"); const late = await tick(); assert.equal(late.length, 3); assert.ok(late.every((x) => x.title === "The horde's here at 10"));
  assert.deepEqual(await tick(), [], "the half-hour timer firing twice sends nothing more");
  go("2027-01-18T22:01:00Z"); await S.call("camp"); await S.call("camp_seen", { day: "2027-01-18" });
  go("2027-01-19T08:05:00Z"); const am = await tick(); assert.deepEqual(am.map((x) => x.to), ["tok2"]); assert.match(am[0].body, /still standing/);
});
test("the red dot shows until the night's been watched", async () => {
  assert.equal((await S.call("game", {}, "tok2")).camps.unseen, true); assert.equal((await S.call("game")).camps.unseen, false);
  await S.call("camp_seen", { day: "2027-01-18" }, "tok2"); assert.equal((await S.call("game", {}, "tok2")).camps.unseen, false);
});
test("the week's bounties are about the camp, and count", async () => {
  const week = async () => (await S.call("game")).season.bounties.filter((b) => b.current);
  let list = await week(); assert.equal(list.length, 3); assert.ok(!list.some((b) => ["taxman", "goal", "raid"].includes(b.id)), JSON.stringify(list));
  // Any week's three, whatever the dice picked, swap the old game's bounties for camp ones and count from camp results.
  const G = rules("items.js", "game.js").Game; let seen = new Set();
  for (let i = 0; i < 40; i++) for (const b of G.bountyProgress("WALKRS", `w${i}`, { camps: true, held: 7, clean: true, stars: 3, ids: ["a", "b"], days: [], steps: {} })) { seen.add(b.id); if (b.id === "camp") assert.deepEqual([b.have, b.need, b.done], [7, 10, false]); if (b.id === "hold") assert.equal(b.done, true); if (b.id === "stars") assert.deepEqual([b.have, b.need], [3, 8]); }
  for (const k of ["camp", "hold", "stars"]) assert.ok(seen.has(k), k); for (const k of ["taxman", "goal", "raid"]) assert.ok(!seen.has(k), k);
});
test("no squad: camps open for them on the day the rules say, with made-up camps to raid and no table to lose", async () => {
  await Q("delete from memberships where player_id = $1", [await id("tok6")]);
  assert.equal((await S.call("camp", {}, "tok6")).status, 409);
  await solosFrom("2027-01-18");
  go("2027-01-19T12:00:00Z"); clock += 11 * 60000; // the server keeps the rules for ten minutes
  const r = await S.call("camp", {}, "tok6"); assert.ok(r.ok, r.error); assert.equal(r.targets.length, 3); assert.ok(r.targets.every((t) => t.made)); assert.equal(r.season, null); assert.equal(r.table.length, 1);
  const raid = await S.call("camp_raid", { target: r.targets[0].id, v: 1, side: 0, packs: ["ramblers", "joggers", "movers"] }, "tok6"); assert.ok(raid.ok, raid.error);
  assert.ok((await S.call("game", {}, "tok6")).camps.on);
  go("2027-01-19T22:05:00Z"); assert.equal((await S.call("camp", {}, "tok6")).night.day, "2027-01-19");
});
test("a new squad opens on the day the rules say, or this Monday once that's been, and is never scored for before", async () => {
  // Creating a squad reads the real clock.
  const n = new Date(new Date(real()).toLocaleDateString("en-CA", { timeZone: "Europe/London" }) + "T12:00:00Z"), monday = new Date(+n - ((n.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10), later = new Date(+n + 20 * 86400000).toISOString().slice(0, 10);
  const made = async (t) => { const r = await S.call("squad_create", { name: "New " + t }, t); assert.ok(r.ok, r.error); return (await Q("select camp_from::text d from groups where code = $1", [r.code]))[0].d; };
  await Q("delete from camps where player_id in (select id from players where token in ('tok4', 'tok5'))");
  await solosFrom(later); clock += 11 * 60000; assert.equal(await made("tok4"), later);
  await solosFrom("2026-11-02"); clock += 11 * 60000; assert.equal(await made("tok5"), monday);
});
