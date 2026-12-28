import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { rules } from "./helpers.mjs";
const C = rules("camp.js").Camp;
const D = (i) => new Date(Date.UTC(2027, 0, 4 + i, 12)).toISOString().slice(0, 10), M = (i) => D(i - (i % 7));
const nightOf = (camp, i = 1, more = {}) => C.night({ camp, squad: "s", day: D(i), monday: M(i), cls: "mad", ...more });

test("pay matches the design", () => assert.deepEqual([0, 3000, 5000, 8000, 15700, 20000, 60000, -5, "x"].map(C.pay), [0, 60, 100, 130, 178, 200, 200, 0, 0]));
test("building: limits, edges, overlaps and prices", () => {
  let c = C.fresh();
  const ok = (a) => { const r = C.act(c, a); assert.ok(!r.error, r.error); c = r.camp; return r.cost; }, no = (a, re) => assert.match(C.act(c, a).error ?? "worked", re);
  assert.equal(ok({ do: "build", t: "tower", at: [[5, 5], [7, 7]] }), 140);
  no({ do: "build", t: "tower", at: [[4, 4]] }, /allows 2/); no({ do: "build", t: "fire", at: [[4, 4]] }, /higher HQ/); no({ do: "build", t: "wall", at: [[0, 4]] }, /can't build there/);
  no({ do: "build", t: "wall", at: [[5, 5]] }, /already there/); no({ do: "build", t: "wall", at: [[4, 4], [4, 4]] }, /already there/); no({ do: "build", t: "hq", at: [[4, 4]] }, /can build/);
  no({ do: "build", t: "constructor", at: [[4, 4]] }, /can build/); no({ do: "build", t: "wall", at: [[4.5, 4]] }, /can't build/); no({ do: "build", t: "wall", at: [["4", 4]] }, /can't build/);
  no({ do: "upgrade", ids: [1] }, /HQ first/); no({ do: "upgrade", ids: [0] }, /Pick/); no({ do: "sell", ids: [0] }, /Pick/); no({ do: "move", moves: [{ i: 0, x: 2, y: 2 }] }, /can't go/); no(null, /Unknown/);
  assert.equal(ok({ do: "hq" }), 300); assert.equal(ok({ do: "upgrade", ids: [1, 1] }), 55);
  assert.equal(ok({ do: "move", moves: [{ i: 1, x: 7, y: 7 }, { i: 2, x: 5, y: 5 }] }), 0, "two can swap places");
  assert.equal(ok({ do: "sell", ids: [1] }), -Math.floor(125 * 0.75)); assert.equal(c.b.length, 2);
});
test("selling can never make a profit", () => { for (const t of C.ORDER) for (let l = 1; l <= 8; l++) assert.ok(Math.floor(C.spentOn({ t, l }) * 0.75) < C.spentOn({ t, l })); });
test("the same night always ends the same way, on any engine", () => {
  const all = []; for (let i = 0; i < 60; i++) { const camp = C.sample((i % 8) + 1, i, ["gap", "ring", "loose"][i % 3]); const a = C.run(nightOf(camp, i)); assert.deepEqual(a, C.run(JSON.parse(JSON.stringify(nightOf(camp, i))))); all.push(a); }
  const S = C.start(nightOf(C.sample(5, 2), 3)); while (!S.over) { C.step(S); for (const x of [...S.B, ...S.Z]) assert.ok(Number.isInteger(x.hp), "whole numbers only"); }
  globalThis.campHash = createHash("sha256").update(JSON.stringify(all)).digest("hex"); assert.equal(campHash.length, 64);
});
test("any camp finishes, quickly", () => {
  let s = 9; const r = (n) => { s = (s * 48271) % 2147483647; return s % n; }, t0 = performance.now(); let n = 0;
  for (; n < 500; n++) { let c = C.fresh(); c.hq = c.b[0].l = 1 + r(8); for (let k = 0; k < 90; k++) { const x = C.act(c, { do: "build", t: C.ORDER[r(7)], at: [[1 + r(11), 1 + r(11)]] }); if (!x.error) c = x.camp; } for (const b of c.b) if (b.i) b.l = 1 + r(c.hq);
    const a = C.run(n % 2 ? nightOf(c, n) : C.raid({ camp: c, seed: n, side: r(4), packs: ["movers", "joggers", "ramblers"] })); assert.ok(a.kept >= 0 && a.kept <= 100 && a.stars >= 0 && a.stars <= 3 && a.seconds <= 90); }
  assert.ok((performance.now() - t0) / n < 50);
});
test("planning beats not planning, and tricks don't pay", () => {
  const avg = (f, cls) => { let s = 0, n = 0; for (const h of [2, 4, 6, 8]) for (let i = 0; i < 35; i++, n++) s += C.run(nightOf(f(h, i), i, { cls })).kept; return s / n; };
  const plan = avg((h, i) => C.sample(h, i, "gap"));
  assert.ok(plan > 70 && plan < 92, `${plan}`); assert.ok(plan - avg((h, i) => C.sample(h, i, "loose")) > 15);
  assert.ok(plan - avg((h, i) => C.sample(h, i, "gap", 1)) > 15, "leaving everything at level 1");
  assert.ok(plan - avg((h, i) => { const c = C.sample(h, i, "gap"); c.b = c.b.filter((b) => b.t !== "wall"); return c; }) > 5, "walls matter");
  assert.equal(avg((h) => ({ hq: h, n: 1, b: [{ i: 0, t: "hq", l: h, x: 6, y: 6 }] })), 0);
});
test("no class perk is worth more than 3 points over another", () => {
  const v = Object.keys(C.PERKS).map((cls) => { let s = 0, n = 0; for (const st of ["gap", "ring", "loose"]) for (let h = 1; h <= 8; h++) for (let i = 0; i < 35; i++, n++) s += C.run(nightOf(C.sample(h, (i % 9) + 1, st), i, { cls })).kept; return [cls, s / n]; }), xs = v.map((x) => x[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) <= 3, JSON.stringify(v));
});
test("the clan table measures you against yourself", () => {
  assert.equal(C.usual(Array(28).fill(500)), 2500); assert.equal(C.usual(Array(28).fill(30000)), 12000); assert.equal(C.usual([9000]), 6000); assert.equal(C.usual([...Array(20).fill(0), ...Array(10).fill(4000)]), 4000);
  const full = C.score({ days: Array(7).fill(9e4), base: 6000, nights: [100], stars: 9 }); assert.deepEqual(full, { walk: 60, nights: 25, raids: 15, total: 100 });
  assert.deepEqual(C.score({ days: [3000, 3000, 3000, 3000, 3000, 0, 0], base: 3000, nights: [], stars: 0 }).walk, 50, "a small walker matching their usual scores the same as a big one");
  assert.equal(C.score({ days: [6000, 6000, 6000], base: 6000, nights: [], stars: 0, weekDays: 3 }).walk, 50, "joined on Friday");
  const t = C.table([{ name: "A", total: 5 }, { name: "B", total: 9 }, { name: "C", total: 9 }, { name: "D", total: 0, fresh: true }]); assert.deepEqual(t.map((r) => [r.name, r.place]), [["B", 1], ["C", 1], ["A", 3], ["D", null]]);
});
