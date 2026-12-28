import test from "node:test";
import assert from "node:assert/strict";
import { server, rules } from "./helpers.mjs";
const real = Date.now, C = rules("camp.js").Camp;
let clock = Date.parse("2027-01-06T12:00:00Z"); // a Wednesday
Date.now = () => clock;
const S = await server({ today: "2027-01-06" }), Q = S.sql;
const { ukTime, lastNight } = await import("../supabase/functions/effort/camp_api.ts");
const go = (iso) => { clock = Date.parse(iso); };
const wallet = async (t) => (await Q("select coalesce(sum(amount),0)::int n from ledger where player_id = (select id from players where token = $1)", [t]))[0].n;
const steps = (t, day, n) => Q("insert into daily_steps (player_id, day, steps, source) values ((select id from players where token = $1), $2, $3, 'test') on conflict (player_id, day) do update set steps = excluded.steps", [t, day, n]);
test.after(() => { Date.now = real; return S.db.pg.close(); });

test("camps stay shut until the squad's switch-over day", async () => {
  assert.equal((await S.call("camp")).status, 409);
  assert.equal((await S.call("camp", {}, "nobody")).status, 401);
  assert.equal((await S.call("game")).camps, null);
  await Q("update groups set camp_from = '2027-01-11'");
  assert.equal((await S.call("camp")).status, 409, "announced, not open");
});
test("opening day: the old game is settled, the carry-over is capped, and it happens once", async () => {
  await Q("insert into ledger (player_id, kind, ref, amount) select id, 'gift', 'x', 5000 from players where token = 'tok1'");
  go("2027-01-11T09:00:00Z");
  const r = await S.call("camp");
  assert.ok(r.ok, r.error); assert.equal(r.opened, true); assert.deepEqual([r.camp.hq, r.camp.v, r.camp.b.length], [1, 1, 1]);
  assert.equal(r.wallet, 1300);
  assert.equal((await S.call("camp")).wallet, 1300);
  const [a, b] = await Promise.all([S.call("camp", {}, "tok2"), S.call("camp", {}, "tok2")]);
  assert.ok(a.ok && b.ok); assert.equal(a.wallet, b.wallet); assert.ok(a.wallet >= 300 && a.wallet <= 1300);
  assert.equal((await S.call("tax_start")).ok, false, "the Taxman's gone");
});
test("steps pay once, late days are topped up, and corrections never take money back", async () => {
  const before = await wallet("tok1");
  await steps("tok1", "2027-01-11", 8000); assert.equal((await S.call("camp")).wallet, before + 130); assert.equal((await S.call("camp")).wallet, before + 130);
  await S.call("game"); assert.equal(await wallet("tok1"), before + 130, "opening the main screen doesn't pay twice");
  await steps("tok1", "2027-01-11", 20000); assert.equal((await S.call("camp")).wallet, before + 200);
  await steps("tok1", "2027-01-11", 3000); assert.equal((await S.call("camp")).wallet, before + 200);
  await steps("tok1", "2027-01-10", 20000); assert.equal((await S.call("camp")).wallet, before + 200, "before the camps opened");
});
test("building spends, checks and guards against a second phone", async () => {
  let v = 1, w = await wallet("tok1");
  const act = async (action, ver = v) => { const r = await S.call("camp_act", { v: ver, action }); if (r.ok) v = r.camp.v; return r; };
  let r = await act({ do: "build", t: "tower", at: [[5, 5], [7, 7]] }); assert.ok(r.ok, r.error); assert.equal(r.wallet, w - 140); assert.equal(await wallet("tok1"), w - 140);
  assert.equal((await act({ do: "build", t: "wall", at: [[4, 4]] }, 1)).status, 409);
  const two = await Promise.all([act({ do: "build", t: "wall", at: [[4, 4]] }, 2), act({ do: "build", t: "wall", at: [[8, 8]] }, 2)]);
  assert.equal(two.filter((x) => x.ok).length, 1); assert.equal(await wallet("tok1"), w - 152);
  v = 3; assert.match((await act({ do: "build", t: "tower", at: [[3, 3]] })).error, /allows 2/);
  await Q("insert into ledger (player_id, kind, ref, amount) select id, 'gift', 'less', -$1::int from players where token = 'tok1'", [w - 152 - 100]);
  assert.match((await act({ do: "hq" })).error, /Not enough/); assert.equal(await wallet("tok1"), 100);
  r = await act({ do: "sell", ids: [1] }); assert.equal(r.wallet, 152);
  for (const bad of [null, {}, { do: "build", t: "__proto__", at: [[2, 2]] }, { do: "move", moves: [{ i: 2, x: 6, y: 6 }] }, { do: "sell", ids: [0] }]) assert.equal((await act(bad)).status, 400);
});
test("10pm runs once for everyone, pays once, and keeps the camp as it stood", async () => {
  await S.call("camp", {}, "tok3");
  const job = (key) => S.handler(new Request("https://x/effort/camp_night", { method: "POST", headers: { "x-cron-key": key }, body: "{}" }));
  assert.equal((await job("")).status, 403, "no key set up yet");
  await Q("insert into app_config (key, value) values ('cron_key', 'k')");
  assert.equal((await job("wrong")).status, 403);
  go("2027-01-11T21:00:00Z"); assert.equal((await (await job("k")).json()).camps, 0, "9pm in winter: nothing yet");
  go("2027-01-11T22:00:00Z");
  const [a, b] = await Promise.all([job("k"), job("k")]); assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal((await Q("select count(*)::int n from camp_nights"))[0].n, 3);
  const n = (await S.call("camp")).night; assert.equal(n.day, "2027-01-11"); assert.deepEqual(C.run(n.o), n.res, "the phone's replay matches the server");
  const old = JSON.stringify(n.o.camp); await S.call("camp_act", { v: 4, action: { do: "build", t: "wall", at: [[2, 2]] } });
  assert.equal(JSON.stringify((await S.call("camp")).night.o.camp), old); assert.equal(n.seen_at, null);
  await S.call("camp_seen", { day: n.day }); assert.ok((await S.call("camp")).night.seen_at);
  assert.equal((await S.call("camp")).tonight.day, "2027-01-12");
});
test("a missed job is caught up when someone opens the app", async () => {
  go("2027-01-14T08:00:00Z"); await S.call("camp", {}, "tok2");
  assert.deepEqual((await Q("select distinct day from camp_nights order by day")).map((r) => r.day), ["2027-01-11", "2027-01-12", "2027-01-13"]);
});
test("10pm is 10pm on both sides of the clock change", () => {
  assert.equal(new Date(ukTime("2027-03-27", 22)).toISOString(), "2027-03-27T22:00:00.000Z"); assert.equal(new Date(ukTime("2027-03-28", 22)).toISOString(), "2027-03-28T21:00:00.000Z");
  assert.equal(new Date(ukTime("2027-10-31", 22)).toISOString(), "2027-10-31T22:00:00.000Z"); assert.equal(lastNight(Date.parse("2027-07-01T20:59:00Z")), "2027-06-30"); assert.equal(lastNight(Date.parse("2027-07-01T21:00:00Z")), "2027-07-01");
});
test("raids: three a week, one per camp, never on yourself, and the owner loses nothing", async () => {
  const s = await S.call("camp"), foes = s.targets; assert.equal(foes.length, 3); assert.ok(foes.some((t) => t.made)); assert.ok(!foes.some((t) => t.id === S.ids[0]));
  const real = foes.find((t) => !t.made), was = await Q("select * from camps where player_id = $1", [real.id]), go1 = (t, more) => S.call("camp_raid", { target: t.id, v: t.v, side: 1, packs: ["ramblers", "joggers", "movers"], ...more });
  assert.equal((await go1({ id: S.ids[0], v: 5 })).ok, false); assert.equal((await go1(real, { packs: ["ramblers"] })).ok, false); assert.equal((await go1(real, { side: 9 })).ok, false); assert.equal((await go1(real, { v: 99 })).status, 409);
  const two = await Promise.all([go1(real), go1(real)]); assert.equal(two.filter((r) => r.ok).length, 1, "tapped twice");
  const r = two.find((x) => x.ok); assert.deepEqual(C.run(r.o), r.res); assert.equal(r.left, 2);
  assert.deepEqual(await Q("select * from camps where player_id = $1", [real.id]), was);
  for (const t of foes.filter((x) => x !== real)) assert.ok((await go1(t)).ok); assert.match((await go1(foes[0])).error, /three raids/);
  const them = await S.call("camp", {}, "tok" + (S.ids.indexOf(real.id) + 1)); assert.equal(them.raided[0].by, "Ash");
});
test("the week closes once, at Monday noon, and last place gets a crate", async () => {
  for (let d = 11; d < 18; d++) for (const t of ["tok1", "tok2", "tok3", "tok4", "tok5", "tok6"]) await steps(t, `2027-01-${d}`, t === "tok6" ? 100 : 9000);
  go("2027-01-18T11:59:00Z"); assert.equal((await S.call("camp")).lastWeek.open, true); assert.equal((await Q("select count(*)::int n from camp_weeks"))[0].n, 0);
  go("2027-01-18T12:00:00Z"); const [a] = await Promise.all([S.call("camp"), S.call("camp", {}, "tok2")]); assert.ok(a.ok);
  const s = await S.call("camp"); assert.equal(s.lastWeek.open, false); assert.equal(s.left, 3, "raids are back");
  const crates = await Q("select p.name, l.amount from ledger l join players p on p.id = l.player_id where kind = 'salvage'"); assert.deepEqual(crates, [{ name: "Fin", amount: 40 }]);
  await steps("tok6", "2027-01-17", 90000); assert.deepEqual((await S.call("camp")).lastWeek.rows, s.lastWeek.rows, "closed means closed"); assert.equal(s.season.week, 2);
});
test("squad mates can look, strangers can't", async () => {
  const r = await S.call("camp_view", { id: S.ids[1] }); assert.ok(r.ok); assert.equal(r.name, "Bea"); assert.ok(!JSON.stringify(r).includes("tok2"));
  await Q("insert into players (token, name) values ('stranger', 'Zed')"); assert.equal((await S.call("camp_view", { id: S.ids[1] }, "stranger")).status, 409);
  assert.equal((await S.call("camp_view", { id: (await Q("select id from players where token = 'stranger'"))[0].id })).status, 404);
});
