// The Lab's pretend camp: the real camp screens (camp-ui.js) and rules (camp.js), with this standing in for the server.
// Everything lives on this device. Nothing here touches the squad, the wallet in the app or the real clan table.
"use strict";
(() => {
const DAY = 86400000, KEY = "ef_lab_camp", ME = "lab-you", SQUAD = "lab";
const MATES = [["lab-1", "Priya", 9000, 0, "ring"], ["lab-2", "Tom", 6000, -1, "gap"], ["lab-3", "Jess", 12500, 1, "ring"], ["lab-4", "Marcus", 4000, -1, "loose"]];
const C = window.Camp, add = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
const mondayOf = (day) => add(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
const ukDay = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
const ukHour = (t) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(t));
const tenPm = (day) => { const b = Date.parse(day + "T22:00:00Z"); return ukHour(b) === 22 ? b : b - 3600000; };
const span = (a, b) => { const o = []; for (let d = a; d <= b; d = add(d, 1)) o.push(d); return o; };

let W, io;
const blank = () => ({ skip: 0, camp: C.fresh(), v: 1, steps: {}, kept: {}, night: null, raids: [] });
try { W = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { W = blank(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch { /* private mode */ } };
const now = () => Date.now() + W.skip * DAY, today = () => ukDay(now()), comingNight = () => (now() >= tenPm(today()) ? add(today(), 1) : today());

// ---------- the pretend squad ----------
const mateCamp = ([id, , , up, style]) => { const hq = Math.max(1, Math.min(C.HQ_MAX, W.camp.hq + up)); return { v: hq, camp: C.sample(hq, C.seedOf(id), style) }; };
const mateSteps = ([id, , usual], day) => Math.round(usual * (0.6 + (C.seedOf(`${id}:${day}`) % 90) / 100));
const mateKept = new Map();
const mateNight = (m, day) => { const { v, camp } = mateCamp(m), k = `${m[0]}:${day}:${v}`; if (!mateKept.has(k)) { const o = C.night({ camp, squad: SQUAD, day, monday: mondayOf(day), cls: "ninja" }); mateKept.set(k, { o, res: C.run(o) }); } return mateKept.get(k); };
function table(monday) {
  const end = add(monday, 6), to = today() < end ? today() : end, lastRun = add(comingNight(), -1), days = span(monday, to), nights = days.filter((d) => d <= lastRun), row = (id, name, steps, base, kept, stars, raidsIn) =>
    ({ id, name, fresh: false, base, nightsIn: kept.length, raidsIn, stars, ...C.score({ days: days.map(steps), base, nights: kept, stars }) });
  const mine = W.raids.filter((r) => r.week === monday), stars = mine.reduce((a, r) => a + r.stars, 0);
  return C.table([row(ME, "You", (d) => W.steps[d] ?? 0, 8000, nights.filter((d) => d in W.kept).map((d) => W.kept[d]), stars, mine.length),
    ...MATES.map((m) => { const s = C.seedOf(`${m[0]}:${monday}`) % 8, n = Math.min(3, days.length); return row(m[0], m[1], (d) => mateSteps(m, d), m[2], nights.map((d) => mateNight(m, d).res.kept), Math.min(s, n * 3), n); })]);
}

// ---------- what the server would say ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(action, body) {
  await wait(80);
  const monday = mondayOf(today()), done = W.raids.filter((r) => r.week === monday), foes = MATES.map((m) => ({ id: m[0], name: m[1], ...mateCamp(m) }));
  if (action === "camp") {
    const t = comingNight(), tw = C.twistFor(mondayOf(t));
    return { ok: true, now: now(), camp: { ...W.camp, v: W.v }, wallet: io.purse(), cls: io.cls(), tonight: { day: t, at: tenPm(t), twist: tw, side: tw.id === "oneway" ? C.sideFor(SQUAD, t) : null, sunday: C.isSunday(t) },
      night: W.night, raids: done, left: C.RAIDS - done.length, targets: foes.map((f) => ({ ...f, done: done.some((r) => r.target === f.id) })), raided: [], week: monday, table: table(monday), lastWeek: null, season: null };
  }
  if (action === "camp_act") {
    const r = C.act(W.camp, body.action); if (r.error) throw new Error(r.error); if (r.cost > io.purse()) throw new Error("Not enough Efforts yet");
    W.camp = r.camp; W.v++; save(); io.pay(-r.cost); return { ok: true, camp: { ...r.camp, v: W.v }, wallet: io.purse(), cost: r.cost };
  }
  if (action === "camp_raid") {
    if (done.length >= C.RAIDS) throw new Error("That's your three raids. More on Monday");
    const f = foes.find((x) => x.id === body.target), o = C.raid({ camp: f.camp, seed: Math.floor(Math.random() * 2 ** 32), side: body.side, packs: body.packs }), res = C.run(o);
    W.raids = [...done, { target: f.id, target_name: f.name, week: monday, slot: done.length + 1, o, stars: res.stars, res, at: new Date(now()).toISOString() }]; save();
    return { ok: true, o, res, left: C.RAIDS - W.raids.length };
  }
  if (action === "camp_view") {
    const m = MATES.find((x) => x[0] === body.id), day = add(comingNight(), -1), n = mateNight(m, day);
    return { ok: true, id: m[0], name: m[1], camp: mateCamp(m).camp, night: { day, o: n.o, kept: n.res.kept, hq: n.res.hq, res: n.res } };
  }
  if (action === "camp_seen" && W.night) { W.night.seen_at = new Date().toISOString(); save(); }
  return { ok: true };
}
// Walk that far, then let 10pm come.
function nextDay(steps) {
  const day = comingNight(), camp = W.camp, o = C.night({ camp, squad: SQUAD, day, monday: mondayOf(day), cls: io.cls() }), res = C.run(o), pay = C.nightPay(camp, res), e = C.pay(steps);
  W.steps[day] = steps; W.kept[day] = res.kept; W.night = { day, o, kept: res.kept, hq: res.hq, res, pay, seen_at: null };
  for (const d of Object.keys(W.steps)) if (d < add(day, -14)) { delete W.steps[d]; delete W.kept[d]; }
  W.skip++;
  save(); io.pay(e + pay); return { e, pay, kept: res.kept };
}
window.LabCamp = { ME, call, now, today, nextDay, faces: () => MATES.map((m) => m[0]), bind: (x) => { io = x; }, reset() { W = blank(); mateKept.clear(); save(); } };
})();
