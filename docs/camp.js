// Last Light: every number in the camp game, what you may build, and the battle itself. The server and the phone run
// this same file, so a replay always ends the way the server said. Nothing here touches the page or the network.
// The battle uses whole numbers only (health in hundredths, time in quarter seconds): every phone gets the same answer.
(function (root) {
"use strict";
// VER goes up whenever a number that changes a battle does: older battles keep their score but can't be replayed.
const API = 1, VER = 1, N = 13, MID = 6, HQ_MAX = 8, TICK = 4, SECONDS = 90;
const at = (x, y) => y * N + x;
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- buildings ----------
// max: how many at each HQ level (1 to 8). range in tenths of a square. Costs are Efforts.
const TYPES = {
  hq: { name: "HQ", hp: 900, what: "Lose it and the night's half lost. Its level decides what else you can build." },
  wall: { name: "Wall", hp: 900, cost: 12, max: [18, 24, 30, 36, 42, 48, 54, 60], what: "Slows them down. They break the weakest way in, so leave no soft spot, or leave one on purpose." },
  tower: { name: "Watchtower", hp: 260, dps: 13, range: 46, cost: 70, max: [2, 3, 4, 5, 6, 7, 8, 9], what: "Shoots one at a time, a long way out. Picks whoever's closest to the HQ." },
  trap: { name: "Spike trap", hp: 1, dmg: 130, range: 15, cost: 30, max: [2, 3, 4, 5, 6, 7, 8, 9], what: "One big hit on everyone around it. Resets every night." },
  plot: { name: "Allotment", hp: 180, cost: 60, max: [1, 2, 3, 4, 4, 4, 4, 4], what: "Grows a few Efforts a night, if over half the camp's still standing." },
  fire: { name: "Fire pit", hp: 300, dps: 11, range: 22, splash: true, cost: 90, max: [0, 1, 2, 3, 4, 5, 6, 7], what: "Burns everything close by, all at once. Best where they bunch up." },
  decoy: { name: "Decoy", hp: 650, cost: 60, max: [0, 1, 2, 2, 2, 2, 2, 2], what: "A radio playing the Archers. They go for it instead of the HQ." },
  light: { name: "Floodlight", hp: 220, range: 30, cost: 80, max: [0, 0, 1, 2, 2, 2, 2, 2], what: "Everything in the beam slows to a shuffle." },
};
const ORDER = ["tower", "trap", "wall", "plot", "fire", "decoy", "light"];
const HQ_COST = [0, 0, 300, 700, 1200, 1900, 2800, 4000, 5500]; // to reach that level
const LEVEL = [0, 100, 128, 164, 210, 268, 344, 440, 563];       // building strength by level, %
const TOUGH = [0, 100, 140, 196, 275, 385, 539, 755, 1057];      // zombie strength against a camp that level, %
const HORDE = [0, 28, 39, 47, 53, 55, 58, 59, 60];               // how many walkers' worth, by HQ level
const PARTY = [0, 14, 22, 31, 37, 42, 45, 47, 49];               // the same for a raiding party
const HERO = [0, 14, 17, 20, 24, 29, 35, 42, 50];                // your walker's damage a second at the HQ
const GEAR_MAX = 20, SELL = 75, START_EFFORTS = 300, CARRY_MAX = 1000, SLOW = 60;
const ZOMBIES = {
  walker: { hp: 60, speed: 100, dps: 13, size: 1 },
  runner: { hp: 38, speed: 200, dps: 11, size: 1 },
  brute: { hp: 330, speed: 60, dps: 46, size: 5 },
};
// Who you can take on a raid: three packs, any mix.
const PACKS = {
  ramblers: { name: "Ramblers", z: "walker", n: 155, what: "A steady crowd. Good at everything, best at nothing." },
  joggers: { name: "Joggers", z: "runner", n: 210, what: "Twice as fast and half as tough. Past the towers before they've loaded." },
  movers: { name: "Removal men", z: "brute", n: 21, what: "Slow, huge, and very good at walls." },
};
const cost = (t) => TYPES[t].cost;
const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);
const UP = [0, 80, 140, 245, 429, 750, 1313, 2298]; // upgrading from this level, % of the building's price
const upCost = (t, l) => (t === "hq" ? HQ_COST[l + 1] : round5((TYPES[t].cost * UP[l]) / 100));
const maxOf = (t, hq) => (t === "hq" ? 1 : TYPES[t]?.max[hq - 1] ?? 0);
const spentOn = (b) => { let s = cost(b.t); for (let l = 1; l < b.l; l++) s += upCost(b.t, l); return s; };
const plotPay = (l) => 2 + l;

// ---------- the ten classes: one camp perk each ----------
// Tuned by simulation so none is worth more than 3 points of camp survival over another.
const PERKS = {
  bouncer: { k: "hq", v: 25, what: "HQ is 25% tougher" },
  menace: { k: "hero", v: 20, what: "Your walker hits 20% harder" },
  mad: { k: "tower", v: 6, what: "Watchtowers hit 6% harder" },
  gremlin: { k: "trap", v: 100, what: "Spike traps hit twice as hard" },
  lollipop: { k: "slow", v: 7, what: "Zombies are 7% slower" },
  librarian: { k: "late", v: 22, what: "Shh. They turn up over a longer night" },
  pigeon: { k: "tough", v: 9, what: "Every building is 9% tougher" },
  courier: { k: "rate", v: 4, what: "Everything that shoots or burns is 4% quicker" },
  pickpocket: { k: "soft", v: 9, what: "Zombies hit 9% softer" },
  hedge: { k: "few", v: 3, what: "The horde is 3% smaller" },
};

// ---------- randomness: whole numbers ----------
function rng(seed) {
  let a = (seed >>> 0) || 1;
  const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
  return (n) => u() % n; // 0 to n − 1
}
function seedOf(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }

// ---------- this week's twist ----------
const TWISTS = [
  { id: "calm", name: "Clear skies", what: "Nothing odd this week." },
  { id: "fog", name: "Fog", what: "Watchtowers can't see as far." },
  { id: "oneway", name: "One way in", what: "The whole night's lot come from one side. Check which before 10pm." },
  { id: "brutes", name: "Heavy lifters", what: "Fewer of them, but more are brutes." },
  { id: "runners", name: "Parkrun", what: "Most of them can run." },
];
const SIDES = ["north", "east", "south", "west"];
const twistFor = (monday) => { const w = Math.round(Date.parse(monday + "T12:00:00Z") / 604800000); return TWISTS[((w % TWISTS.length) + TWISTS.length) % TWISTS.length]; };
const nightSeed = (squad, day) => seedOf(`night:${squad}:${day}`);
const sideFor = (squad, day) => seedOf(`side:${squad}:${day}`) % 4;
const isSunday = (day) => new Date(day + "T12:00:00Z").getUTCDay() === 0;

// ---------- the camp ----------
const fresh = () => ({ hq: 1, n: 1, b: [{ i: 0, t: "hq", l: 1, x: MID, y: MID }] });
const count = (camp, t) => camp.b.filter((b) => b.t === t).length;
const canStand = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 1 && y >= 1 && x < N - 1 && y < N - 1;
const clone = (c) => ({ hq: c.hq, n: c.n, b: c.b.map((b) => ({ ...b })) });
const clash = (camp) => { const s = new Set(); for (const b of camp.b) { const k = at(b.x, b.y); if (s.has(k)) return true; s.add(k); } return false; };
// One change to a camp. Gives back the new camp and what it costs (negative: you get Efforts back), or { error }.
// Doesn't know your balance: whoever calls it checks that.
function act(camp, a) {
  const c = clone(camp), no = (error) => ({ error });
  const ids = Array.isArray(a?.ids) ? [...new Set(a.ids)] : [];
  const chosen = () => { const l = ids.map((i) => c.b.find((b) => b.i === i)); return l.length && l.every(Boolean) ? l : null; };
  switch (a?.do) {
    case "build": {
      const T = TYPES[a.t], spots = a.at;
      if (!T || a.t === "hq" || !Object.hasOwn(TYPES, a.t)) return no("That isn't something you can build");
      if (!Array.isArray(spots) || !spots.length || spots.length > 60) return no("Pick a square first");
      if (count(c, a.t) + spots.length > maxOf(a.t, c.hq)) return no(maxOf(a.t, c.hq) ? `HQ level ${c.hq} allows ${maxOf(a.t, c.hq)} of those` : `${T.name} needs a higher HQ`);
      for (const p of spots) { if (!Array.isArray(p) || !canStand(p[0], p[1])) return no("You can't build there"); c.b.push({ i: c.n++, t: a.t, l: 1, x: p[0], y: p[1] }); }
      if (clash(c)) return no("Something's already there");
      return { camp: c, cost: T.cost * spots.length, note: `Built ${spots.length > 1 ? spots.length + " × " : ""}${T.name}` };
    }
    case "upgrade": {
      const l = chosen(); if (!l || l.some((b) => b.t === "hq")) return no("Pick something to upgrade");
      if (l.some((b) => b.l >= c.hq)) return no(c.hq < HQ_MAX ? "Upgrade the HQ first" : "That's as good as it gets");
      let sum = 0; for (const b of l) { sum += upCost(b.t, b.l); b.l++; }
      return { camp: c, cost: sum, note: `Upgraded ${l.length > 1 ? l.length + " × " : ""}${TYPES[l[0].t].name}` };
    }
    case "hq": {
      if (c.hq >= HQ_MAX) return no("The HQ's as big as it gets");
      c.hq++; c.b[0].l = c.hq;
      return { camp: c, cost: HQ_COST[c.hq], note: `HQ to level ${c.hq}` };
    }
    case "move": {
      if (!Array.isArray(a.moves) || !a.moves.length || a.moves.length > 200) return no("Nothing moved");
      for (const m of a.moves) { const b = c.b.find((q) => q.i === m?.i); if (!b || b.t === "hq" || !canStand(m.x, m.y)) return no("It can't go there"); b.x = m.x; b.y = m.y; }
      if (clash(c)) return no("Something's already there");
      return { camp: c, cost: 0, note: "Moved things around" };
    }
    case "sell": {
      const l = chosen(); if (!l || l.some((b) => b.t === "hq")) return no("Pick something to sell");
      const back = l.reduce((s, b) => s + Math.floor((spentOn(b) * SELL) / 100), 0);
      c.b = c.b.filter((b) => !l.includes(b));
      return { camp: c, cost: -back, note: `Sold ${l.length > 1 ? l.length + " × " : ""}${TYPES[l[0].t].name}` };
    }
  }
  return no("Unknown action");
}

// How strong a camp is, in hundredths of a level: the better half of what defends it, and never more than a level behind
// the HQ. So a new HQ level isn't a punishment, but leaving everything else at level 1 doesn't fool the horde either.
function strength(camp) {
  const l = camp.b.filter((b) => b.t !== "wall" && b.t !== "trap" && b.t !== "plot").map((b) => b.l).sort((a, b) => b - a), n = Math.ceil(l.length / 2);
  return Math.max((camp.hq - 1) * 100, Math.floor((l.slice(0, n).reduce((s, x) => s + x, 0) * 100) / n), 100);
}
function toughness(camp) {
  const s = strength(camp), l = Math.floor(s / 100), r = s % 100;
  return l >= HQ_MAX ? TOUGH[HQ_MAX] : TOUGH[l] + Math.floor(((TOUGH[l + 1] - TOUGH[l]) * r) / 100);
}

// ---------- the battle ----------
// Gear's stat points as a % on top of what your walker on the roof does. It slows down the closer it gets to 20.
const gearFor = (points) => Math.floor((GEAR_MAX * points) / (points + 40));
// Everything a night needs, from the camp as it stood at 10pm. gear: 0 to 20 (%). calm: they stayed in their scroll budget.
function night({ camp, squad, day, monday, cls, gear = 0, calm = false }) {
  const seed = nightSeed(squad, day), r = rng(seed ^ 0x5bd1), tw = twistFor(monday).id, perk = PERKS[cls]?.k === "few" ? 100 - PERKS[cls].v : 100;
  let budget = Math.floor((HORDE[camp.hq] * (80 + r(31)) * (isSunday(day) ? 120 : 100)) / 10000);
  budget = Math.max(4, Math.floor((budget * (calm ? 90 : 100) * perk * (tw === "oneway" ? 90 : 100)) / 1000000));
  return { ver: VER, camp, seed, budget, tough: toughness(camp), cls, hero: Math.floor(HERO[camp.hq] * (100 + Math.max(0, Math.min(GEAR_MAX, Math.floor(gear)))) / 100),
    twist: tw, sides: tw === "oneway" ? [sideFor(squad, day)] : [0, 1, 2, 3] };
}
function raid({ camp, seed, side, packs }) {
  return { ver: VER, camp, seed, raid: true, packs, sides: [side], tough: toughness(camp), budget: PARTY[camp.hq], hero: 0, twist: "calm" };
}
const goodRaid = (side, packs) => Number.isInteger(side) && side >= 0 && side < 4 && Array.isArray(packs) && packs.length === 3 && packs.every((p) => Object.hasOwn(PACKS, p));

function start(o) {
  const r = rng(o.seed), perk = o.raid ? null : PERKS[o.cls], p = (k) => (perk?.k === k ? perk.v : 0);
  const grid = new Array(N * N).fill(null);
  const B = o.camp.b.map((b) => {
    const T = TYPES[b.t], L = LEVEL[b.l], x = { i: b.i, t: b.t, l: b.l, x: b.x, y: b.y, on: true };
    x.hp = T.hp * (L * (100 + p("tough") + (b.t === "hq" ? p("hq") : 0))) / 100 | 0;
    x.max = x.hp;
    x.hit = T.dps ? Math.floor((T.dps * L * (100 + p("rate") + (b.t === "tower" ? p("tower") : 0))) / (100 * TICK)) : 0;
    x.dmg = T.dmg ? Math.floor((T.dmg * L * (100 + p("trap"))) / 100) : 0;
    const range = Math.floor(((T.range || 0) * (o.twist === "fog" && b.t === "tower" ? 92 : 100)) / 100);
    x.r2 = range * range; x.splash = !!T.splash;
    grid[at(b.x, b.y)] = x;
    return x;
  });
  // Chance of each, in %: [brutes, runners], the rest are walkers.
  const mix = o.twist === "brutes" ? [30, 15] : o.twist === "runners" ? [8, 60] : [15, 25];
  const list = [];
  if (o.packs) for (const k of o.packs) { const { z, n: per } = PACKS[k], n = Math.max(1, Math.round((o.budget * per) / 300)); for (let i = 0; i < n; i++) list.push(z); }
  else for (let left = o.budget; left > 0;) { const u = r(100), z = left >= 5 && u < mix[0] ? "brute" : u < mix[0] + mix[1] ? "runner" : "walker"; left -= ZOMBIES[z].size; list.push(z); }
  const spread = Math.floor((18 * TICK * (100 + p("late"))) / 100);
  const Z = list.map((t, i) => {
    const s = o.sides[r(o.sides.length)], k = r(N), [x, y] = s === 0 ? [k, 0] : s === 1 ? [N - 1, k] : s === 2 ? [k, N - 1] : [0, k], K = ZOMBIES[t], hp = K.hp * o.tough;
    return { i, t, x, y, px: x, py: y, hp, max: hp, hit: Math.floor((K.dps * o.tough * (100 - p("soft"))) / (100 * TICK)), speed: Math.floor((K.speed * 10 * (100 - p("slow"))) / (100 * TICK)), at: r(spread), mv: 0, on: true, out: false };
  });
  const S = { o, B, Z, grid, hq: B.find((b) => b.t === "hq"), t: 0, over: false, field: null, fx: [], hero: Math.floor((o.hero * 100 * (100 + p("hero") + p("rate"))) / (100 * TICK)) };
  S.field = aim(S);
  return S;
}
// Steps to the target from everywhere, counting what's in the way: they take the easiest route, through a wall if it's quicker.
function aim(S) {
  const { B, grid, o } = S, soft = o.raid ? B.filter((b) => b.on && b.t !== "wall" && b.t !== "trap") : [S.hq, ...B.filter((b) => b.on && b.t === "decoy")];
  const d = new Array(N * N).fill(1e9), q = [], queued = new Uint8Array(N * N), per = 60 * o.tough;
  for (const t of soft) { d[at(t.x, t.y)] = 0; q.push(at(t.x, t.y)); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], x = c % N, y = (c - x) / N; queued[c] = 0;
    for (const [dx, dy] of NEXT) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const k = at(X, Y), b = grid[k], w = d[c] + 1 + (b && b.on && b.t !== "trap" ? Math.floor(b.hp / per) : 0);
      if (w < d[k]) { d[k] = w; if (!queued[k]) { queued[k] = 1; q.push(k); } }
    }
  }
  return d;
}
const dist2 = (a, b) => 100 * ((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
// A quarter of a second. S.fx is what happened in it, for drawing.
function step(S) {
  if (S.over) return S;
  const { B, Z, grid, o, hq } = S; S.fx = [];
  const hurt = (z, n) => { z.hp -= n; if (z.hp <= 0 && z.on) { z.on = false; S.fx.push({ k: "down", z: z.i }); } };
  if (S.dirty) { S.field = aim(S); S.dirty = false; }
  const lights = B.filter((b) => b.t === "light" && b.on);
  for (const z of Z) {
    if (!z.on || S.t < z.at) continue;
    z.out = true;
    let bx = z.x, by = z.y, bd = 1e9;
    for (const [dx, dy] of NEXT) { const X = z.x + dx, Y = z.y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const v = S.field[at(X, Y)]; if (v < bd) { bd = v; bx = X; by = Y; } }
    const b = grid[at(bx, by)];
    if (b && b.on && b.t !== "trap") {
      b.hp -= z.hit; z.biting = b.i; S.fx.push({ k: "bite", b: b.i, z: z.i });
      if (b.hp <= 0) { b.hp = 0; b.on = false; S.dirty = true; S.fx.push({ k: "fall", b: b.i }); }
    } else {
      z.biting = null;
      const slow = lights.some((l) => dist2(l, z) <= l.r2) ? SLOW : 100;
      z.mv += Math.floor((z.speed * slow) / 100);
      if (z.mv >= 1000) {
        z.mv -= 1000; z.px = z.x; z.py = z.y; z.x = bx; z.y = by;
        if (b && b.on) { b.on = false; S.fx.push({ k: "snap", b: b.i }); for (const q of Z) if (q.on && q.out && dist2(q, b) <= b.r2) hurt(q, b.dmg); }
      }
    }
  }
  const near = Z.filter((z) => z.on && z.out).sort((a, b) => dist2(hq, a) - dist2(hq, b) || a.i - b.i);
  for (const b of B) {
    if (!b.on || !b.hit) continue;
    if (b.splash) { let any = false; for (const z of near) if (z.on && dist2(b, z) <= b.r2) { any = true; hurt(z, b.hit); } if (any) S.fx.push({ k: "burn", b: b.i }); }
    else { const z = near.find((q) => q.on && dist2(b, q) <= b.r2); if (z) { S.fx.push({ k: "shot", b: b.i, z: z.i }); hurt(z, b.hit); } }
  }
  if (S.hero && hq.on) { const z = near.find((q) => q.on); if (z) { S.fx.push({ k: "hero", z: z.i }); hurt(z, S.hero); } }
  S.t++;
  const left = Z.some((z) => z.on), prize = o.raid ? B.some((b) => b.on && b.t !== "wall" && b.t !== "trap") : hq.on;
  if (!left || !prize || S.t >= SECONDS * TICK) S.over = true;
  return S;
}
// How it went. kept: % of the camp still standing (walls and traps don't count; losing the HQ halves it).
function result(S) {
  const C = S.B.filter((b) => b.t !== "wall" && b.t !== "trap"), up = C.filter((b) => b.on).length, pct = Math.floor((up * 100) / C.length), hq = S.hq.on;
  return { kept: hq ? pct : Math.floor(pct / 2), hq, stars: (100 - pct >= 50 ? 1 : 0) + (hq ? 0 : 1) + (up === 0 ? 1 : 0), seconds: Math.floor(S.t / TICK),
    zombies: S.Z.length, beaten: S.Z.filter((z) => !z.on).length, lost: S.B.filter((b) => !b.on && b.t !== "trap").map((b) => b.i) };
}
function run(o) { const S = start(o); while (!S.over) step(S); return result(S); }
const nightPay = (camp, res) => (res.kept > 50 ? camp.b.filter((b) => b.t === "plot").reduce((s, b) => s + plotPay(b.l), 0) : 0);

// ---------- pay and the clan table ----------
const pay = (steps) => { const s = Math.max(0, Math.floor(Number(steps) || 0)); return Math.floor(Math.min(s, 5000) / 50) + Math.floor(Math.max(0, Math.min(s, 10000) - 5000) / 100) + Math.floor(Math.max(0, Math.min(s, 20000) - 10000) / 200); };
const POINTS = { walk: 60, nights: 25, raids: 15 }, RAIDS = 3, BASE = { lo: 2500, hi: 12000, def: 6000, days: 28, least: 7 };
// Someone's usual day: the middle of their last 28 recorded days before this week.
function usual(history) {
  const h = history.filter((n) => n > 0).slice(-BASE.days).sort((a, b) => a - b);
  return h.length < BASE.least ? BASE.def : Math.max(BASE.lo, Math.min(BASE.hi, h[Math.floor(h.length / 2)]));
}
// days: steps for each day of this week they've been in (joined to today). nights: % kept. stars: from up to three raids.
function score({ days, base, nights, stars, weekDays = 7 }) {
  const need = Math.min(5, Math.max(1, weekDays));
  const best = days.map((s) => Math.min(120, Math.floor((s * 100) / base))).sort((a, b) => b - a).slice(0, need);
  const walk = (POINTS.walk * best.reduce((a, b) => a + b, 0)) / (120 * need);
  const night = nights.length ? (POINTS.nights * nights.reduce((a, b) => a + b, 0)) / (100 * nights.length) : 0;
  const r1 = (n) => Math.round(n * 10) / 10, w = r1(walk), n = r1(night), r = r1((POINTS.raids * Math.min(9, stars)) / 9);
  return { walk: w, nights: n, raids: r, total: r1(w + n + r) };
}
// Highest first; level scores share a place. Anyone in for under three days of the week isn't placed.
function table(rows) {
  const out = [...rows].sort((a, b) => !!a.fresh - !!b.fresh || b.total - a.total || (a.name < b.name ? -1 : 1));
  out.forEach((r, i) => { r.place = r.fresh ? null : i && !out[i - 1].fresh && out[i - 1].total === r.total ? out[i - 1].place : i + 1; });
  return out;
}

// ---------- a sensible camp ----------
// For squads too small to raid three friends, for the tutorial, and for testing. style: ring (walls all round) or
// gap (one way in, over the traps) or loose (no plan).
function sample(hq, seed, style = "gap", level) {
  const r = rng(seed), c = fresh(), near = [], ring = [], out = [], lv = Math.max(1, Math.min(hq, level || hq));
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const d = Math.max(Math.abs(x - MID), Math.abs(y - MID)); if (!d) continue; if (d <= 2) near.push([x, y, d * 100 + r(50)]); else if (d === 3) ring.push([x, y]); else out.push([x, y]); }
  near.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  const gapX = MID, traps = [[gapX, 9], [gapX, 10], [gapX, 11], [gapX - 1, 11], [gapX + 1, 11], [gapX - 2, 11], [gapX + 2, 11], [gapX - 3, 11], [gapX + 3, 11]];
  const used = new Set([at(MID, MID)]), put = (t, pool) => { const p = pool.find(([x, y]) => canStand(x, y) && !used.has(at(x, y))); if (!p) return false; used.add(at(p[0], p[1])); c.b.push({ i: c.n++, t, l: lv, x: p[0], y: p[1] }); return true; };
  c.hq = hq; c.b[0].l = hq;
  const all = [...near, ...ring, ...out].map((p) => [p[0], p[1], r(1000)]).sort((a, b) => a[2] - b[2]);
  const outer = out.filter(([x, y]) => Math.max(Math.abs(x - MID), Math.abs(y - MID)) === 4), open = ([x, y]) => style !== "gap" || !(x === gapX && y > MID);
  const walls = [...ring, ...outer].filter(open);
  for (const t of ORDER) for (let i = 0; i < maxOf(t, hq); i++) if (!put(t, style === "loose" ? all : t === "wall" ? walls : t === "trap" ? (style === "gap" ? traps : out) : near)) break;
  return c;
}

root.Camp = { API, VER, N, MID, HQ_MAX, TICK, SECONDS, TYPES, ORDER, HQ_COST, PERKS, PACKS, TWISTS, SIDES, ZOMBIES, POINTS, RAIDS, BASE, GEAR_MAX, START_EFFORTS, CARRY_MAX, SELL,
  cost, upCost, maxOf, spentOn, plotPay, rng, seedOf, twistFor, sideFor, nightSeed, isSunday, fresh, act, count, canStand, strength, toughness, gearFor, night, raid, goodRaid, start, step, result, run, nightPay, pay, usual, score, table, sample };
})(typeof window !== "undefined" ? window : globalThis);
