// The Fitness tab. Everything here is private to the player: it comes from /fitness and never goes in a squad response.
// Top half: sums, with no page or network in them (tested in tests/fitness_page.test.mjs). Bottom half: the screen.
(function (root) {
"use strict";
const DAY = 86400000, WEEK_GOAL = 150, RESTS = 2;
const noon = (d) => Date.parse(d + "T12:00:00Z");
const add = (d, n) => new Date(noon(d) + n * DAY).toISOString().slice(0, 10);
const wd = (d) => (new Date(noon(d)).getUTCDay() + 6) % 7; // Monday is 0
const monday = (d) => add(d, -wd(d));
const span = (a, b) => { const o = []; for (let d = a; d <= b && o.length < 800; d = add(d, 1)) o.push(d); return o; };
const mid = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const at = (l, p) => { const s = [...l].sort((a, b) => a - b), k = (s.length - 1) * p, i = Math.floor(k); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i); };
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const total = (l) => l.reduce((a, b) => a + b, 0);

// data: what /fitness sends. today: the player's own date.
function book(data, today) {
  const steps = new Map(data.steps.filter(([d]) => d <= today)), health = new Map((data.health || []).filter((r) => r.day <= today).map((r) => [r.day, { ...r.m, hours: r.hours }]));
  const first = [...steps.keys()].sort()[0] ?? today, body = data.body;
  const has = (d) => (steps.get(d) ?? 0) > 0;
  const B = { steps, health, today, first, body, goal: data.goal || 0, n: (d) => steps.get(d) ?? 0, has };
  // Your usual for that weekday: the middle of the last eight you recorded before it. Needs three.
  B.usual = (d) => { const l = []; for (let k = 1; k <= 26 && l.length < 8; k++) { const p = add(d, -7 * k); if (p < first) break; if (has(p)) l.push(steps.get(p)); } return l.length >= 3 ? Math.round(mid(l)) : null; };
  // The range most of your days fall in: the middle half of the eight weeks before that date.
  B.band = (d) => { const l = span(add(d, -56), add(d, -1)).filter(has).map(B.n); return l.length >= 14 ? [Math.round(at(l, 0.25)), Math.round(at(l, 0.75))] : null; };
  // Measured by the phone where it was, otherwise worked out from height and weight. est: true means it's an estimate.
  B.dist = (d) => { const h = health.get(d)?.dist; return h > 0 ? { v: h / 1000, est: false } : body ? { v: (B.n(d) * body.height_cm * 0.414) / 100000, est: true } : null; };
  B.kcal = (d) => { const h = health.get(d)?.kcal; if (h > 0) return { v: h, est: false }; const k = body && B.dist(d); return k ? { v: 0.53 * body.weight_kg * k.v, est: true } : null; };
  B.sum = (days, f) => { const l = days.map(f).filter(Boolean); return l.length ? { v: total(l.map((x) => x.v)), est: l.some((x) => x.est) } : null; };
  B.points = (d) => { const h = health.get(d); return h && (h.brisk != null || h.vig != null) ? (h.brisk || 0) + 2 * (h.vig || 0) : null; };
  return B;
}
// This stretch of days against your usual for the same weekdays. Only finished days are compared: today isn't over.
function against(B, days) {
  const done = days.filter((d) => d < B.today && B.usual(d) != null && B.steps.has(d));
  if (!done.length) return null;
  const u = total(done.map(B.usual)), n = total(done.map(B.n));
  return { diff: n - u, usual: u, days: done.length, from: done[0], to: done[done.length - 1], close: Math.abs(n - u) < u * 0.05 };
}
// Days in a row on goal. Up to two misses a week, Monday to Sunday, are rest and don't break it. Today only ever adds.
function streak(B) {
  if (!B.goal) return null;
  const kind = {}, days = span(B.first, B.today); let run = 0, best = 0, rest = 0;
  for (const d of days) {
    if (wd(d) === 0) rest = 0;
    if (B.n(d) >= B.goal) { run++; kind[d] = "on"; }
    else if (d === B.today) kind[d] = "now";
    else if (rest < RESTS) { rest++; kind[d] = "rest"; }
    else { run = 0; kind[d] = "off"; }
    best = Math.max(best, run);
  }
  return { run, best, kind };
}
function weekdays(B) {
  const days = span(add(B.today, -84), add(B.today, -1)).filter(B.has);
  const rows = Array.from({ length: 7 }, (_, k) => { const l = days.filter((d) => wd(d) === k).map(B.n); return l.length >= 3 ? { k, n: Math.round(mid(l)), lo: Math.round(at(l, 0.25)), hi: Math.round(at(l, 0.75)) } : { k, n: null }; });
  return rows.every((r) => r.n != null) ? rows : null;
}
// A goal you'd have hit on about six days in ten lately, to the nearest 500.
const suggest = (B) => { const l = span(add(B.today, -42), add(B.today, -1)).filter(B.has).map(B.n); return Math.max(3000, Math.min(20000, Math.round((l.length ? at(l, 0.4) : 6000) / 500) * 500)); };
const best = (B) => [...B.steps].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).slice(0, 3);
// When you walk: the average for each hour over the last four weeks, and your busiest two hours.
function clock(B) {
  const l = span(add(B.today, -28), add(B.today, -1)).map((d) => B.health.get(d)?.hours).filter(Boolean);
  if (l.length < 5) return null;
  const h = Array.from({ length: 24 }, (_, i) => Math.round(mean(l.map((x) => x[i])))); let top = 0;
  for (let i = 0; i < 23; i++) if (h[i] + h[i + 1] > h[top] + h[top + 1]) top = i;
  return { h, top, days: l.length };
}
function points(B, week) {
  const f = (m, to = add(m, 6)) => { const l = span(m, to).map(B.points).filter((x) => x != null); return l.length ? Math.round(total(l)) : null; };
  const now = f(week), last = f(add(week, -7));
  return now == null && last == null ? null : { now: now ?? 0, last };
}
const series = (B, k, days) => days.map((d) => [d, B.health.get(d)?.[k] ?? null]).filter((r) => r[1] != null);
const latest = (B, k) => series(B, k, span(add(B.today, -120), B.today)).at(-1) ?? null;
const Sums = { book, against, streak, weekdays, best, clock, points, series, latest, add, monday, wd, span, mid, at };

// ---------- the screen ----------
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (n) => Math.round(n).toLocaleString("en-GB"), near = (n) => fmt(Math.abs(n) >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10);
const date = (d, o = { weekday: "short", day: "numeric", month: "short" }) => new Date(noon(d)).toLocaleDateString("en-GB", o);
const hour = (h) => (h % 24 === 0 ? "midnight" : h === 12 ? "midday" : `${h % 12 || 12}${h % 24 < 12 ? "am" : "pm"}`);
const hm = (m) => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, "0")}m`;
const short = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : fmt(n));
const X = { data: null, range: "week", on: null, sel: null, err: "", busy: false, form: null, el: null, io: null, at: 0 };
const nice = (n) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, n))); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= n); };

// Bars from a shared baseline. rows: { v, label, usual, today }. pick: which one is lit.
function bars(rows, { w, h = 160, pick = -1, unit = "", band = null, thin = false, color = "var(--lamp)", dim = "var(--lamp-dim)", line = null }) {
  const right = 38, foot = 20, W = w - right, top = nice(Math.max(1, ...rows.map((r) => Math.max(r.v || 0, r.usual || 0)), band ? band[1] : 0, line || 0)), y = (v) => 8 + (h - 8) * (1 - v / top), slot = W / rows.length, bw = thin ? Math.max(3, slot - 2) : Math.min(28, slot - 8);
  let s = "";
  for (const g of [top / 2, top]) s += `<line class="grid" x1="0" x2="${W}" y1="${y(g)}" y2="${y(g)}"/><text class="ax" x="${W + 6}" y="${y(g) + 4}">${short(g)}${unit}</text>`;
  if (band) s += `<rect class="band" x="0" width="${W}" y="${y(band[1])}" height="${Math.max(2, y(band[0]) - y(band[1]))}"/>`;
  rows.forEach((r, i) => {
    const x = slot * i + (slot - bw) / 2, t = y(r.v || 0), rad = Math.min(4, bw / 2, h - t);
    if (r.v > 0) s += `<path fill="${pick < 0 || pick === i ? color : dim}" d="M${x} ${h}V${t + rad}q0 ${-rad} ${rad} ${-rad}h${bw - 2 * rad}q${rad} 0 ${rad} ${rad}V${h}z"/>`;
    if (r.usual) s += `<rect class="tick" x="${x - 4}" y="${y(r.usual) - 1.5}" width="${bw + 8}" height="3" rx="1.5"/>`;
    if (r.crown) s += `<path class="crown" d="M${x + bw / 2 - 7} ${t - 5}v-8l4 3 3-5 3 5 4-3v8z"/>`;
    if (r.label) s += `<text class="ax ${pick === i ? "lit" : ""}" text-anchor="${i || !thin ? "middle" : "start"}" x="${i || !thin ? slot * i + slot / 2 : 0}" y="${h + 15}">${r.label}</text>`;
  });
  if (line) s += `<line class="usual" x1="0" x2="${W}" y1="${y(line)}" y2="${y(line)}"/>`;
  return `<svg class="plot" width="${w}" height="${h + foot}" viewBox="0 0 ${w} ${h + foot}" aria-hidden="true"><line class="base" x1="0" x2="${W}" y1="${h}" y2="${h}"/>${s}</svg>`;
}
const numbers = (head, rows) => `<details class="nums"><summary>See the numbers</summary><table><thead><tr>${head.map((t) => `<th scope="col">${t}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("")}</tbody></table></details>`;
const card = (title, body, side = "") => `<section class="fit-card"><header><h2>${title}</h2>${side}</header>${body}</section>`;

// What the main chart shows for the range: rows, one sentence, and the days it covers.
function view(B) {
  const on = X.on ?? B.today, T = B.today;
  if (X.range === "day") {
    const h = B.health.get(on)?.hours, u = B.usual(on), n = B.n(on), name = DAYS[wd(on)], diff = u && n - u;
    const say = on === T ? (u ? `Your usual ${name} ends up around ${near(u)}.` : "Today so far.") : !B.steps.has(on) ? "Nothing recorded that day." : u ? (Math.abs(diff) < u * 0.05 ? `Right on your usual ${name}.` : `About ${near(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than your usual ${name}.`) : "Not enough weeks yet to know your usual.";
    return { days: [on], n, say, title: on === T ? "Today" : date(on, { weekday: "long", day: "numeric", month: "long" }), hours: h, u, prev: add(on, -1), next: on < T ? add(on, 1) : null };
  }
  if (X.range === "week") {
    const m = monday(on), days = span(m, add(m, 6)), past = days.filter((d) => d <= T), a = against(B, past), n = total(past.map(B.n)), now = m === monday(T), top = Math.max(...past.map(B.n));
    const rows = days.map((d) => ({ d, v: d <= T ? B.n(d) : 0, label: DAYS[wd(d)][0], usual: B.usual(d), crown: top > 0 && B.n(d) === top && past.length > 1 }));
    const when = !a ? "" : a.days === 1 ? DAYS[wd(a.from)] : now ? `${DAYS[wd(a.from)]} to ${DAYS[wd(a.to)]}` : "That week";
    const u = B.usual(T), say = a ? (a.close ? `${when} was about your usual.` : `${when} was about ${near(Math.abs(a.diff))} ${a.diff > 0 ? "more" : "fewer"} than usual.`) : now && u ? `Your usual ${DAYS[wd(T)]} ends up around ${near(u)}.` : "Your usual appears after three weeks of steps.";
    return { days: past, n, say, title: now ? "This week" : `${date(m, { day: "numeric", month: "short" })} to ${date(add(m, 6), { day: "numeric", month: "short" })}`, rows, prev: add(m, -7), next: now ? null : add(m, 7) };
  }
  if (X.range === "month") {
    const a = on.slice(0, 8) + "01", nx = add(a, 32).slice(0, 8) + "01", days = span(a, add(nx, -1)), past = days.filter((d) => d <= T), band = B.band(a), now = a.slice(0, 7) === T.slice(0, 7), rec = past.filter((d) => d < T && B.steps.has(d)), avg = mean(rec.map(B.n));
    const inn = band ? rec.filter((d) => B.n(d) >= band[0] && B.n(d) <= band[1]).length : 0, over = band ? rec.filter((d) => B.n(d) > band[1]).length : 0;
    return { days: past, n: total(past.map(B.n)), title: date(a, { month: "long", year: "numeric" }), band, rows: days.map((d, i) => ({ d, v: d <= T ? B.n(d) : 0, label: (i + 1) % 7 === 1 ? i + 1 : "" })), say: avg == null ? "Nothing finished yet this month." : `About ${near(avg)} a day.${band ? ` ${over} day${over === 1 ? "" : "s"} above your usual range, ${inn} inside it.` : ""}`, prev: add(a, -1).slice(0, 8) + "01", next: now ? null : nx, thin: true };
  }
  const y = +on.slice(0, 4), now = y === +T.slice(0, 4), rows = MONTHS.map((l, i) => { const a = `${y}-${String(i + 1).padStart(2, "0")}-01`, rec = a > T ? [] : span(a, add(add(a, 32).slice(0, 8) + "01", -1)).filter((d) => d < T && B.steps.has(d)); return { d: a, v: Math.round(mean(rec.map(B.n)) ?? 0), label: l[0], n: rec.length, sum: total(rec.map(B.n)) }; });
  const full = rows.filter((r) => r.v), top = full.length > 1 ? full.reduce((a, b) => (b.v > a.v ? b : a)) : null; if (top) top.crown = true;
  const days = [...B.steps.keys()].filter((d) => +d.slice(0, 4) === y);
  return { days, n: total(days.map(B.n)), rows, title: String(y), say: top ? `${date(top.d, { month: "long" })} was your best month, at about ${near(top.v)} a day.` : "Bars show your average day in each month.", prev: `${y - 1}-12-31`, next: now ? null : `${y + 1}-01-01` };
}
function main(B, w) {
  const V = view(B), day = X.range === "day", R = V.rows, p = R && X.sel != null && R[X.sel]?.d <= B.today ? X.sel : -1, one = p >= 0 ? R[p] : null;
  const du = one && X.range !== "year" ? B.usual(one.d) : null, dd = du ? one.v - du : 0;
  const big = one ? one.v : V.n, cap = one ? (X.range === "year" ? `a day in ${date(one.d, { month: "long" })}` : date(one.d, { weekday: "long", day: "numeric", month: "short" })) : day ? "steps" : "steps in all";
  const say = !one ? V.say : X.range === "year" ? `${fmt(one.sum)} over ${one.n} day${one.n === 1 ? "" : "s"}.` : one.d === B.today ? (du ? `Not over yet. Your usual ${DAYS[wd(one.d)]} ends up around ${near(du)}.` : "Not over yet.") : du ? (Math.abs(dd) < du * 0.05 ? `Right on your usual ${DAYS[wd(one.d)]}.` : `About ${near(Math.abs(dd))} ${dd > 0 ? "above" : "below"} your usual ${DAYS[wd(one.d)]}.`) : "";
  let chart;
  if (!day) chart = `<div class="slide" tabindex="0" role="group" aria-label="${V.title}. Use the arrow keys to go through it" data-n="${R.length}" data-last="${R.filter((r) => r.d <= B.today).length}">${bars(R, { w, pick: p < 0 && X.range === "week" ? R.findIndex((r) => r.d === B.today) : p, thin: V.thin, band: V.band })}</div>`;
  else if (V.hours) chart = bars(V.hours.map((v, i) => ({ v, label: i % 6 === 0 ? (i ? hour(i) : "12am") : "" })), { w, thin: true });
  else { const top = Math.max(V.n, V.u || 0, 1) * 1.08; chart = `<div class="flat"><i style="width:${(V.n / top) * 100}%"></i>${V.u ? `<b style="left:${(V.u / top) * 100}%"></b>` : ""}</div>`; }
  const key = X.range === "week" && R.some((r) => r.usual) ? '<p class="key"><i class="k-tick"></i>Your usual for that day</p>' : V.band ? `<p class="key"><i class="k-band"></i>Your usual range, ${short(V.band[0])} to ${short(V.band[1])}</p>` : day && V.u && !V.hours ? '<p class="key"><i class="k-tick up"></i>Your usual</p>' : "";
  const D = one && X.range !== "year" ? [one.d] : one ? B.steps.size ? [...B.steps.keys()].filter((d) => d.slice(0, 7) === one.d.slice(0, 7)) : [] : V.days;
  const dist = B.sum(D, B.dist), kcal = B.sum(D, B.kcal), act = D.map((d) => B.health.get(d)?.active).filter((x) => x != null), rec = V.days.filter((d) => B.has(d));
  const tile = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  const third = act.length ? total(act) >= 600 ? tile(fmt(total(act) / 60), "hours moving") : tile(fmt(total(act)), "minutes moving") : day || one ? "" : tile(fmt(mean(rec.map(B.n)) ?? 0), "a day on average");
  const tiles = dist ? `<div class="trio">${tile((dist.est ? "~" : "") + (dist.v < 10 ? dist.v.toFixed(1) : fmt(dist.v)), "km on foot")}${tile((kcal?.est ? "~" : "") + fmt(kcal?.v ?? 0), "kcal moving")}${third}</div>${dist.est || kcal?.est ? '<p class="note">Distance and calories are estimates from your height and weight.</p>' : ""}` : third ? `<div class="trio">${third}</div>` : "";
  const table = day ? (V.hours ? numbers(["Hour", "Steps"], V.hours.map((v, i) => [hour(i), fmt(v)]).filter((_, i) => V.hours[i])) : "") : X.range === "year" ? numbers(["Month", "A day", "In all"], R.filter((r) => r.n).map((r) => [date(r.d, { month: "long" }), fmt(r.v), fmt(r.sum)])) : numbers(["Day", "Steps", "Usual"], R.filter((r) => r.d <= B.today).map((r) => [date(r.d), fmt(r.v), B.usual(r.d) ? fmt(B.usual(r.d)) : "–"]));
  return `<section class="fit-card fit-main"><div class="walkby"><button data-fit="go" data-v="${V.prev}" aria-label="Earlier" ${V.prev < (X.range === "month" ? B.first.slice(0, 8) + "01" : monday(B.first).slice(0, X.range === "year" ? 4 : 10)) ? "disabled" : ""}>‹</button><span>${V.title}</span><button data-fit="go" data-v="${V.next || ""}" aria-label="Later" ${V.next ? "" : "disabled"}>›</button></div>
    <p class="hero" aria-live="polite"><b>${fmt(big)}</b> <span>${cap}</span></p><p class="say">${say}</p>${chart}${key}${tiles}${table}</section>`;
}
function cards(B, w) {
  const out = [], wk = monday(B.today), P = points(B, wk);
  if (P) {
    const top = Math.max(WEEK_GOAL, P.now, P.last || 0) * 1.04, left = WEEK_GOAL - P.now;
    out.push(card("Getting out of breath", `<p class="hero sm"><b>${P.now}</b> <span>points this week</span></p><div class="flat"><i style="width:${(P.now / top) * 100}%"></i><b class="goal" style="left:${(WEEK_GOAL / top) * 100}%"></b>${P.last != null ? `<em style="left:${(P.last / top) * 100}%"></em>` : ""}</div>
      <p class="key"><i class="k-tick up"></i>150, the NHS guide${P.last != null ? `<i class="k-dot"></i>Last week, ${P.last}` : ""}</p><p class="say">${left > 0 ? `${left} more brisk minutes would reach it.` : "Past the 150 the NHS suggests for a week."}</p><p class="note">One point for each brisk minute (100 steps a minute), two if you're running. Worked out from step speed, not heart rate.</p>`));
  }
  const pat = weekdays(B);
  if (pat) {
    const lo = Math.min(...pat.map((r) => r.lo)), hi = Math.max(...pat.map((r) => r.hi)), hiD = pat.reduce((a, b) => (b.n > a.n ? b : a)), loD = pat.reduce((a, b) => (b.n < a.n ? b : a)), pc = (v) => ((v - lo) / Math.max(1, hi - lo)) * 100;
    out.push(card("Your week's shape", `<p class="say">${DAYS[hiD.k]}s are your big day. ${DAYS[loD.k]}s are the quiet one.</p><div class="shape">${pat.map((r) => `<span>${DAYS[r.k].slice(0, 3)}</span><div><i style="left:${pc(r.lo)}%;width:${pc(r.hi) - pc(r.lo)}%"></i><b class="${r === hiD ? "lit" : ""}" style="left:${pc(r.n)}%"></b></div><span class="n">${fmt(r.n)}</span>`).join("")}</div><p class="key"><i class="k-dot lit"></i>A typical one<i class="k-line"></i>Where half of them land</p>`));
  }
  const C = clock(B);
  if (C) out.push(card("When you walk", `<p class="say">Mostly between ${hour(C.top)} and ${hour(C.top + 2)}.</p>${bars(C.h.map((v, i) => ({ v, label: i % 6 === 0 ? (i ? hour(i) : "12am") : "" })), { w, h: 96, thin: true, pick: -1 })}${numbers(["Hour", "Average steps"], C.h.map((v, i) => [hour(i), fmt(v)]))}`));
  const K = streak(B);
  if (!K && B.steps.size > 7) { const g = suggest(B); out.push(card("A daily goal", `<p class="say">Pick one you'd hit most days. Yours tend to land around ${near(mid([...B.steps.values()].filter((n) => n > 0)) || 0)}.</p><div class="acts"><button class="btn sm gold" data-fit="goal" data-v="${g}">Set ${fmt(g)}</button></div>`)); }
  if (K && B.steps.size > 7) {
    const days = span(add(wk, -28), add(wk, 6)), LAB = { on: "goal met", rest: "rest day", off: "missed", now: "today, not there yet" };
    out.push(card("Your goal", `<p class="say">${fmt(B.goal)} steps. Two days off a week are rest, so they don't break it.</p><div class="goaldots" role="img" aria-label="${K.run} days on goal in a row, best ${K.best}">${DAYS.map((d) => `<small>${d[0]}</small>`).join("")}${days.map((d) => { const k = d > B.today || d < B.first ? "none" : K.kind[d]; return `<i class="${k}" title="${date(d)}: ${LAB[k] || ""}"></i>`; }).join("")}</div><p class="key"><i class="k-dot lit"></i>Goal<i class="k-rest"></i>Rest<i class="k-off"></i>Missed</p><div class="acts stepper"><button class="btn sm" data-fit="goal" data-v="${B.goal - 500}" aria-label="Lower the goal by 500" ${B.goal <= 2000 ? "disabled" : ""}>−500</button><button class="btn sm" data-fit="goal" data-v="${B.goal + 500}" aria-label="Raise the goal by 500" ${B.goal >= 30000 ? "disabled" : ""}>+500</button></div>`, K.best > 1 ? `<span class="side">${K.run > 1 ? `${K.run} in a row, ` : ""}best ${K.best}</span>` : ""));
  }
  const top = best(B);
  if (top.length === 3) out.push(card("Best days", `<ol class="best">${top.map(([d, n], i) => `<li class="${i ? "" : "first"}"><b>${fmt(n)}</b><span>${date(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span></li>`).join("")}</ol>`));
  const hr = series(B, "rhr", span(add(B.today, -29), B.today)), old = series(B, "rhr", span(add(B.today, -90), add(B.today, -1))).map((r) => r[1]);
  if (hr.length >= 3) {
    const b = old.length >= 14 ? [at(old, 0.1), at(old, 0.9)] : null, l = hr.map((r) => r[1]), lo = Math.min(...l, b ? b[0] : 999) - 3, hi = Math.max(...l, b ? b[1] : 0) + 3, H = 96, W = w - 46, x = (d) => ((noon(d) - noon(add(B.today, -29))) / (29 * DAY)) * (W - 8) + 4, y = (v) => H - ((v - lo) / (hi - lo)) * H, [ld, lv] = hr.at(-1);
    const word = b ? (lv > b[1] ? "a bit above your usual" : lv < b[0] ? "a bit below your usual" : "in your usual range") : null;
    out.push(card("Resting heart rate", `<p class="hero sm"><b>${fmt(lv)}</b> <span>beats a minute, ${ld === B.today ? "today" : date(ld)}</span></p>${word ? `<p class="say">That's ${word}.</p>` : ""}<svg class="plot" width="${w}" height="${H + 20}" viewBox="0 0 ${w} ${H + 20}" aria-hidden="true">${b ? `<rect class="band" x="0" width="${W}" y="${y(b[1])}" height="${y(b[0]) - y(b[1])}"/><text class="ax" x="${W + 6}" y="${Math.max(11, y(b[1]) - 5)}">Above</text><text class="ax" x="${W + 6}" y="${(y(b[0]) + y(b[1])) / 2 + 4}">Usual</text><text class="ax" x="${W + 6}" y="${Math.min(H, y(b[0]) + 14)}">Below</text>` : ""}<polyline class="heart" points="${hr.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/><circle class="heart-dot" cx="${x(ld)}" cy="${y(lv)}" r="4.5"/><text class="ax" x="0" y="${H + 15}">${date(add(B.today, -29), { day: "numeric", month: "short" })}</text><text class="ax" text-anchor="end" x="${W}" y="${H + 15}">Today</text></svg>${numbers(["Day", "Beats"], hr.map(([d, v]) => [date(d), fmt(v)]).reverse())}`));
  }
  const sl = span(add(B.today, -6), B.today).map((d) => ({ d, v: (B.health.get(d)?.sleep || 0) / 60, label: DAYS[wd(d)][0] })), nights = sl.filter((r) => r.v), base = mid(series(B, "sleep", span(add(B.today, -60), add(B.today, -7))).map((r) => r[1] / 60));
  if (nights.length >= 2) out.push(card("Sleep", `<p class="hero sm"><b>${hm(mean(nights.map((r) => r.v)) * 60)}</b> <span>a night, last seven</span></p>${bars(sl, { w, h: 96, unit: "h", color: "var(--night)", line: base })}${base ? `<p class="key"><i class="k-usual"></i>Your usual, ${hm(base * 60)}</p>` : ""}${numbers(["Woke up", "Asleep"], nights.map((r) => [date(r.d), hm(r.v * 60)]))}`));
  const ex = span(add(B.today, -27), B.today).flatMap((d) => (B.health.get(d)?.ex || []).map((e) => ({ d, ...e }))).reverse();
  if (ex.length) out.push(card("Workouts", `<ol class="best">${ex.slice(0, 6).map((e) => `<li><b>${X.io.esc(e.t[0].toUpperCase() + e.t.slice(1).replace(/_/g, " "))}</b><span>${e.min} min, ${date(e.d)}</span></li>`).join("")}</ol>`, `<span class="side">${ex.length} in 4 weeks</span>`));
  const vo = latest(B, "vo2"), ox = latest(B, "spo2"), fl = total(span(wk, B.today).map((d) => B.health.get(d)?.floors || 0));
  if (vo || ox || fl) out.push(card("From your watch", `<dl class="plain">${vo ? `<div><dt>VO2 max</dt><dd>${vo[1]} <small>${date(vo[0])}</small></dd></div>` : ""}${ox ? `<div><dt>Blood oxygen</dt><dd>${ox[1]}% <small>${date(ox[0])}</small></dd></div>` : ""}${fl ? `<div><dt>Floors climbed</dt><dd>${fmt(fl)} <small>this week</small></dd></div>` : ""}</dl><p class="note">Watches estimate these. They're not a medical reading.</p>`));
  return out.join("");
}
function bodyCard() {
  const b = X.data.body, F = X.form;
  if (!F && b) return card("Height and weight", `<p class="hero sm"><b>${b.height_cm} cm</b> <span>and ${b.weight_kg} kg</span></p><p class="note">Used for distance, calories and a small nudge to your class. Your squad can't see these.</p><div class="acts"><button class="btn sm" data-fit="edit">Change</button><button class="btn sm" data-fit="forget">Delete</button></div>`);
  if (!F) return card("Height and weight", `<p class="say">Add them for distance and calories. They also nudge which class you get.</p><div class="acts"><button class="btn sm gold" data-fit="edit">Add mine</button></div>`);
  const imp = F.unit === "imp";
  const field = (k, l, u, v, mode = "decimal") => `<label><span>${l}</span><input name="${k}" inputmode="${mode}" autocomplete="off" value="${v ?? ""}" aria-describedby="fit-err"><em>${u}</em></label>`;
  return card("Height and weight", `<form data-fit-form><div class="switchy" role="group" aria-label="Units"><button type="button" data-fit="unit" data-v="met" aria-pressed="${!imp}">cm, kg</button><button type="button" data-fit="unit" data-v="imp" aria-pressed="${imp}">ft, st</button></div>
    <div class="fields">${imp ? field("ft", "Height", "ft", F.ft, "numeric") + field("in", "", "in", F.in) + field("st", "Weight", "st", F.st, "numeric") + field("lb", "", "lb", F.lb) : field("cm", "Height", "cm", F.cm) + field("kg", "Weight", "kg", F.kg)}</div>
    ${b ? "" : `<label class="tick-row"><input type="checkbox" name="ok" ${F.ok ? "checked" : ""}><span>Save these to my account. Only I see the numbers. My squad sees my class and stats, which might hint at my build. I can delete them any time.</span></label>`}
    <p class="note">Taller leans to Speed and Brains, shorter to Speed and Luck. Heavier leans to Power and Guard, lighter to Speed and Luck. It's worth less than one quiz answer, and your class changes at most once every four weeks.</p>
    <p class="err" id="fit-err" role="alert">${X.io.esc(F.err || "")}</p><div class="acts"><button class="btn sm gold" ${X.busy ? "disabled" : ""}>Save</button><button type="button" class="btn sm" data-fit="cancel">Cancel</button></div></form>`);
}
const GROUPS = [["activity", "Activity", "Distance, calories, floors and workouts"], ["heart", "Heart", "Resting heart rate, VO2 max and oxygen"], ["sleep", "Sleep", "How long you slept"]];
function phoneCard() {
  const N = X.io.native(), on = X.data.healthOn;
  if (N && !X.io.can("connectHealth")) return card("More from your phone", `<p class="say">Update the Effort app to add brisk minutes, sleep and heart rate.</p>`);
  if (N) return card("More from your phone", `<p class="say">${on ? "Pick what to share from Health Connect. Anything you leave out just hides its card." : "Health Connect can add brisk minutes, time of day, sleep and heart rate."}</p>${on ? `<div class="share">${GROUPS.map(([k, l, what]) => { const got = N.healthGroups?.[k]; return `<div><span><b>${l}</b><small>${what}</small></span>${got ? '<em>On</em>' : `<button class="btn xs" data-fit="group" data-v="${k}">Allow</button>`}</div>`; }).join("")}</div><div class="acts"><button class="btn sm" data-fit="off">Stop and delete it all</button></div>` : `<p class="note">It's saved to your account so it's here on any phone. Only you see it. Turning it off deletes it.</p><div class="acts"><button class="btn sm gold" data-fit="on">Turn it on</button></div>`}`);
  if (on || X.data.health.length) return card("Health readings", `<p class="say">These came from the Effort app on Android.</p><div class="acts"><button class="btn sm" data-fit="off">Stop and delete them</button></div>`);
  return X.io.platform() === "ios" ? card("On an iPhone", `<p class="say">Your Shortcut sends steps, so that's what's here. Sleep, heart rate and brisk minutes need Android for now.</p>`) : "";
}
function draw() {
  const el = X.el; if (!el?.isConnected) return;
  if (!X.data) { el.innerHTML = `<section class="fit-card"><p class="say">${X.err ? X.io.esc(X.err) : "Getting your steps…"}</p>${X.err ? '<div class="acts"><button class="btn sm" data-fit="again">Try again</button></div>' : ""}</section>`; return; }
  const B = book(X.data, X.io.today()), w = Math.max(240, el.clientWidth - 32), open = [...el.querySelectorAll("details")].map((d) => d.open), keep = document.activeElement?.closest?.(".slide") ? ".slide" : document.activeElement?.dataset?.fit ? `[data-fit="${document.activeElement.dataset.fit}"]${document.activeElement.dataset.v ? `[data-v="${document.activeElement.dataset.v}"]` : ""}` : null;
  el.innerHTML = `<div class="switchy ranges" role="group" aria-label="Show">${["day", "week", "month", "year"].map((r) => `<button data-fit="range" data-v="${r}" aria-pressed="${X.range === r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join("")}</div>
    <p class="only">${X.io.ic("lock")} Only you can see this</p>${B.steps.size ? main(B, w) + cards(B, w) : card("No steps yet", '<p class="say">They show up here after your first sync.</p>')}${bodyCard()}${phoneCard()}`;
  el.querySelectorAll("details").forEach((d, i) => { if (open[i]) d.open = true; });
  if (keep) el.querySelector(keep)?.focus({ preventScroll: true });
}
async function load(force) {
  const tok = X.io.token(); if (X.loading === tok || (!force && X.data && X.who === tok && Date.now() - X.at < 60000)) return;
  X.loading = tok; X.err = ""; let d = null, err = "";
  try { d = await X.io.call("fitness", { token: tok }); } catch (e) { err = e.message; }
  if (X.loading !== tok) return; X.loading = null; if (X.io.token() !== tok) return; // someone else has signed in since
  X.err = err; if (d) { X.data = d; X.at = Date.now(); if (d.leaned) X.io.leaned(); }
  if (!X.form) draw();
}
const reset = () => Object.assign(X, { who: null, data: null, form: null, on: null, sel: null, loading: null, err: "", at: 0 });
const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const toMetric = (F) => (F.unit === "imp" ? { cm: (num(F.ft) * 12 + (num(F.in) || 0)) * 2.54, kg: (num(F.st) * 14 + (num(F.lb) || 0)) * 0.45359237 } : { cm: num(F.cm), kg: num(F.kg) });
function fill(F) { // carry the numbers across when the units change
  const { cm, kg } = toMetric(F), o = { ...F, unit: F.unit === "imp" ? "met" : "imp", err: "" };
  if (o.unit === "imp") { if (cm) { const i = Math.round(cm / 2.54); o.ft = Math.floor(i / 12); o.in = i % 12; } if (kg) { const p = Math.round(kg / 0.45359237); o.st = Math.floor(p / 14); o.lb = p % 14; } }
  else { o.cm = cm ? Math.round(cm) : ""; o.kg = kg ? Math.round(kg * 10) / 10 : ""; }
  return o;
}
const readForm = () => { const f = X.el.querySelector("[data-fit-form]"); if (f) for (const i of f.querySelectorAll("input")) X.form[i.name] = i.type === "checkbox" ? i.checked : i.value; };
async function busy(fn) { if (X.busy) return; X.busy = true; const tok = X.io.token(); try { await fn(); } catch (e) { if (tok !== X.io.token()) { /* signed out meanwhile */ } else if (X.form) X.form.err = e.message; else X.io.toast(e.message); } X.busy = false; draw(); }
async function tap(a, v) {
  const tok = X.io.token();
  switch (a) {
    case "range": X.range = v; X.sel = null; return draw();
    case "go": if (v) { X.on = v >= X.io.today() ? null : v; X.sel = null; draw(); } return;
    case "goal": return busy(async () => { const g = Math.max(2000, Math.min(30000, +v)); await X.io.call("update_me", { token: tok, daily_goal: g }); X.data.goal = g; });
    case "again": X.err = ""; draw(); return load(true);
    case "edit": { const b = X.data.body; X.form = { unit: "met", cm: b?.height_cm ?? "", kg: b?.weight_kg ?? "" }; draw(); X.el.querySelector("[data-fit-form] input")?.focus(); return; }
    case "unit": if (X.form.unit !== v) { readForm(); X.form = fill(X.form); draw(); } return;
    case "cancel": X.form = null; return draw();
    case "forget": if (!confirm("Delete your height and weight? Distance and calories go too, and your class loses the nudge.")) return; return busy(async () => { await X.io.call("body_delete", { token: tok }); X.data.body = null; X.io.toast("Deleted"); X.io.leaned(); });
    // The account first, then the phone: the server ignores readings until it's been told yes.
    case "on": return busy(async () => { await X.io.call("health_consent", { token: tok, on: true }); X.data.healthOn = true; X.io.nat("setHealth", true); });
    case "group": return X.io.nat("connectHealth", v);
    case "off": if (!confirm("Stop sharing health readings and delete the ones saved? Your steps stay.")) return; return busy(async () => { X.io.nat("setHealth", false); await X.io.call("health_consent", { token: tok, on: false }); X.data.healthOn = false; X.data.health = []; X.io.toast("Deleted"); });
  }
}
function save() {
  readForm(); const F = X.form, { cm, kg } = toMetric(F);
  if (!(cm > 0) || !(kg > 0)) { F.err = "Fill in both"; return draw(); }
  if (!X.data.body && !F.ok) { F.err = "Tick the box to save them"; return draw(); }
  busy(async () => {
    const r = await X.io.call("body", { token: X.io.token(), height_cm: cm, weight_kg: kg, consent: !!F.ok });
    X.data.body = r.body; X.form = null;
    if (r.leaned) X.io.leaned(true); else X.io.toast(r.next ? `Saved. Your class can change from ${date(r.next, { day: "numeric", month: "long" })}` : "Saved");
  });
}
function pickAt(box, clientX) {
  const r = box.getBoundingClientRect(), n = +box.dataset.n, i = Math.max(0, Math.min(n - 1, Math.floor(((clientX - r.left) / (r.width - 38)) * n)));
  if (i !== X.sel) { X.sel = i; draw(); }
}
// io: what the app lends this tab. See mountFit in app.js.
function mount(el, io) {
  X.io = io; if (X.who !== io.token()) { reset(); X.who = io.token(); }
  if (X.el !== el) {
    X.el = el; X.form = null; let down = false; // a form left open on the last visit went with its box
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-fit]"); if (b && !b.disabled) { e.stopPropagation(); tap(b.dataset.fit, b.dataset.v); } });
    el.addEventListener("submit", (e) => { e.preventDefault(); save(); });
    // Listen on the holder: the chart itself is redrawn as you slide.
    el.addEventListener("pointerdown", (e) => { const s = e.target.closest(".slide"); if (s) { down = true; try { el.setPointerCapture(e.pointerId); } catch { /* a made-up event */ } pickAt(s, e.clientX); } });
    el.addEventListener("pointermove", (e) => { const s = down && el.querySelector(".slide"); if (s) pickAt(s, e.clientX); });
    for (const k of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(k, () => { down = false; });
    el.addEventListener("keydown", (e) => { const s = e.target.closest?.(".slide"), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s || !d) return; e.preventDefault(); const n = +s.dataset.last; if (!n) return; X.sel = X.sel == null ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, X.sel + d)); draw(); });
    let was = 0; new ResizeObserver(() => { if (Math.abs(el.clientWidth - was) > 2 && !X.form) { was = el.clientWidth; draw(); } }).observe(el);
    X.on = X.sel = null;
  }
  if (!X.form) draw();
  load();
}
root.Fitness = { ...Sums, mount, reset, reload: () => X.io && load(true), redraw: () => { if (!X.form) draw(); }, _: X };
})(typeof window !== "undefined" ? window : globalThis);
