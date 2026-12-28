import test from "node:test";
import assert from "node:assert/strict";
import { rules } from "./helpers.mjs";
const F = rules("fitness.js").Fitness, T = "2026-12-30"; // a Wednesday
const mk = (n, f, more = {}) => F.book({ steps: Array.from({ length: n }, (_, i) => [F.add(T, -i), f(F.add(T, -i), i)]), goal: 8000, ...more }, T);

test("your usual is that weekday's middle value, and needs three of them", () => {
  const B = mk(90, (d) => (F.wd(d) === 6 ? 2000 : 9000)); assert.equal(B.usual("2026-12-27"), 2000); assert.equal(B.usual(T), 9000);
  assert.equal(mk(15, () => 9000).usual(T), null); assert.equal(mk(90, (d, i) => (i === 7 ? 90000 : 5000)).usual(T), 5000, "one huge day doesn't move it");
  assert.equal(mk(90, (d, i) => (i === 7 || i === 14 ? 0 : 5000)).usual(T), 5000, "days the phone missed don't count as zero");
});
test("a week is only judged on finished days", () => {
  const B = mk(90, (d, i) => (i === 0 ? 10 : i < 3 ? 6000 : 5000)), a = F.against(B, F.span(F.monday(T), T));
  assert.deepEqual([a.days, a.diff, a.close], [2, 2000, false]); assert.equal(F.against(mk(90, () => 5000), [T]), null);
});
test("distance and calories: measured first, estimated from height and weight, otherwise nothing", () => {
  const body = { height_cm: 180, weight_kg: 80 }, B = mk(30, () => 10000, { body, health: [{ day: F.add(T, -1), m: { dist: 9000, kcal: 400 } }] });
  assert.deepEqual(B.dist(F.add(T, -1)), { v: 9, est: false }); assert.equal(B.dist(T).est, true); assert.ok(Math.abs(B.dist(T).v - 7.452) < 1e-9); assert.ok(Math.abs(B.kcal(T).v - 315.96) < 0.1);
  assert.equal(mk(30, () => 10000).dist(T), null); assert.equal(B.sum([T, F.add(T, -1)], B.dist).est, true);
});
test("two rest days a week keep a streak, a third ends it, and an unfinished today never does", () => {
  const S = (miss) => F.streak(mk(17, (d, i) => (miss.includes(i) ? 100 : 9000)));
  assert.equal(S([]).run, 17); assert.equal(S([0]).run, 16); assert.equal(S([0]).kind[T], "now");
  assert.equal(S([4, 5]).run, 15); assert.equal(S([4, 5, 6]).run, 4); assert.equal(S([2, 3]).run, 15, "either side of Monday"); assert.equal(F.streak(F.book({ steps: [], goal: 0 }, T)), null);
});
test("activity points, busiest hours and an empty account", () => {
  const h = (i) => ({ day: F.add(T, -i), m: { brisk: 10, vig: 5 }, hours: Array.from({ length: 24 }, (_, k) => (k === 17 ? 900 : k === 18 ? 800 : 10)) });
  const B = mk(30, () => 9000, { health: Array.from({ length: 20 }, (_, i) => h(i)) }); assert.deepEqual(F.points(B, F.monday(T)), { now: 60, last: 140 }); assert.equal(F.clock(B).top, 17);
  const E = F.book({ steps: [] }, T); assert.equal(F.clock(E), null); assert.equal(F.points(E, F.monday(T)), null); assert.equal(F.weekdays(E), null); assert.deepEqual(F.best(E), []); assert.equal(E.band(T), null);
});
