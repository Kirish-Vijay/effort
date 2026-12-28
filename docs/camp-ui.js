// Last Light, the screens: your camp, build mode, the night replay, raids and the clan table. Drawn into one box on the
// Camp tab plus full-screen views of its own. Rules and battle: camp.js. Pictures: camp-art.js. Styles: camp.css.
// The board behind it: research/design-references/last-light/README.md
(function (root) {
"use strict";
const C = root.Camp, A = root.CampArt;
if (!C || !A) return;
// seq goes up with every change you make, so a slow reply from before it is never believed.
const X = { el: null, io: null, D: null, at: 0, tried: 0, fails: 0, seq: 0, loading: null, full: null, heroes: new Map(), week: "this" };
const $ = (s, el) => (el || X.el)?.querySelector(s), $$ = (s, el) => [...((el || X.el)?.querySelectorAll(s) || [])];
const fmt = (n) => Math.round(n).toLocaleString("en-GB"), esc = (s) => X.io.esc(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), s_ = (n, w) => `${fmt(n)} ${w}${n === 1 ? "" : "s"}`;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const call = (a, b) => X.io.call(a, { token: X.io.token(), ...b });
const play = (n) => X.io.play?.(n);
const ukHour = (t) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(t));
const modeNow = () => { const h = ukHour(X.io.now()); return h >= 7 && h < 16 ? "day" : h >= 16 && h < 22 ? "dusk" : "night"; };
const nameOf = (b) => C.TYPES[b.t].name;
// Numbers are never set in the sign lettering: its 1 looks like an I.
const painted = (t) => t.split(/(\d[\d,]*%?)/).map((x, i) => (i % 2 ? `<span>${x}</span>` : esc(x))).join("");
const coin = (n) => `<span class="eff">${X.io.coin(18)}${fmt(n)}</span>`;
const dayName = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
const COMPASS = ["north", "east", "south", "west"];

// ---------- a canvas with a board on it ----------
function size(cv) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, root.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); return [c, w, h];
}
const fitTW = (w, h) => Math.max(18, Math.min(44, Math.floor(w / 13.15), h ? Math.floor(h / 12.1) : 99));
// The whole camp, centred. Gives back where it put things.
function whole(cv, camp, o = {}) {
  const [c, w, h] = size(cv); if (!w || !h) return null;
  const S = A.get(fitTW(w, h)), x = Math.round(w / 2), y = Math.round((h - S.high - S.TH * 0.62 + S.TH * 1.6) / 2);
  S.draw(c, { B: camp.b, x, y, ...o }); return { S, x, y, w, h };
}
function thumb(cv, camp, mode) {
  const [c, w, h] = size(cv); if (!w) return; const S = A.get(27), k = w / (27 * 13.3); c.scale(k, k);
  S.draw(c, { B: camp.b, mode, x: w / k / 2, y: h / k / 2 - S.high / 2 + S.TH * 0.5 });
}
const icons = (el) => { for (const cv of $$("canvas[data-pic]", el)) A.icon(cv, cv.dataset.pic, +cv.dataset.l || 1); };
const pic = (what, l = 1, cls = "") => `<canvas class="pic ${cls}" data-pic="${what}" data-l="${l}" aria-hidden="true"></canvas>`;
// Someone's walker as a small picture. Fetched again when what they wear changes, or a few seconds after a miss (the
// 3D part of the app can still be loading).
function hero(id) {
  if (!id || !X.io.hero) return null;
  const look = X.io.look?.(id) || "", h = X.heroes.get(id);
  if (!h || (!h.busy && (h.look !== look || (!h.img && Date.now() - h.at > 4000)))) {
    const n = { img: h?.img || null, look, at: Date.now(), busy: true }; X.heroes.set(id, n);
    X.io.hero(id).catch(() => null).then((img) => { n.busy = false; if (img) n.img = img; if (img && X.heroes.get(id) === n) { if (inBuild()) drawBuild(); else drawHome(); } });
  }
  return X.heroes.get(id).img;
}

// ---------- full-screen views ----------
function open(kind, label, html, on = {}) {
  const back = X.full ? X.full.back : document.activeElement; shut(true);
  const el = document.createElement("div"); el.className = `campx ${kind}`; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", label); el.tabIndex = -1; el.innerHTML = html;
  document.body.append(el); document.body.classList.add("campx-on"); const app = document.getElementById("app"); if (app) app.inert = true;
  el.addEventListener("click", click); X.full = { el, kind, back, ...on }; el.focus({ preventScroll: true }); return el;
}
function shut(quiet) {
  const F = X.full; if (!F) return false; X.full = null; F.stop?.(); F.el.remove();
  if (!quiet) { document.body.classList.remove("campx-on"); const app = document.getElementById("app"); if (app) app.inert = false; redraw(); refocus(F.back); if (F.kind === "build" && Date.now() - X.at > 60000) load(); }
  return true;
}
// Back to the button you came from, or the one that's replaced it.
function refocus(b) { if (!b?.focus) return; const to = b.isConnected ? b : b.dataset?.camp && $$(`[data-camp="${b.dataset.camp}"]`).find((q) => q.dataset.id === b.dataset.id && q.className === b.className); to?.focus({ preventScroll: true }); }
// The phone's back button.
function back() { const F = X.full; if (!F) return false; if (F.step?.()) return true; return shut(); }
const topBar = (title, right = "") => `<div class="cbar"><button class="cbtn" data-camp="back" aria-label="Back">${X.io.ic("back")}</button><b>${title}</b><span class="cbar-r">${right}</span></div>`;

// ---------- words ----------
const pickLine = (list, key) => list[C.seedOf(String(key)) % list.length];
function nightLine(n) {
  const k = n.kept, d = n.day;
  if (!n.hq) return pickLine(["They got the HQ. It's been put back.", "The shed's gone. New shed.", "We don't talk about last night."], d);
  if (k >= 100) return pickLine(["Camp held. Kettle's on.", "Not a scratch. Suspicious.", "They came. They left. In pieces."], d);
  if (k >= 75) return pickLine(["Camp held. Mostly.", "Bit of damage. Nothing sentimental.", "Held. The radio took it well."], d);
  if (k >= 50) return pickLine(["Rough night. Still standing.", "Draughty in places. Still ours."], d);
  return pickLine(["HQ's fine. The rest, less so.", "We kept the shed. That's about it."], d);
}
const raidWords = (r) => (r.stars === 3 ? "flattened the lot" : r.stars === 2 ? "got the HQ" : r.stars === 1 ? "took half the camp" : "got nowhere");
const stars = (n) => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span>`;
const cameFrom = (o) => (o.sides.length === 1 ? `from the ${COMPASS[o.sides[0]]}` : "from every side");
function until(t) { const m = Math.max(0, Math.round((t - X.io.now()) / 60000)); return m < 1 ? "any minute" : m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)}h ${m % 60}m`; }
const tonightWhen = () => { const T = X.D.tonight; return `${T.day === X.io.today() ? "Tonight" : "Tomorrow"} at 10pm, ${until(T.at)}`; };

// ---------- your camp ----------
function load() {
  if (X.loading) return X.loading.p;
  const L = { seq: X.seq, who: X.io.token() }; X.loading = L; X.tried = Date.now();
  return (L.p = fetchCamp(L));
}
async function fetchCamp(L) {
  let D = null, err = null; try { D = await call("camp"); } catch (e) { err = e.message; }
  if (X.loading !== L) return; X.loading = null; if (L.who !== X.io.token()) return;
  if (D && L.seq !== X.seq) { if (B?.busy) { X.again = true; return; } return load(); } // you've changed something since asking
  X.err = err; X.fails = err ? X.fails + 1 : 0;
  if (D) { X.D = D; X.at = Date.now(); if (D.opened) X.io.store.del("campIntro"); X.io.wallet(D.wallet); }
  if (inBuild()) { shelf(); drawBuild(); } else redraw();
  if (X.D && X.el?.isConnected && !X.full && !X.io.store.get("campIntro")) intro();
}
function mount(el, io) {
  X.io = io; if (X.who !== io.token()) { reset(); X.who = io.token(); }
  if (X.el !== el) { X.el = el; el.addEventListener("click", click); X.html = null; if (X.D) redraw(); else el.innerHTML = `<p class="camp-wait">${X.err ? "" : "Finding a torch…"}</p>`; }
  // Not while you're building: the camp under your finger would change. Spent or earned elsewhere? Look again.
  const purse = io.purse?.(), moved = X.D && purse != null && purse !== X.D.wallet, wait = Date.now() - X.tried;
  if (!inBuild()) { if (moved) X.D.wallet = purse; if (!X.D ? wait > 3000 : (moved || Date.now() - X.at > 60000) && wait > 5000) load(); }
  clearInterval(X.tick); X.tick = setInterval(() => { if (!el.isConnected) return clearInterval(X.tick); if (!document.hidden && !X.full && X.D) { drawHome(); const w = $("[data-when]"); if (w && w.textContent !== tonightWhen()) w.textContent = tonightWhen(); if (X.io.now() > X.D.tonight.at + 20000 && Date.now() - X.tried > 30000 * 2 ** Math.min(4, X.fails)) load(); } }, still() ? 5000 : 170);
}
const hqOf = (id) => (id === X.io.me() ? X.D.camp.hq : X.D.targets.find((t) => t.id === id)?.camp.hq);
function redraw() {
  const { el, D } = X; if (!el || !el.isConnected) return;
  if (!D) { if (X.err) el.innerHTML = `<section class="ccard"><p>${esc(X.err)}</p><div class="acts"><button class="btn sm" data-camp="reload">Try again</button></div></section>`; return; }
  const n = D.night, T = D.tonight, unseen = n && !n.seen_at, left = C.ORDER.some((t) => C.count(D.camp, t));
  const html = `
    <div class="camp-top">${n ? `<div class="sign">${esc(nightLine(n))}</div><button class="btn sm ${unseen ? "gold" : ""}" data-camp="night">${unseen ? "Watch" : "Watch again"}</button>` : `<div class="sign">${left ? "First night's coming." : "Lovely spot. No defences."}</div>`}</div>
    <button class="camp-board" data-camp="build" aria-label="Build. Your camp has ${s_(D.camp.b.length - 1, "thing")} around a level ${D.camp.hq} HQ"><canvas></canvas>${n ? `<span class="stood">${n.kept}% stood last night${n.pay ? `, +${n.pay} from the allotments` : ""}</span>` : ""}</button>
    <button class="btn gold block xl" data-camp="build">Build</button>
    <section class="ccard tonight">${pic("z:walker")}<div><b data-when></b><p><strong>${esc(T.twist.name)}.</strong> ${esc(T.twist.id === "oneway" ? `The whole lot come from the ${COMPASS[T.side]}.` : T.twist.what)}${T.sunday ? " It's Sunday, so there are more of them." : ""}</p></div></section>
    ${tableCard()}${raidCard()}${raidedCard()}${howCard()}`;
  if (html !== X.html) { const keep = $(".raidrow")?.scrollLeft || 0, how = $(".how-camp")?.open, on = el.contains(document.activeElement) ? document.activeElement : null; X.html = html; el.innerHTML = html; $("[data-when]").textContent = tonightWhen(); if (how) $(".how-camp").open = true; refocus(on); const r = $(".raidrow"); if (r) r.scrollLeft = keep; icons(el); X.io.hydrate?.(); for (const cv of $$("canvas[data-foe]")) thumb(cv, D.targets[+cv.dataset.foe].camp, modeNow()); }
  drawHome();
}
function drawHome() {
  const cv = $(".camp-board canvas"); if (!cv || !X.D) return;
  const w = cv.clientWidth; if (!w) return; const h = Math.round(fitTW(w) * 11.6); if (cv.style.height !== h + "px") cv.style.height = h + "px";
  const m = whole(cv, X.D.camp, { mode: modeNow(), time: still() ? 0 : performance.now(), hero: hero(X.io.me()) }); if (!m) return;
  if (X.D.tonight.side != null) arrow(cv, m, X.D.tonight.side);
}
const edge = (S, side, out = 1.1) => S.pt(...[[6.5, -out], [13 + out, 6.5], [6.5, 13 + out], [-out, 6.5]][side]);
function arrow(cv, m, side) { const c = cv.getContext("2d"), a = edge(m.S, side, 1.6), b = edge(m.S, side, 0), k = m.S.TW * 0.32; const X1 = m.x + a[0], Y1 = m.y + a[1], X2 = m.x + b[0], Y2 = m.y + b[1], g = Math.atan2(Y2 - Y1, X2 - X1); c.save(); c.translate(X2, Y2); c.rotate(g); c.beginPath(); for (const p of [[0, 0], [-k * 1.4, -k], [-k * 1.4, -k * 0.4], [-k * 3, -k * 0.4], [-k * 3, k * 0.4], [-k * 1.4, k * 0.4], [-k * 1.4, k]]) c.lineTo(p[0], p[1]); c.closePath(); c.fillStyle = "#ff8a7d"; c.fill(); c.strokeStyle = "#0a0f26"; c.lineWidth = 2; c.stroke(); c.restore(); }

// ---------- the clan table ----------
const SLOTS = [["walk", "Walking", C.POINTS.walk], ["nights", "Nights", C.POINTS.nights], ["raids", "Raids", C.POINTS.raids]];
const slotBar = (r) => `<div class="slots" aria-hidden="true">${SLOTS.map(([k, , max]) => `<span class="s-${k}" style="flex:${max}"><i style="width:${clamp((r[k] / max) * 100, 0, 100)}%"></i></span>`).join("")}</div>`;
function tableCard() {
  const D = X.D, me = X.io.me(), old = X.week === "last" && D.lastWeek, rows = old ? D.lastWeek.rows : D.table; if (rows.length < 2) return "";
  const last = rows.filter((r) => r.place).at(-1), mine = rows.find((r) => r.id === me), S = D.season;
  return `<section class="ccard clan"><header><h2>Clan table</h2><span class="side">${old && !D.lastWeek.open ? "Final" : "Closes Monday noon"}</span></header>
    ${D.lastWeek ? `<div class="switchy"><button data-camp="week" data-v="this" aria-pressed="${!old}">This week</button><button data-camp="week" data-v="last" aria-pressed="${!!old}">Last week</button></div>` : ""}
    <p class="slotkey">${SLOTS.map(([k, l, m]) => `<span><i class="s-${k}"></i>${l} ${m}</span>`).join("")}</p>
    <table><thead class="sr"><tr><th>Place</th><th>Name</th>${SLOTS.map(([, l, m]) => `<th>${l}, out of ${m}</th>`).join("")}<th>Total</th></tr></thead><tbody>
    ${rows.map((r) => `<tr class="${r.id === me ? "you" : ""}" data-camp="mate" data-id="${r.id}"><td class="place">${r.place === 1 && r.total > 0 ? X.io.ic("crown") + '<span class="sr">1</span>' : r.place ?? "–"}</td>
      <td class="who"><button data-camp="mate" data-id="${r.id}">${X.io.face(r.id, 34)}<span>${esc(r.id === me ? "You" : r.name)}</span></button>${hqOf(r.id) ? pic("hq", hqOf(r.id)) : ""}${old && !D.lastWeek.open && last && r.id === last.id && r.total < rows[0].total ? '<em class="crate">Salvage crate, +40</em>' : ""}${slotBar(r)}</td>
      ${SLOTS.map(([k]) => `<td class="n n-${k}">${r.fresh ? "" : Math.round(r[k])}</td>`).join("")}<td class="tot">${r.fresh ? '<small>New</small>' : Math.round(r.total)}</td></tr>`).join("")}</tbody></table>
    ${mine ? `<p class="note">Your usual day is ${fmt(mine.base)} steps. Walking points come from your best five days against that, so it's a fair fight with anyone.</p>` : ""}
    ${S ? `<p class="note">Season ${S.n}, week ${S.week} of ${S.of}.${S.rows[0] ? ` ${S.rows[0].id === me ? "You're" : `${esc(S.rows[0].name)}'s`} ahead on ${Math.round(S.rows[0].total)}.` : ""}${S.trophies.length ? ` Trophies: ${S.trophies.map((t) => `${esc(t.name)} (season ${t.season})`).join(", ")}.` : ""}</p>` : ""}</section>`;
}

// ---------- raids ----------
function raidCard() {
  const D = X.D;
  return `<section class="ccard"><header><h2>Raids</h2><span class="side">${D.left ? `${D.left} left this week` : "More on Monday"}</span></header>
    <p>Send a crew at a copy of someone's camp. They lose nothing. You get points.</p>
    <div class="raidrow">${D.targets.map((t, i) => { const r = D.raids.find((x) => x.target === t.id); return `<button class="foe" data-camp="${r ? "again" : "scout"}" data-id="${esc(t.id)}" ${!r && !D.left ? "disabled" : ""}><canvas data-foe="${i}" aria-hidden="true"></canvas><b>${esc(t.name)}</b><small>HQ level ${t.camp.hq}</small>${r ? stars(r.stars) : `<span class="go">${D.left ? "Have a look" : "Next week"}</span>`}</button>`; }).join("")}</div></section>`;
}
function raidedCard() {
  const L = X.D.raided; if (!L.length) return "";
  return `<section class="ccard"><header><h2>Who's been round</h2></header><ul class="visits">${L.map((r, i) => `<li><span>${stars(r.stars)}<b>${esc(r.by)}</b> ${raidWords(r)}</span><button class="btn xs" data-camp="visit" data-i="${i}">Watch</button></li>`).join("")}</ul><p class="note">Only copies of your camp get hurt. Handy for spotting the weak side.</p></section>`;
}
const HOW = () => [["wall", 1, "Steps are money", `50 steps is 1 Effort up to 5,000 a day, then it slows, and stops at 20,000. That's ${C.pay(5000)} for 5,000 and ${C.pay(10000)} for 10,000.`],
  ["tower", 1, "Build when you like", "Put things down, upgrade them, move them for free. The HQ's level decides what's allowed."],
  ["z:walker", 1, "The horde comes at ten", "Everyone in the squad gets the same night, matched to their own camp. It happens without you. Repairs are free."],
  ["z:runner", 1, "Three raids a week", "One each, whenever suits. You attack a copy, so nobody loses anything."],
  ["hq", 3, "One table for the squad", "Out of 100: walking 60, nights 25, raids 15. Walking is measured against your own usual."]];
const howRows = () => HOW().map(([p, l, t, d]) => `<div class="howrow">${pic(p, l)}<div><b>${t}</b><p>${d}</p></div></div>`).join("");
const howCard = () => `<details class="ccard how-camp"><summary>How it works</summary>${howRows()}<p class="note">Your class helps too: ${esc(C.PERKS[X.D.cls]?.what || "")}. Link your scroll time, stay inside the budget, and tonight's horde is a tenth smaller. Gear from the shop makes your walker hit harder.</p></details>`;
function intro() {
  const el = open("intro", "What's changed", `<div class="cscroll"><div class="sign big">The Taxman's gone.<br>Something else turned up.</div>
    <p class="lead">You've got a camp now. Build it from your steps, and see if it's still there in the morning.</p>${howRows()}
    <p class="note">You keep your level, gear, skins and chat. Gear from before is yours to wear but can't be sold. Your Efforts came with you, up to ${fmt(C.CARRY_MAX)}, plus ${C.START_EFFORTS} to get started.</p></div>
    <div class="cfoot"><button class="btn gold block xl" data-camp="introed">Show me my camp</button></div>`, { step: () => { X.io.store.set("campIntro", 1); return false; } });
  icons(el);
}

// ---------- build ----------
let B = null;
function build(at) {
  const D = X.D; B = { sel: null, tool: null, moving: null, g: [], px: 0, py: 0, big: true, undo: [], cur: null, view: "cards", ptr: new Map(), drop: null };
  const el = open("build", "Build", `${topBar(`<span class="purse" aria-live="polite"></span>`, `<button class="cbtn wide" data-camp="list">List</button><button class="cbtn" data-camp="zoom" aria-label="Zoom out"></button><button class="cbtn wide" data-camp="undo" disabled>Undo</button>`)}
    <div class="cstage"><canvas tabindex="0" role="application" aria-label="Camp grid, 11 by 11. Arrow keys move a square, Enter picks it, Escape cancels."></canvas><p class="hint" hidden></p><p class="sr" aria-live="polite" data-say></p></div><div class="shelf"></div>`,
    { step: () => { if (B.tool || B.moving != null || B.sel != null || B.view === "list") { idle(); return true; } return false; }, stop: () => { cancelAnimationFrame(B?.raf); removeEventListener("resize", drawBuild); } });
  const cv = $("canvas", el);
  for (const [k, f] of Object.entries({ pointerdown: pDown, pointermove: pMove, pointerup: pUp, pointercancel: pUp })) cv.addEventListener(k, f);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); B.px -= e.deltaX; B.py -= e.deltaY; drawBuild(); }, { passive: false }); cv.addEventListener("keydown", keys); addEventListener("resize", drawBuild);
  if (at != null) B.sel = at;
  hero(X.io.me()); shelf(); drawBuild(); flicker();
}
const inBuild = () => X.full?.kind === "build", bEl = (s) => $(s, X.full?.el), camp = () => X.D.camp, byId = (i) => camp().b.find((b) => b.i === i), at = (x, y) => camp().b.find((b) => b.x === x && b.y === y && b.i !== B.moving);
function flicker() { if (!inBuild() || still()) return; let last = 0; const f = (t) => { if (!inBuild()) return; if (t - last > (B.drop ? 15 : 170)) { last = t; drawBuild(); } B.raf = requestAnimationFrame(f); }; B.raf = requestAnimationFrame(f); }
const stageB = () => { const cv = bEl("canvas"), w = cv.clientWidth, h = cv.clientHeight, S = A.get(B.big ? 48 : fitTW(w, h)); return { S, w, h }; };
function origin({ S, w, h }) { const mx = Math.max(0, (S.wide - w) / 2 + S.TW), my = Math.max(0, (S.high - h) / 2 + S.TH * 2.4); B.px = B.big ? clamp(B.px, -mx, mx) : 0; B.py = B.big ? clamp(B.py, -my, my) : 0; return [Math.round(w / 2 + B.px), Math.round(h / 2 - S.high / 2 + S.TH * 0.5 + B.py)]; }
const rangeOf = (b) => { const r = C.TYPES[b.t].range; return r ? { x: b.x, y: b.y, r: r / 10 } : null; };
const free = (x, y) => C.canStand(x, y) && !at(x, y);
function drawBuild() {
  if (!inBuild()) return; const cv = bEl("canvas"), [c, w, h] = size(cv); if (!w) return; const st = stageB(), S = st.S, [x, y] = origin(st), mv = B.moving != null ? byId(B.moving) : null, kind = B.tool || mv?.t, sel = B.sel != null ? byId(B.sel) : null;
  const squares = [];
  if (kind) { for (let v = 0; v < C.N; v++) for (let u = 0; u < C.N; u++) if (!C.canStand(u, v)) squares.push({ x: u, y: v, no: "rgba(10,15,38,.35)" }); else if (free(u, v)) squares.push({ x: u, y: v, fill: "rgba(127,217,154,.13)" });
    for (const [u, v] of B.g) squares.push(free(u, v) ? { x: u, y: v, fill: "rgba(127,217,154,.35)", edge: "#7fd99a" } : { x: u, y: v, fill: "rgba(255,138,125,.3)", edge: "#ff8a7d", no: "#ff8a7d" }); }
  if (sel) for (const i of B.run || [sel.i]) { const b = byId(i); if (b) squares.push({ x: b.x, y: b.y, fill: "rgba(255,158,74,.28)", edge: "#ff9e4a" }); }
  if (B.cur) squares.push({ x: B.cur[0], y: B.cur[1], edge: "#f4e9d2" });
  let k = 0; if (B.drop) { k = 1 - (performance.now() - B.drop.at) / 180; if (k <= 0) { B.drop = null; k = 0; } }
  const list = camp().b.filter((b) => b.i !== B.moving).map((b) => (B.drop?.ids.has(b.i) ? { ...b, lift: 8 * k * k } : b)).concat(B.g.map(([u, v]) => ({ t: kind, l: mv?.l || 1, x: u, y: v, ghost: true, lift: B.lift ? 6 : 0 })));
  S.draw(c, { B: list, mode: modeNow() === "night" ? "night" : modeNow(), x, y, squares, ring: B.g[0] && kind !== "wall" ? rangeOf({ t: kind, x: B.g[0][0], y: B.g[0][1] }) : sel ? rangeOf(sel) : null, see: sel || (B.g[0] && kind !== "wall" ? { x: B.g[0][0], y: B.g[0][1] } : null), time: still() ? 0 : performance.now(), hero: hero(X.io.me()) });
}
function idle(view = "cards") { Object.assign(B, { tool: null, moving: null, g: [], sel: null, run: null, selling: false, view }); shelf(); drawBuild(); }
function shelf() {
  if (!inBuild()) return; const el = bEl(".shelf"), D = X.D, W = D.wallet, keep = $(".cards", el)?.scrollLeft ?? B.scroll ?? 0;
  bEl(".purse").innerHTML = coin(W); const un = bEl("[data-camp=undo]"); un.disabled = !B.undo.length || B.busy;
  const z = bEl("[data-camp=zoom]"); z.innerHTML = X.io.ic(B.big ? "minus" : "plus"); z.setAttribute("aria-label", B.big ? "See the whole camp" : "Zoom in"); bEl("[data-camp=list]").setAttribute("aria-pressed", B.view === "list");
  const hint = bEl(".hint"); hint.hidden = !(B.tool === "wall"); hint.textContent = "Drag to paint a wall. Two fingers to move around.";
  let html;
  if (B.moving != null) { const ok = B.g.length && free(...B.g[0]); html = `<div class="placing"><p>Tap where you want it.</p><div><button class="btn" data-camp="cancel">Cancel</button><button class="btn gold" data-camp="place" ${ok ? "" : "disabled"}>Move it here</button></div></div>`; }
  else if (B.tool) { const T = C.TYPES[B.tool], n = B.g.length, sum = n * T.cost, bad = B.g.some(([x, y]) => !free(x, y)), short = sum - W, room = C.maxOf(B.tool, D.camp.hq) - C.count(D.camp, B.tool);
    html = `<div class="placing"><p>${bad ? "Something's in the way." : short > 0 ? `${fmt(short)} short.` : B.tool === "wall" ? (n ? `${n} of the ${room} you've got left.` : "Paint where the wall goes.") : esc(T.what)}</p><div><button class="btn" data-camp="cancel">Cancel</button><button class="btn gold" data-camp="place" ${!n || bad || short > 0 ? "disabled" : ""}>${B.tool === "wall" && n ? `Place ${n} for ` : "Place for "}${fmt(sum || T.cost)}</button></div></div>`; }
  else if (B.sel != null && byId(B.sel)) html = info(byId(B.sel));
  else if (B.view === "list") html = `<div class="biglist"><h2>Everything in camp</h2><ul>${D.camp.b.slice().sort((a, b) => C.ORDER.indexOf(a.t) - C.ORDER.indexOf(b.t) || b.l - a.l).map((b) => `<li><button data-camp="pick" data-i="${b.i}"><b>${nameOf(b)}</b> level ${b.l}<span>row ${b.y}, column ${b.x}</span></button></li>`).join("")}</ul></div>`;
  else html = `<div class="cards">${card("hq")}${C.ORDER.map(card).join("")}</div>`;
  el.innerHTML = html; const row = $(".cards", el); if (row) { row.scrollLeft = keep; row.onscroll = () => { B.scroll = row.scrollLeft; }; } icons(el);
}
function card(t) {
  const D = X.D, hq = D.camp.hq;
  if (t === "hq") { const top = hq >= C.HQ_MAX, c = C.upCost("hq", hq); return `<button class="bcard hq" data-camp="pick" data-i="0">${pic("hq", hq)}<b>HQ</b><small>Level ${hq}</small><span class="price ${!top && c > D.wallet ? "short" : ""}">${top ? "Maxed" : c > D.wallet ? `${fmt(c - D.wallet)} short` : coin(c)}</span></button>`; }
  const T = C.TYPES[t], max = C.maxOf(t, hq), n = C.count(D.camp, t), from = T.max.findIndex((m) => m > 0) + 1, full = n >= max, poor = T.cost > D.wallet;
  return `<button class="bcard ${max ? "" : "locked"}" data-camp="tool" data-t="${t}" ${!max || full || poor ? 'aria-disabled="true"' : ""}>${pic(t, 1)}<b>${T.name}</b><small>${max ? `${n} of ${max}` : `HQ level ${from}`}</small><span class="price ${max && !full && poor ? "short" : ""}">${!max ? "Locked" : full ? "All built" : poor ? `${T.cost - D.wallet} short` : coin(T.cost)}</span></button>`;
}
// Walls touching this one, at the same level.
function runOf(b) { const out = [b], seen = new Set([b.i]); for (let k = 0; k < out.length; k++) for (const q of camp().b) if (q.t === "wall" && q.l === b.l && !seen.has(q.i) && Math.abs(q.x - out[k].x) + Math.abs(q.y - out[k].y) === 1) { seen.add(q.i); out.push(q); } return out.map((q) => q.i); }
const LV = [0, 100, 128, 164, 210, 268, 344, 440, 563];
function info(b) {
  const D = X.D, T = C.TYPES[b.t], hq = b.t === "hq", top = b.l >= C.HQ_MAX, cap = !hq && b.l >= D.camp.hq, cost = top ? 0 : C.upCost(b.t, b.l), short = cost - D.wallet, run = b.t === "wall" ? runOf(b) : [b.i];
  const pips = `<span class="pips" role="img" aria-label="Level ${b.l} of ${C.HQ_MAX}">${Array.from({ length: C.HQ_MAX }, (_, i) => `<i class="${i < b.l ? "on" : ""}"></i>`).join("")}</span>`;
  const grow = hq ? (top ? "" : `Level ${b.l + 1} allows ${C.ORDER.map((t) => [t, C.maxOf(t, b.l + 1) - C.maxOf(t, b.l)]).filter(([, n]) => n > 0).map(([t, n]) => `${n} more ${C.TYPES[t].name.toLowerCase()}${n > 1 ? "s" : ""}`).join(", ")}, and upgrades to level ${b.l + 1}.`)
    : top ? "As good as it gets." : cap ? "Upgrade the HQ to take this further." : b.t === "plot" ? `Grows ${C.plotPay(b.l)} a night. Next level grows ${C.plotPay(b.l + 1)}.` : `Next level is ${Math.round((LV[b.l + 1] / LV[b.l] - 1) * 100)}% stronger.`;
  const many = run.length > 1 && !cap && !top ? Math.min(run.length, Math.floor(D.wallet / cost)) : 0; B.run = B.whole ? run : null;
  return `<div class="binfo"><div class="bhead">${pic(b.t, b.l)}<div><h2>${T.name}</h2>${pips}</div><button class="cbtn" data-camp="cancel" aria-label="Close">${X.io.ic("close")}</button></div><p>${T.what}</p><p class="next">${grow}</p>
    <div class="bacts">${top || cap ? "" : `<button class="btn gold" data-camp="up" ${short > 0 ? "disabled" : ""}>${short > 0 ? `${fmt(short)} short` : `Upgrade for ${fmt(cost)}`}</button>`}${many > 1 ? `<button class="btn" data-camp="uprun" data-n="${many}">${many === run.length ? `All ${many}` : `${many} of ${run.length}`} for ${fmt(many * cost)}</button>` : ""}
    ${hq ? "" : `<button class="btn" data-camp="move">Move</button><button class="btn ${B.selling ? "red" : ""}" data-camp="sell">${B.selling ? `Sure? +${fmt(Math.floor((C.spentOn(b) * C.SELL) / 100))}` : "Sell"}</button>`}</div></div>`;
}
const say = (t) => { const el = bEl("[data-say]"); if (el) el.textContent = t; };
function tool(t) {
  const D = X.D, T = C.TYPES[t], max = C.maxOf(t, D.camp.hq);
  if (!max) return X.io.toast(`${T.name} needs a level ${T.max.findIndex((m) => m > 0) + 1} HQ`);
  if (C.count(D.camp, t) >= max) return X.io.toast(D.camp.hq < C.HQ_MAX ? "You've built all of those. A bigger HQ allows more" : "You've built all of those");
  if (T.cost > D.wallet) return X.io.toast(`${T.cost - D.wallet} Efforts short. Time for a walk`);
  Object.assign(B, { tool: t, sel: null, run: null, moving: null, view: "cards", g: t === "wall" ? [] : [nearestFree()] }); play("tap"); shelf(); drawBuild();
}
// The free square closest to the middle of what's on screen.
function nearestFree() { const st = stageB(), o = origin(st), m = st.S.pick(st.w / 2, st.h / 2, ...o); let best = null, d = 1e9; for (let y = 1; y < C.N - 1; y++) for (let x = 1; x < C.N - 1; x++) if (free(x, y)) { const q = (x - m[0]) ** 2 + (y - m[1]) ** 2; if (q < d) { d = q; best = [x, y]; } } return best || [1, 1]; }
async function act(action, done) {
  const me = B, el = X.full?.el, who = X.io.token(); if (!me || me.busy) return; const r = C.act(camp(), action); if (r.error) { X.io.toast(r.error); return; } if (r.cost > X.D.wallet) { X.io.toast("Not enough Efforts yet"); return; }
  me.busy = true; X.seq++; const before = camp(), here = () => X.full?.el === el;
  for (const b of $$(".shelf .btn", el)) b.disabled = true; bEl("[data-camp=undo]").disabled = true; // so you can see it's going through
  try {
    const R = await call("camp_act", { v: before.v, action }); if (who !== X.io.token() || !X.D) return;
    me.busy = false; me.doneAt = performance.now(); X.seq++; X.D.camp = R.camp; X.D.wallet = R.wallet; X.io.wallet(R.wallet); if (!here()) { redraw(); return; } // you've gone somewhere else meanwhile
    const fresh = R.camp.b.filter((b) => !before.b.some((q) => q.i === b.i && q.x === b.x && q.y === b.y)); if (fresh.length && !still()) B.drop = { ids: new Set(fresh.map((b) => b.i)), at: performance.now() };
    done?.(R, before); say(r.note);
  } catch (e) { me.busy = false; X.seq++; if (who !== X.io.token()) return; X.io.toast(e.message); await load(); if (here() && /another phone/.test(e.message)) idle(); }
  if (X.again) { X.again = false; load(); }
  if (here()) { shelf(); drawBuild(); if (!el.contains(document.activeElement)) $("canvas", el).focus({ preventScroll: true }); }
}
function place() {
  if (B.moving != null) { const b = byId(B.moving), was = { i: b.i, x: b.x, y: b.y }, [x, y] = B.g[0]; return act({ do: "move", moves: [{ i: b.i, x, y }] }, () => { B.undo.push(was); B.sel = B.moving; B.moving = null; B.g = []; play("tap"); }); }
  if (!B.g.length) return; act({ do: "build", t: B.tool, at: B.g }, () => { play("buy"); idle(); });
}
const upgrade = (ids) => { const b = byId(B.sel); act(b.t === "hq" ? { do: "hq" } : { do: "upgrade", ids }, (R) => { play(b.t === "hq" ? "levelup" : "buy"); if (b.t === "hq") X.io.toast(`HQ level ${R.camp.hq}. More to build now`); B.drop = still() ? null : { ids: new Set(b.t === "hq" ? [0] : ids), at: performance.now() }; }); };
const undo = () => { const m = B.undo.pop(); if (m) act({ do: "move", moves: [m] }, () => play("tap")); };

// Fingers: one pans (or paints a wall, or drags the thing you're placing), two pan and pinch, a tap picks.
const spot = (e) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const under = (p, lift = 0) => { const st = stageB(); return st.S.pick(p[0], p[1] - lift, ...origin(st)); };
function hit(p) {
  const st = stageB(), [ox, oy] = origin(st), S = st.S;
  for (const b of camp().b.slice().sort((a, q) => q.x + q.y - a.x - a.y)) { if (A.TALL[b.t] < 0.9) continue; const c = S.pt(b.x + 0.5, b.y + 0.5), dx = p[0] - ox - c[0], dy = p[1] - oy - c[1]; if (Math.abs(dx) < S.TW * 0.27 && dy < S.TH * 0.2 && dy > -A.TALL[b.t] * S.TH) return b; }
  const [x, y] = S.pick(p[0], p[1], ox, oy); return at(x, y) || null;
}
const paint = (q) => { const [x, y] = q; if (!C.canStand(x, y)) return; const i = B.g.findIndex((g) => g[0] === x && g[1] === y); if (B.rub) { if (i >= 0) B.g.splice(i, 1); else return; } else { if (i >= 0 || !free(x, y) || B.g.length >= C.maxOf("wall", camp().hq) - C.count(camp(), "wall")) return; B.g.push([x, y]); } shelf(); drawBuild(); };
function pDown(e) {
  if (B.busy) return; const p = spot(e); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a made-up event */ } B.ptr.set(e.pointerId, p); B.cur = null;
  if (B.ptr.size === 2) { const [a, b] = [...B.ptr.values()]; B.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; if (B.act?.k === "paint" && B.act.n < 2) B.g = B.act.was; B.act = null; shelf(); return; }
  const near = B.g[0] && !(B.tool === "wall") && (() => { const st = stageB(), [ox, oy] = origin(st), c = st.S.pt(B.g[0][0] + 0.5, B.g[0][1] + 0.5); return Math.hypot(p[0] - ox - c[0], p[1] - oy - c[1] + st.S.TH * 0.5) < 44; })();
  if (B.tool === "wall") { const q = under(p); B.rub = B.g.some((g) => g[0] === q[0] && g[1] === q[1]); B.act = { k: "paint", p, was: B.g.slice(), n: 0, last: q }; paint(q); }
  else B.act = { k: near ? "drag" : "pan", p, from: p, px: B.px, py: B.py, moved: false, lift: e.pointerType === "touch" ? 40 : 0 };
}
function pMove(e) {
  if (!B.ptr.has(e.pointerId)) return; const p = spot(e); B.ptr.set(e.pointerId, p);
  if (B.pinch && B.ptr.size === 2) { const [a, b] = [...B.ptr.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(a[0] - b[0], a[1] - b[1]); B.px += m[0] - B.pinch.m[0]; B.py += m[1] - B.pinch.m[1]; B.pinch.m = m; if (d / B.pinch.d > 1.25 && !B.big) { zoom(m); B.pinch.d = d; } else if (d / B.pinch.d < 0.8 && B.big) { zoom(); B.pinch.d = d; } drawBuild(); return; }
  const a = B.act; if (!a) return;
  if (a.k === "paint") { const q = under(p); // fill in squares a quick finger skipped
    let [x, y] = a.last; while (x !== q[0] || y !== q[1]) { if (Math.abs(q[0] - x) >= Math.abs(q[1] - y)) x += Math.sign(q[0] - x); else y += Math.sign(q[1] - y); a.n++; paint([x, y]); } a.last = q; return; }
  if (!a.moved && Math.hypot(p[0] - a.from[0], p[1] - a.from[1]) < 8) return; a.moved = true;
  if (a.k === "pan") { B.px = a.px + p[0] - a.from[0]; B.py = a.py + p[1] - a.from[1]; drawBuild(); }
  else { const q = under(p, a.lift); q[0] = clamp(q[0], 1, C.N - 2); q[1] = clamp(q[1], 1, C.N - 2); B.lift = true; if (q[0] !== B.g[0][0] || q[1] !== B.g[0][1]) { B.g = [q]; shelf(); } drawBuild(); }
}
function pUp(e) {
  const p = B.ptr.get(e.pointerId); B.ptr.delete(e.pointerId); if (B.ptr.size < 2) B.pinch = null; const a = B.act; B.act = null; B.lift = false; if (!a || e.type === "pointercancel") return drawBuild();
  if (a.k !== "paint" && !a.moved) tap(p); drawBuild();
}
function zoom(p) { if (!B.big && p) { const [x, y] = under(p), S = A.get(48), c = S.pt(x + 0.5, y + 0.5); B.big = true; B.px = -c[0]; B.py = S.high / 2 - c[1]; } else B.big = !B.big; shelf(); drawBuild(); }
function tap(p) {
  if (B.tool || B.moving != null) { const q = under(p); if (C.canStand(...q)) { B.g = [q]; shelf(); say(free(...q) ? "Free" : "Something's there"); } return; }
  if (!B.big) return zoom(p);
  const b = hit(p); if (b) select(b.i); else if (B.sel != null) idle();
}
function select(i) { Object.assign(B, { sel: i, run: null, whole: false, selling: false, view: "cards", tool: null, moving: null, g: [] }); play("tap"); shelf(); drawBuild(); const b = byId(i); say(`${nameOf(b)}, level ${b.l}`); }
function keys(e) {
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (d) { e.preventDefault(); const c = B.cur || B.g[0] || [C.MID, C.MID]; B.cur = [clamp(c[0] + d[0], 1, C.N - 2), clamp(c[1] + d[1], 1, C.N - 2)]; if ((B.tool && B.tool !== "wall") || B.moving != null) { B.g = [B.cur]; shelf(); } const S = A.get(48), q = S.pt(B.cur[0] + 0.5, B.cur[1] + 0.5); if (B.big) { B.px = -q[0]; B.py = S.high / 2 - q[1]; } const b = at(...B.cur); say(`Row ${B.cur[1]}, column ${B.cur[0]}: ${b ? `${nameOf(b)}, level ${b.l}` : "free"}`); drawBuild(); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!B.cur) return; if (B.tool === "wall") { B.rub = B.g.some((g) => g[0] === B.cur[0] && g[1] === B.cur[1]); paint(B.cur); } else if (B.tool || B.moving != null) { const b = bEl("[data-camp=place]"); if (b && !b.disabled) place(); else X.io.toast("It can't go there"); } else { const b = at(...B.cur); if (b) { select(b.i); bEl(".shelf button")?.focus(); } } }
}

// ---------- replay ----------
// The battle again, from the same seed. 2 seconds of nightfall, 15 of fighting however long it really took, 3 of dawn.
const INTRO = 2, FIGHT = 15, OUTRO = 3, ALL = INTRO + FIGHT + OUTRO;
function study(o) {
  const S = C.start(o), falls = []; while (!S.over) { C.step(S); for (const f of S.fx) if (f.k === "fall") { const b = S.B.find((q) => q.i === f.b); falls.push({ t: S.t, b }); } }
  const inner = falls.filter((f) => f.b.t !== "wall"), worst = falls.find((f) => f.b.t === "hq") || inner[0] || falls[0] || null;
  return { T: S.t, falls, worst, first: falls[0] || null, res: C.result(S) };
}
const sideOf = (b) => { const dx = b.x - C.MID, dy = b.y - C.MID; return COMPASS[Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0]; };
function replay(o, { title, who, end, raider }) {
  if ((o.ver || 1) !== C.VER) { X.io.toast("The rules have changed since that one, so it can't be played back"); end.done?.(); redraw(); return; }
  const Q = study(o), calm = still(), R = { o, Q, p: 0, speed: 1, S: null, Z: [], shots: [], die: new Map(), hurt: new Map(), z: 1, on: true, over: false, sign: "" }, rate = Q.T / FIGHT, pos = (t) => INTRO + t / rate;
  const arrive = raider ? `${Q.res.zombies} raiders go in ${cameFrom(o)}` : `${s_(Q.res.zombies, "zombie")} turned up ${cameFrom(o)}`;
  const stills = calm ? [[0.4, `${arrive}.`], Q.first && [pos(Q.first.t), `First to go: the ${nameOf(Q.first.b).toLowerCase()} on the ${sideOf(Q.first.b)} side.`], Q.worst && Q.worst !== Q.first && [pos(Q.worst.t), `Then the ${nameOf(Q.worst.b).toLowerCase()} went.`], [INTRO + FIGHT - 0.6, `${Q.res.beaten} of them down by the end.`], [ALL, "Morning."]].filter(Boolean) : null;
  const el = open("replay", title, `${topBar(esc(title), calm ? "" : `<button class="cbtn wide" data-camp="speed" aria-label="Speed">1×</button>`)}
    <div class="cstage"><canvas aria-hidden="true"></canvas><div class="sign over off" aria-live="polite"></div></div>
    <div class="deck"><div class="scrub"><input type="range" min="0" max="${ALL}" step="0.1" value="0" aria-label="How far through the night">${Q.falls.filter((f) => f.b.t !== "wall").concat(Q.first ? [Q.first] : []).map((f) => `<i class="${f.b.t === "hq" ? "big" : ""}" style="left:${(pos(f.t) / ALL) * 100}%"></i>`).join("")}</div>
    ${calm ? `<div class="bacts"><button class="btn" data-camp="still" data-d="-1">Back</button><button class="btn gold" data-camp="still" data-d="1">Next</button></div>` : `<button class="btn block" data-camp="skip">Skip to the end</button>`}</div>`, { stop: () => { cancelAnimationFrame(R.raf); removeEventListener("resize", turn); off.width = off.height = 0; } });
  const cv = $("canvas", el), off = document.createElement("canvas"), bar = $("input", el), sign = $(".sign", el);
  const turn = () => { if (R.over || calm) paintBattle(0); }; addEventListener("resize", turn);
  const reset = () => { R.S = C.start(o); R.Z = R.S.Z.map((z) => ({ x: z.x, y: z.y, flip: z.x - z.y > 0, jx: ((z.i * 37) % 11 - 5) / 17, jy: ((z.i * 53) % 11 - 5) / 17 })); R.shots = []; R.die.clear(); R.hurt.clear(); };
  // Run the battle on to a tick. quiet: jumping, so nothing flies about.
  function to(t, quiet) {
    if (!R.S || t < R.S.t - 1) { reset(); quiet = true; }
    while (R.S.t < t && !R.S.over) { C.step(R.S); if (R.S.t < t - 6) { continue; } if (!quiet) for (const f of R.S.fx) fx(f); }
    if (quiet) { R.S.Z.forEach((z, i) => { R.Z[i].x = z.x; R.Z[i].y = z.y; }); R.die.clear(); R.shots = []; R.hurt.clear(); }
  }
  function fx(f) {
    const b = f.b != null ? R.S.B.find((q) => q.i === f.b) : null, v = f.z != null ? R.Z[f.z] : null;
    if (f.k === "down") R.die.set(f.z, 0);
    else if (f.k === "shot" || f.k === "hero") { const q = b || R.S.hq; if (R.shots.length < 40) R.shots.push({ a: [q.x + 0.5, q.y + 0.5, f.k === "hero" ? 1.9 : 1.15], b: [v.x + 0.5, v.y + 0.5, 0.45], k: 0, hero: f.k === "hero" }); }
    else if (f.k === "bite") { const h = R.hurt.get(b.i); if (!h) R.hurt.set(b.i, { age: 0, flash: 1, wait: 0.8 }); else { h.age = 0; if (h.wait <= 0) { h.flash = 1; h.wait = 0.8; } } }
    else if (f.k === "fall" && b.t !== "wall") play(b.t === "hq" ? "ko" : "hit");
  }
  const words = () => { const p = R.p; if (p >= INTRO + FIGHT) return end.sign; if (stills) return stills[R.k || 0][1]; if (p < INTRO + 1.4) return arrive; const f = Q.falls.filter((q) => q.b.t !== "wall" && pos(q.t) <= p && pos(q.t) > p - 2.2).at(-1) || (Q.first && pos(Q.first.t) <= p && pos(Q.first.t) > p - 2 ? Q.first : null); return f ? `${f === Q.first && f.b.t === "wall" ? "They're through the" : "There goes the"} ${f.b.t === "hq" ? "HQ" : nameOf(f.b).toLowerCase()}` : ""; };
  function frame(dt) {
    const fight = clamp((R.p - INTRO) * rate, 0, Q.T); to(Math.floor(fight), false);
    const S = R.S, g = Math.min(1, dt * Math.max(8, rate * 1.1));
    S.Z.forEach((z, i) => { const v = R.Z[i]; if (!z.out) return; const b = z.biting != null ? S.B.find((q) => q.i === z.biting) : null, k = b ? 1 : Math.min(1, z.mv / 1000), tx = b ? z.x + (b.x - z.x) * 0.28 : z.px + (z.x - z.px) * k, ty = b ? z.y + (b.y - z.y) * 0.28 : z.py + (z.y - z.py) * k, dx = tx - v.x, dy = ty - v.y; if (Math.abs(dx - dy) > 0.02) v.flip = dx - dy < 0; v.x += dx * g; v.y += dy * g; });
    for (const [i, a] of R.die) if (a > 0.6) R.die.delete(i); else R.die.set(i, a + dt);
    for (const s of R.shots) s.k += dt / 0.16; R.shots = R.shots.filter((s) => s.k < 1);
    for (const [i, h] of R.hurt) { h.age += dt; h.wait -= dt; h.flash = Math.max(0, h.flash - dt * 5); if (h.age > 1) R.hurt.delete(i); }
    paintBattle(dt);
  }
  function paintBattle(dt) {
    const [c, w, h] = size(cv); if (!w) return; const S = R.S, base = fitTW(w, h), far = A.get(base), now = performance.now(), step = Math.floor(now / 190);
    const BB = S.B.map((b) => { const q = R.hurt.get(b.i); return q ? { ...b, flash: q.flash, bar: b.on ? b.hp / b.max : null } : b; });
    const ZZ = []; S.Z.forEach((z, i) => { const a = R.die.get(i); if (!z.out || (!z.on && a == null)) return; const v = R.Z[i]; ZZ.push({ t: z.t, x: v.x + 0.5 + v.jx, y: v.y + 0.5 + v.jy, o: i % 4, step: calm ? i % 2 : (step + i) % 2, flip: v.flip, sash: !!o.raid, ...(a != null ? { lie: true, fade: 1 - a / 0.6 } : {}) }); });
    const wp = Q.worst && !calm ? pos(Q.worst.t) : -99, goal = R.p > wp - 1.3 && R.p < wp + 1.8 && R.p < INTRO + FIGHT ? 1.34 : 1; R.z += (goal - R.z) * Math.min(1, dt * 3.5); if (Math.abs(R.z - 1) < 0.004) R.z = 1;
    const mid = [0, far.high / 2 - far.TH * 0.5], f = R.z > 1 ? (R.z - 1) / 0.34 : 0, q = Q.worst ? far.pt(Q.worst.b.x + 0.5, Q.worst.b.y + 0.5) : mid, F = [mid[0] + (q[0] - mid[0]) * f, mid[1] + (q[1] - mid[1]) * f];
    const go = (ctx, mode) => { const opt = { B: BB, Z: ZZ, shots: R.shots, mode, time: calm ? 0 : now, hero: o.raid ? null : hero(who) }; if (R.z === 1) far.draw(ctx, { ...opt, x: Math.round(w / 2 - F[0]), y: Math.round(h / 2 - F[1]) }); else { const near = A.get(Math.round(base * 1.34)), r = near.TW / base; ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(R.z / r, R.z / r); near.draw(ctx, { ...opt, x: -F[0] * r, y: -F[1] * r }); ctx.restore(); } };
    const over = (mode, how) => { off.width = cv.width; off.height = cv.height; const x = off.getContext("2d"), d = cv.width / w; x.setTransform(d, 0, 0, d, 0, 0); go(x, mode); how(); };
    if (R.p < INTRO && !calm) { go(c, "dusk"); over("night", () => { c.globalAlpha = clamp(R.p / (INTRO * 0.8), 0, 1); c.drawImage(off, 0, 0, w, h); c.globalAlpha = 1; }); }
    else if (R.p >= INTRO + FIGHT) { const k = calm ? 1 : clamp((R.p - INTRO - FIGHT) / 1.4, 0, 1); if (k >= 1) go(c, "day"); else { go(c, "night"); over("day", () => { c.save(); c.beginPath(); c.rect(0, 0, w * k, h); c.clip(); c.clearRect(0, 0, w, h); c.drawImage(off, 0, 0, w, h); c.restore(); }); } }
    else go(c, "night");
    const t = words(); if (t !== R.sign) { R.sign = t; if (t) sign.innerHTML = painted(t); sign.classList.toggle("off", !t); }
    if (document.activeElement !== bar || !R.drag) bar.value = R.p;
  }
  function finish() { if (R.over) return; R.over = true; const d = $(".deck", el); d.innerHTML = `${end.html(Q)}<div class="bacts"><button class="btn" data-camp="rerun">Watch again</button><button class="btn gold" data-camp="back">${end.back || "Back to camp"}</button></div>`; d.classList.add("done"); end.done?.(); if (!calm) paintBattle(0); else show(); }
  function show() { R.k = R.k || 0; R.p = stills[R.k][0]; to(clamp(Math.round((R.p - INTRO) * rate), 0, Q.T), true); paintBattle(1); }
  let last = 0; const loop = (t) => { if (X.full?.el !== el) return; const dt = Math.min(0.1, last ? (t - last) / 1000 : 0.016); last = t; if (!document.hidden) { if (!R.drag) R.p = Math.min(ALL, R.p + dt * R.speed); frame(dt * R.speed); if (R.p >= ALL) return finish(); } R.raf = requestAnimationFrame(loop); };
  bar.addEventListener("input", () => { R.p = +bar.value; if (calm) { R.k = stills.reduce((a, s, i) => (Math.abs(s[0] - R.p) < Math.abs(stills[a][0] - R.p) ? i : a), 0); show(); } else { R.drag = true; to(clamp(Math.floor((R.p - INTRO) * rate), 0, Q.T), true); clearTimeout(R.let); R.let = setTimeout(() => { R.drag = false; }, 250); } });
  Object.assign(X.full, { R, again: () => replay(o, { title, who, end, raider }), skip: () => { R.p = INTRO + FIGHT; to(Q.T, true); }, speed: (b) => { R.speed = R.speed === 1 ? 2 : 1; b.textContent = R.speed + "×"; }, still: (d) => { R.k = clamp((R.k || 0) + d, 0, stills.length - 1); show(); if (R.k === stills.length - 1) finish(); } });
  reset(); if (calm) show(); else R.raf = requestAnimationFrame(loop);
}
const lostList = (Q, o) => { const n = {}; for (const i of Q.res.lost) { const b = o.camp.b.find((q) => q.i === i); n[nameOf(b)] = (n[nameOf(b)] || 0) + 1; } return Object.entries(n).map(([k, v]) => (v > 1 ? `${v} ${k.toLowerCase()}s` : k === "HQ" ? k : k.toLowerCase())).join(", "); };
const facts = (Q, o, pay) => `<ul class="facts"><li>${Q.res.beaten} of ${Q.res.zombies} stopped</li>${Q.res.lost.length ? `<li>Lost: ${lostList(Q, o)}</li>` : "<li>Nothing lost</li>"}${Q.first ? `<li>First break: ${nameOf(Q.first.b).toLowerCase()}, ${sideOf(Q.first.b)} side</li>` : ""}${pay ? `<li>Allotments paid ${pay}</li>` : ""}</ul>`;
const stood = (k) => `<div class="stoodbar"><b>${k}%</b><span>still standing</span><div><i style="width:${k}%"></i></div></div>`;
function watchNight(n, who, name) {
  const mine = who === X.io.me();
  replay(n.o, { title: `${mine ? "" : `${name}, `}${mine ? dayName(n.day) + " night" : dayName(n.day)}`, who, end: { sign: nightLine(n), back: mine ? "Back to camp" : "Done", html: (Q) => `${stood(n.kept)}${facts(Q, n.o, n.pay)}<p class="note">${mine ? "It's all been repaired, free." : ""}</p>`, done: () => { if (mine && !n.seen_at) { n.seen_at = new Date().toISOString(); call("camp_seen", { day: n.day }).catch(() => {}); X.io.seen?.(); } if (mine) play(n.hq ? "coin" : "blocked"); } } });
}
const STAR = ["Half the camp", "The HQ", "Everything"];
function watchRaid(r, title, sign, back, theirs) {
  const got = [r.res.kept != null && r.stars >= 1 && (100 - (r.res.hq ? r.res.kept : r.res.kept * 2)) >= 49, !r.res.hq, r.stars === 3];
  replay(r.o, { title, raider: true, end: { sign, back, html: (Q) => `<ul class="wins">${STAR.map((s, i) => `<li class="${got[i] ? "on" : ""}"><i></i>${s}<span class="sr">${got[i] ? ": yes" : ": no"}</span></li>`).join("")}</ul><p class="note">${Q.res.zombies - Q.res.beaten} of ${theirs ? "their" : "your"} ${Q.res.zombies} made it to morning.${Q.first ? ` First break: ${nameOf(Q.first.b).toLowerCase()}, ${sideOf(Q.first.b)} side.` : ""}</p>`, done: () => play(r.stars ? "coin" : "blocked") } });
}

// ---------- setting up a raid ----------
let K = null;
function scout(id) {
  const t = X.D.targets.find((q) => q.id === id); if (!t) return; K = { t, side: null, packs: [] };
  const el = open("scout", `Raid ${t.name}`, `${topBar(esc(t.name), `<span class="lv">HQ level ${t.camp.hq}</span>`)}<div class="cstage"><canvas role="img" aria-label="Their camp: ${C.ORDER.map((k) => [k, C.count(t.camp, k)]).filter(([, n]) => n).map(([k, n]) => s_(n, C.TYPES[k].name.toLowerCase())).join(", ")}"></canvas>${[0, 1, 2, 3].map((s) => `<button class="from" data-camp="side" data-s="${s}" aria-pressed="false" aria-label="From the ${COMPASS[s]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h9V4l9 8-9 8v-5H3z"/></svg></button>`).join("")}</div><div class="shelf crew"></div>`, { stop: () => removeEventListener("resize", drawScout) });
  addEventListener("resize", drawScout); drawScout(); crew(); icons(el);
}
function drawScout() {
  if (X.full?.kind !== "scout") return; const el = X.full.el, cv = $("canvas", el), m = whole(cv, K.t.camp, { mode: "night", time: 0 }); if (!m) return;
  for (const b of $$(".from", el)) { const s = +b.dataset.s, p = edge(m.S, s, 0.2), q = edge(m.S, s, -1); b.style.left = clamp(m.x + p[0], 28, m.w - 28) + "px"; b.style.top = m.y + p[1] + "px"; b.firstElementChild.style.transform = `rotate(${Math.atan2(q[1] - p[1], q[0] - p[0])}rad)`; b.setAttribute("aria-pressed", K.side === s); }
}
function crew() {
  const el = $(".crew", X.full.el), n = (k) => K.packs.filter((p) => p === k).length, need = 3 - K.packs.length;
  el.innerHTML = `<p class="copy">This is a copy. ${K.t.made ? "Nobody" : "They"} lose${K.t.made ? "s" : ""} nothing.</p><div class="packs">${Object.entries(C.PACKS).map(([k, P]) => `<div class="pack ${n(k) ? "on" : ""}"><button data-camp="pack" data-k="${k}" ${need ? "" : 'aria-disabled="true"'} aria-label="Add ${P.name}. ${P.what} ${n(k)} picked">${pic("z:" + P.z)}<b>${P.name}</b><small>${P.what}</small></button><div class="cnt"><button data-camp="unpack" data-k="${k}" aria-label="One fewer ${P.name}" ${n(k) ? "" : "disabled"}>−</button><b>${n(k)}</b><button data-camp="pack" data-k="${k}" aria-label="One more ${P.name}" ${need ? "" : "disabled"}>+</button></div></div>`).join("")}</div>
    <button class="btn gold block xl" data-camp="go" ${need || K.side == null || K.busy ? "disabled" : ""}>${K.side == null ? "Pick a side" : need ? `Pick ${need} more` : `Send them in from the ${COMPASS[K.side]}`}</button>`;
  icons(el);
}
async function go() {
  const k = K, t = k.t, el = X.full.el, here = () => X.full?.el === el; if (k.busy) return; k.busy = true; crew();
  try { const r = await call("camp_raid", { target: t.id, v: t.v, side: k.side, packs: k.packs }); X.seq++; load(); if (!here()) return X.io.toast(`Your raid on ${t.name} is in`); watchRaid({ o: r.o, res: r.res, stars: r.res.stars }, `Raid on ${t.name}`, ["They didn't even spill the tea.", "Half of it's on the floor.", "HQ's down. Good work, all.", "Nothing left. Bit much, honestly."][r.res.stars], "Done"); }
  catch (e) {
    X.io.toast(e.message); X.seq++; await load(); k.busy = false; if (!here()) return;
    const saved = X.D?.raids.find((q) => q.target === t.id); // it went in, and only the answer got lost
    if (saved) watchRaid(saved, `Raid on ${t.name}`, `You ${raidWords(saved)}.`, "Done"); else if (/changed their camp/.test(e.message)) scout(t.id); else crew();
  }
}

// ---------- someone in the squad ----------
async function mate(id) {
  const D = X.D, me = X.io.me(), old = X.week === "last" && D.lastWeek, rows = old ? D.lastWeek.rows : D.table, a = rows.find((r) => r.id === me), b = rows.find((r) => r.id === id), self = id === me;
  const t = D.targets.find((q) => q.id === id), name = self ? "You" : b?.name || "Them", el = open("friend", name, `${topBar(esc(self ? "Your week" : name))}<div class="cscroll"><canvas class="mcv" role="img" aria-label="${self ? "Your" : esc(name) + "'s"} camp"></canvas><div class="mbody"></div></div>`);
  const line = ([k, l, max]) => `<tr><th>${l}<small>of ${max}</small></th>${(self ? [b] : [a, b]).map((r) => `<td>${r && !r.fresh ? `<b>${(Math.round(r[k] * 10) / 10).toString()}</b><div class="mini s-${k}"><i style="width:${(r[k] / max) * 100}%"></i></div>` : "–"}</td>`).join("")}</tr>`;
  const body = (n) => { if (X.full?.el !== el) return; X.full.night = n; $(".mbody", el).innerHTML = `<section class="ccard"><table class="versus"><thead><tr><th class="sr">Part</th>${self ? "<th>You</th>" : `<th>You</th><th>${esc(name)}</th>`}</tr></thead><tbody>${SLOTS.map(line).join("")}<tr class="sum"><th>Total</th>${(self ? [b] : [a, b]).map((r) => `<td><b>${r && !r.fresh ? Math.round(r.total) : "–"}</b></td>`).join("")}</tr></tbody></table>${b ? `<p class="note">${self ? "Your" : "Their"} usual day is ${fmt(b.base)} steps. ${self ? "You've" : "They've"} had ${s_(b.nightsIn, "night")} and ${s_(b.raidsIn, "raid")} ${old ? "that" : "this"} week.</p>` : ""}</section>
    ${n ? `<section class="ccard row2"><div><b>${dayName(n.day)} night</b><p>${n.kept}% stood${n.hq ? "" : ", HQ lost"}</p></div><button class="btn sm" data-camp="matenight" data-id="${id}">Watch</button></section>` : ""}${!self && t && !t.done && D.left ? `<button class="btn gold block xl" data-camp="scout" data-id="${id}">Raid a copy of it</button>` : ""}`; };
  const cv = $(".mcv", el), draw = (camp) => { cv.style.height = Math.round(fitTW(cv.clientWidth) * 11.6) + "px"; whole(cv, camp, { mode: modeNow(), hero: hero(id) }); };
  if (self) { draw(D.camp); return body(D.night); }
  if (t) draw(t.camp); body(null);
  try { const r = await call("camp_view", { id }); if (X.full?.el !== el) return; draw(r.camp); X.full.name = r.name; body(r.night); setTimeout(() => X.full?.el === el && draw(r.camp), 1200); } catch (e) { if (X.full?.el === el && !t) { cv.style.display = "none"; $(".mbody", el).insertAdjacentHTML("afterbegin", `<p class="lead">${esc(e.message)}.</p>`); } }
}

// ---------- taps ----------
function click(e) {
  const el = e.target.closest("[data-camp]"); if (!el || el.disabled) return; e.stopPropagation(); const d = el.dataset, D = X.D;
  switch (d.camp) {
    case "back": return void (X.full?.kind === "build" && X.full.step() ? 0 : shut());
    case "reload": X.err = null; return void load();
    case "introed": X.io.store.set("campIntro", 1); return void shut();
    case "build": play("tap"); return build();
    case "night": return watchNight(D.night, X.io.me());
    case "week": X.week = d.v; return redraw();
    case "mate": play("tap"); return void mate(d.id);
    case "matenight": { const n = X.full.night, nm = X.full.name; return watchNight(n, d.id, nm); }
    case "scout": play("tap"); return scout(d.id);
    case "again": { const r = D.raids.find((q) => q.target === d.id); return watchRaid(r, `Raid on ${r.target_name}`, `You ${raidWords(r)}.`, "Back to camp"); }
    case "visit": { const r = D.raided[+d.i]; return watchRaid(r, `${r.by} came round`, `${r.by} ${raidWords(r)}. Copy only.`, "Back to camp", true); }
    case "side": K.side = +d.s; play("tap"); drawScout(); return crew();
    case "pack": if (K.packs.length < 3) { K.packs.push(d.k); play("tap"); crew(); } return;
    case "unpack": { const i = K.packs.lastIndexOf(d.k); if (i >= 0) K.packs.splice(i, 1); return crew(); }
    case "go": return void go();
    case "skip": return X.full.skip(); case "speed": return X.full.speed(el); case "rerun": return X.full.again(); case "still": return X.full.still(+d.d);
    case "tool": return tool(d.t); case "cancel": return idle(); case "place": return void place(); case "undo": return undo(); case "zoom": return zoom();
    case "list": return idle(B.view === "list" ? "cards" : "list");
    case "pick": { select(+d.i); const b = byId(+d.i), S = A.get(48), q = S.pt(b.x + 0.5, b.y + 0.5); B.big = true; B.px = -q[0]; B.py = S.high / 2 - q[1]; shelf(); return drawBuild(); }
    case "up": case "uprun": if (performance.now() - (B.doneAt || -1e9) < 400) return; // a double tap buys one level, not two
      return d.camp === "up" ? upgrade([B.sel]) : upgrade(runOf(byId(B.sel)).slice(0, +d.n));
    case "move": { const b = byId(B.sel); Object.assign(B, { moving: b.i, sel: null, run: null, g: [[b.x, b.y]] }); shelf(); return drawBuild(); }
    case "sell": if (!B.selling) { B.selling = true; return shelf(); } return void act({ do: "sell", ids: [B.sel] }, () => { play("coin"); idle(); });
  }
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && X.full) { e.preventDefault(); back(); } });
// Older phones don't know "inert": keep the focus off the page behind.
document.addEventListener("focusin", (e) => { if (X.full && document.getElementById("app")?.contains(e.target)) X.full.el.focus({ preventScroll: true }); });
// Someone else is signing in on this phone: nothing of the last person's stays.
function reset() { clearInterval(X.tick); X.D = null; if (X.full) shut(); Object.assign(X, { el: null, who: null, at: 0, tried: 0, fails: 0, html: null, err: null, loading: null, again: false, week: "this" }); X.seq++; B = K = null; X.heroes.clear(); }
// Halfway through something a reload would lose.
const busy = () => { const F = X.full; return !!F && ((F.kind === "build" && !!(B.tool || B.moving != null || B.busy)) || (F.kind === "scout" && !!(K.busy || K.packs.length)) || (F.kind === "replay" && !F.R.over)); };
root.CampUI = { mount, sketch: whole, redraw, back, load, busy, reset, debug: X };
})(window);
