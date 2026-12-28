// Effort Lab: the playtest build of the new game. Everything runs on this device against bots;
// nothing here touches real players, steps or groups.
(() => {
const API = "https://nfsogyreyownlchwdnff.supabase.co/functions/v1/effort";
const G = Game, I = EffortItems;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Math.round(n).toLocaleString("en-GB");
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const today = () => new Date().toISOString().slice(0, 10);
const PER_E = () => G.RULES.effortsPerEndeavour;

// ---------- art helpers ----------
// Icons come from icons.js; if it hasn't loaded, a neutral dot keeps layouts intact.
const ic = (n) => { const s = window.Icons?.ui?.(n); return s ? s.replace("<svg", '<svg class="ic" aria-hidden="true"') : '<span class="ic" aria-hidden="true">•</span>'; };
const coin = (sz = 20) => window.Icons?.coin?.(sz) || `<i class="cdot coin" style="width:${sz}px;height:${sz}px"></i>`;
const gem = (sz = 20) => window.Icons?.gem?.(sz) || `<i class="cdot gem" style="width:${sz}px;height:${sz}px"></i>`;
const itemArt = (item) => window.Icons?.item?.(item, 64) || `<span>${item.e}</span>`;
const STAT_LOOK = { power: ["power", "#ff6a3d"], guard: ["guard", "#3a9cf0"], speed: ["speed", "#4fd67f"], brains: ["brains", "#a86bff"], luck: ["luck", "#ffc83d"] };
const ROW_ICON = { front: "shieldWall", mid: "bigSwing", back: "target" };
// Prices are whole Endeavours; rewards are counted in Efforts.
const gems = (efforts) => Math.floor(efforts / PER_E());
const priceTag = (efforts) => `<span class="price">${gem(18)}${fmt(efforts / PER_E())}</span>`;
const effortTag = (n) => `${coin(18)}${fmt(n)}`;

// ---------- saved lab state ----------
const KEY = "ef_lab";
const fresh = () => ({
  v: 3, answers: Walker.fallbackAnswers("lab-" + Math.floor(Math.random() * 1e9)), name: "You", fromApp: false,
  wallet: 1500, xp: 0, inv: {}, equipped: {}, steps: 9000, scroll: 25, debt: 0,
  bots: 3, botGear: "some", raidMin: 15, pos: null, rules: {}, history: [], shopTab: "class", tier: 1, no3d: false,
  week: 60000, botPace: "mixed",
});
let L;
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  // v2 saves carry over (same shape); anything older starts fresh but keeps tuned numbers.
  L = saved.v === 3 || saved.v === 2 ? { ...fresh(), ...saved, v: 3 } : { ...fresh(), rules: saved.rules || {} };
} catch { L = fresh(); }
// Drop equipped/owned ids that no longer exist in the catalogue.
for (const [slot, id] of Object.entries(L.equipped)) if (!G.itemById(id)) delete L.equipped[slot];
for (const id of Object.keys(L.inv)) if (!G.itemById(id)) delete L.inv[id];
L.bots = Math.min(5, Math.max(1, L.bots | 0)); // raids are a squad fight: at least one teammate
if (!Number.isFinite(L.week)) L.week = 60000;
if (!["lazy", "mixed", "keen"].includes(L.botPace)) L.botPace = "mixed";
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch { /* private mode: still works this session */ } };
G.setRules(L.rules);

const V = { tab: "camp", view: "main", tax: null, raid: null, result: null };
// lab.html?tab=shop (or raid, tune) opens straight onto that tab.
{ const t = new URLSearchParams(location.search).get("tab"); if (["camp", "daily", "raid", "shop", "tune"].includes(t)) V.tab = t; }

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

// ---------- derived ----------
const myStats = () => G.stats(L.answers);
const myClass = () => G.classOf(myStats());
const effectiveSteps = () => Math.max(0, L.steps - L.debt);
const level = () => G.levelOf(L.xp);
function addHistory(text, delta, kind = "") { L.history.unshift({ text, delta, kind, at: Date.now() }); L.history.length = Math.min(L.history.length, 12); }
// Returns how many levels were gained.
function gainXp(n) { const before = level(); L.xp += Math.max(0, Math.round(n)); return level() - before; }
// How the bots walk this week (playtest setting). Today's steps are roughly a seventh of the week.
const BOT_NAMES = ["Priya", "Tom", "Jas", "Mo", "Ellie"];
const PACE = { lazy: [52000, 38000, 30000, 24000, 45000], mixed: [95000, 62000, 48000, 28000, 80000], keen: [120000, 98000, 90000, 75000, 110000] };
const botWeek = (i) => PACE[L.botPace][i];
const squadAvgToday = () => {
  const all = [effectiveSteps(), ...BOT_NAMES.slice(0, L.bots).map((_, i) => botWeek(i) / 7)];
  return all.reduce((a, b) => a + b, 0) / all.length;
};
const weekRows = () => G.weekTable([{ id: "me", you: true, name: L.name, weekSteps: L.week }, ...BOT_NAMES.slice(0, L.bots).map((name, i) => ({ id: "bot" + i, name, weekSteps: botWeek(i) }))]);
const taxSetup = () => G.taxmanSetup({ steps: effectiveSteps(), scrollMin: L.scroll, stats: myStats(), equipped: L.equipped, inv: L.inv, level: level(), squadAvg: squadAvgToday() });

const PERKS = {
  critChance: (v) => `+${Math.round(v * 100)}% critical hit chance`,
  critDmg: (v) => `Critical hits deal +${v}× damage`,
  combo: (v) => `Combos build ${Math.round(v * 100)}% faster`,
  taxStart: (v) => `Start every Taxman fight on a ${v}-hit combo`,
  steal: (v) => `Steal up to ${Math.round(v * 100)}% more from the Taxman`,
  shield: (v) => `Shield Bash guards ${v}s longer`,
  heal: (v) => `Second Wind heals ${Math.round(v * 100)}% more`,
  swing: (v) => `Big Swing lasts ${v} more hits`,
  thorns: (v) => `Hits you take deal ${Math.round(v * 10)}× their damage back to the boss`,
  lifesteal: (v) => `Every hit heals you about ${Math.max(1, Math.round(v * 18))} HP`,
  cdr: (v) => `Abilities recharge ${Math.round(v * 100)}% faster`,
  trivia: (v) => `+${v}s on trivia questions`,
  secondWind: () => "Survive one killing blow each raid",
  feast: (v) => `×${v} damage while the boss is feasting`,
  dodge: (v) => `${Math.round(v * 100)}% chance to dodge a hit`,
  loot: (v) => `+${Math.round(v * 100)}% raid rewards`,
};
const perkText = (p) => (p ? PERKS[p[0]]?.(p[1]) || "" : "");
const statLabel = (k) => G.STATS.find((s) => s.id === k)?.label || k;

// ---------- portraits (rendered from the 3D models) ----------
const portraitImg = (kind, id, { w = 256, h = 256, frame = "full", cls = "" } = {}) =>
  `<img class="pimg ${cls}" data-portrait="${kind}:${id}" data-w="${w}" data-h="${h}" data-frame="${frame}" alt="" width="${w}" height="${h}">`;
function hydratePortraits() {
  if (!window.Arena3D?.portrait || !Arena3D.supported()) return;
  for (const img of document.querySelectorAll("img[data-portrait]:not([data-done])")) {
    img.dataset.done = "1";
    const [kind, id] = img.dataset.portrait.split(":");
    Arena3D.portrait(kind, id, kind === "walker" ? L.answers : null, { w: +img.dataset.w, h: +img.dataset.h, frame: img.dataset.frame })
      .then((url) => { if (url) { img.src = url; img.classList.add("in"); img.closest(".has-fallback")?.classList.add("loaded"); } });
  }
}
window.addEventListener("arena3d-ready", hydratePortraits);
const head2d = (answers) => Walker.svg(answers, { crop: "head", mood: "fresh" });

// ---------- shell ----------
function render() {
  if (V.view === "tax") return renderTax();
  if (V.view === "raid") return renderRaid();
  if (V.view === "result") return renderResult();
  const tabs = { camp: tabCamp, daily: tabDaily, raid: tabRaid, shop: tabShop, tune: tabTune };
  const p = G.levelProgress(L.xp), cls = myClass();
  $("#app").innerHTML = `
    <header class="header">
      <div class="avatar"><div class="face has-fallback"><span class="fb">${head2d(L.answers)}</span>${portraitImg("walker", L.fromApp ? "app" : "lab" + G.hash(JSON.stringify(L.answers)), { w: 112, h: 112, frame: "head" })}</div><span class="lvl" title="Level">${p.lvl}</span></div>
      <div class="who"><b>${esc(L.name)}</b><div class="cls">${esc(cls.name)} · <span class="faint">${fmt(p.into)}/${fmt(p.need)} XP</span></div><div class="xp"><i style="width:${p.pct * 100}%"></i></div></div>
      <div class="wallet">${purseHtml()}</div>
      <button class="iconbtn" data-act="mute" aria-label="${FX.muted ? "Turn sound on" : "Turn sound off"}">${ic(FX.muted ? "soundOff" : "soundOn")}</button>
    </header>
    <div class="stack">${tabs[V.tab]()}</div>
    <nav class="dock"><div class="inner">${[["camp", "Camp", "camp"], ["daily", "Daily", "sword"], ["raid", "Raid", "raid"], ["shop", "Shop", "bag"], ["tune", "Tuning", "sliders"]].map(([k, l, i]) =>
      `<button data-tab="${k}" ${V.tab === k ? 'aria-current="page"' : ""}>${ic(i)}${l}</button>`).join("")}</div></nav>`;
  hydratePortraits();
  syncSliders();
  if (V.tab === "camp") mountCamp();
}

// ---------- Camp: a pretend squad on this device (lab-camp.js) ----------
const tabCamp = () => `<section class="panel"><p class="small muted" style="margin:0 0 10px">A practice camp on this phone. The squad can't see it and nothing here counts. Pick how many steps you did today and tonight's horde turns up straight away.</p>
    <div class="grid3">${[3000, 8000, 15000].map((n) => `<button class="btn xs blue" data-act="camp-day" data-n="${n}">${fmt(n)}</button>`).join("")}</div>
    <div class="btn-row" style="margin-top:10px"><button class="btn xs" data-act="camp-coins">+1,000 Efforts</button><button class="btn xs" data-act="camp-reset">Start again</button></div></section>
  <div class="camp-root" id="lab-camp"></div>`;
const labFace = (id) => (id === LabCamp.ME ? L.answers : Walker.fallbackAnswers(id));
function mountCamp() {
  const purse = (n) => { L.wallet = Math.max(0, n); save(); };
  LabCamp.bind({ purse: () => L.wallet, pay: (n) => purse(L.wallet + n), cls: () => myClass().id });
  const key = (k) => "ef_lab_" + k;
  CampUI.mount($("#lab-camp"), { call: LabCamp.call, toast, esc, ic, coin, now: LabCamp.now, today: LabCamp.today, token: () => null, me: () => LabCamp.ME, play: (n) => FX.play(n), hydrate: hydratePortraits,
    face: (id, px) => `<span class="face has-fallback" style="width:${px}px;height:${px}px"><span class="fb">${head2d(labFace(id))}</span></span>`,
    store: { get: (k) => localStorage.getItem(key(k)), set: (k, v) => localStorage.setItem(key(k), v), del: (k) => localStorage.removeItem(key(k)) },
    wallet: () => { const w = $(".header .wallet"); if (w) w.innerHTML = purseHtml(); }, seen: () => {},
    hero: async (id) => { if (!window.Arena3D?.supported?.()) return null; const url = await Arena3D.portrait("walker", id, labFace(id), { w: 120, h: 160, frame: "full" }); if (!url) return null; const img = new Image(); img.src = url; await img.decode(); return img; } });
}
const purseHtml = () => (V.tab === "camp" ? `<span class="cur" title="Efforts"><span class="cico">${coin()}</span>${fmt(L.wallet)}</span>` : `<span class="cur" title="Endeavours"><span class="cico">${gem()}</span>${fmt(gems(L.wallet))}</span><span class="cur" title="Efforts"><span class="cico">${coin()}</span>${L.wallet % PER_E()}</span>`);

// ---------- This week: the table everything hangs off ----------
function weekPanel() {
  const T = weekRows(), top = Math.max(1, ...T.rows.map((r) => r.weekSteps));
  return `<section class="panel" id="week-panel">
      <div class="ptitle"><span class="ic-badge">${ic("trophy")}</span><h2 class="ol-sm">This week</h2><span class="side chip">Avg ${fmt(T.avg)}</span></div>
      <div class="wtable">${T.rows.map((r, i) => `<div class="wrow ${r.you ? "me" : ""} ${r.title || ""}">
          <span class="wn">${r.title === "top" ? ic("crown") : i + 1}</span>
          <span class="grow"><b>${esc(r.you ? "You" : r.name)}</b>${r.title === "top" ? '<span class="chip gold">Top walker</span>' : r.title === "last" ? '<span class="chip red">Dead weight</span>' : ""}
            <i class="wbar"><s style="width:${(r.weekSteps / top) * 100}%"></s></i></span>
          <span class="ws"><b class="num">${fmt(r.weekSteps)}</b><small class="${r.stride > 1 ? "up" : r.stride < 1 ? "down" : ""}">×${r.stride.toFixed(2)} power</small></span>
        </div>`).join("")}</div>
      <p class="tiny faint" style="margin:10px 0 0">Your raid power is your steps ÷ the squad average (×${G.RULES.strideMin} to ×${G.RULES.strideMax}). Loot is split by damage × raid power. The top walker gets ${Math.round(G.RULES.slackerTax * 100)}% of the bottom walker's week. Dead weight hits softer, gets hunted by the boss and pays up.</p>
    </section>`;
}

// ---------- Daily ----------
function dayTiles() {
  const S = taxSetup(), stake = Math.round(S.efforts * S.taxRate);
  return `<div class="tiles">
      <div class="tile gold"><div class="k">${ic("coin")} Earned today</div><div class="v">${effortTag(S.efforts)}</div></div>
      <div class="tile red"><div class="k">${ic("warning")} At stake</div><div class="v">${Math.round(S.taxRate * 100)}%<small>${stake} Efforts</small></div></div>
      <div class="tile"><div class="k">${ic("heart")} Taxman health</div><div class="v num">${fmt(S.hp)}</div></div>
      <div class="tile cyan"><div class="k">${ic("phone")} Scroll budget</div><div class="v">${G.scrollBudget(effectiveSteps())}<small>min</small></div></div>
    </div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">
      ${S.pace > 0 ? `<span class="chip green">${ic("steps")} Ahead of the squad today · −${Math.round(G.RULES.paceTax * 100)}% tax</span>` : S.pace < 0 ? `<span class="chip red">${ic("steps")} Behind the squad today · +${Math.round(G.RULES.paceTax * 100)}% tax</span>` : `<span class="chip">${ic("steps")} Level with the squad today</span>`}
      ${L.debt ? `<span class="chip red">${ic("bolt")} Paralysed: −${fmt(L.debt)} steps today</span>` : ""}
    </div>`;
}
function tabDaily() {
  const S = taxSetup();
  return `
    <section class="panel hero">
      <div class="art"><div class="bg" style="background:radial-gradient(90% 120% at 80% 100%, #3f8a5e 0%, #1c4030 45%, #0f2219 100%)"></div>
        <div class="label"><span class="chip gold">${ic("clock")} Tonight · 6pm to 9pm</span><h3 class="ol">The Taxman</h3><p>Wants ${Math.round(S.taxRate * 100)}% of today's Efforts. Knock him out to keep it all, then rob him.</p></div>
        <div class="portrait">${portraitImg("boss", "taxman", { w: 300, h: 320 })}</div></div>
      <div class="body">
        <div id="day-tiles">${dayTiles()}</div>
        <button class="btn gold xl block" style="margin-top:14px" data-act="tax" data-sec="${G.RULES.dailyWindowMin * 60}">${ic("sword")} Fight</button>
        <div class="btn-row" style="margin-top:10px"><button class="btn sm" data-act="tax" data-sec="60">${ic("timer")} 1-min test</button><button class="btn sm red" data-act="skip-tax">Pay and skip</button></div>
      </div>
    </section>
    ${weekPanel()}
    <section class="panel">
      <div class="ptitle"><span class="ic-badge blue">${ic("steps")}</span><h2 class="ol-sm">Your steps</h2><span class="side chip">Playtest</span></div>
      <div class="slider"><div class="row"><label for="steps">${ic("steps")} Steps</label><output id="o-steps">${fmt(L.steps)}</output></div>
        <input id="steps" type="range" min="0" max="30000" step="500" value="${L.steps}" data-input="steps" aria-label="Steps today"></div>
      <div class="slider"><div class="row"><label for="scroll">${ic("phone")} Short-video scrolling</label><output id="o-scroll">${L.scroll}<small class="faint" style="font:600 12px var(--ui)"> min</small></output></div>
        <input id="scroll" type="range" min="0" max="180" step="5" value="${L.scroll}" data-input="scroll" aria-label="Minutes of scrolling"></div>
      <div class="slider"><div class="row"><label for="week">${ic("trophy")} Steps this week</label><output id="o-week">${fmt(L.week)}</output></div>
        <input id="week" type="range" min="0" max="150000" step="1000" value="${L.week}" data-input="week" aria-label="Steps this week"></div>
      <span class="field-label">How hard the squad walks</span>
      <div class="seg">${[["lazy", "Lazy"], ["mixed", "Mixed"], ["keen", "Keen"]].map(([k, l]) => `<button data-pace="${k}" aria-pressed="${L.botPace === k}">${l}</button>`).join("")}</div>
    </section>
    <section class="panel">
      <div class="ptitle"><span class="ic-badge">${ic("info")}</span><h2 class="ol-sm">How it works</h2></div>
      <div class="how">
        <div class="hrow"><span class="hic">${ic("coin")}</span><div><b>Walk to earn</b><span>Every ${fmt(G.RULES.stepsPerEffort)} steps is 1 Effort. ${PER_E()} Efforts make 1 Endeavour. More steps also make you hit harder tonight.</span></div></div>
        <div class="hrow"><span class="hic">${ic("trophy")}</span><div><b>Out-walk your mates</b><span>Beat the squad's average today and the Taxman takes ${Math.round(G.RULES.paceTax * 100)} points less; fall 10% behind and he takes ${Math.round(G.RULES.paceTax * 100)} more. Your week decides your power on Sunday.</span></div></div>
        <div class="hrow"><span class="hic">${ic("warning")}</span><div><b>The Taxman's in from 6pm to 9pm</b><span>He takes ${Math.round(G.RULES.baseTax * 100)}% of the day's Efforts. Scrolling over your budget pushes it towards ${Math.round((G.RULES.baseTax + G.RULES.taxMaxExtra) * 100)}%.</span></div></div>
        <div class="hrow"><span class="hic">${ic("sword")}</span><div><b>Tap to fight back</b><span>${G.RULES.dailyWindowMin} minutes. Every hit cuts the tax; knock him out and you keep everything. Keep tapping to steal up to ${Math.round(S.stealCap * 100)}% extra. Stop and he heals.</span></div></div>
        <div class="hrow"><span class="hic">${ic("target")}</span><div><b>Audits and receipts</b><span>About every ${G.RULES.auditEvery + G.RULES.auditFor}s he Audits you: only the moving target takes damage. Golden receipts knock off 3% of his health, or add 1% to your haul once he's down.</span></div></div>
      </div>
    </section>
    ${L.history.length ? `<section class="panel flat"><div class="ptitle"><h2 class="ol-sm">Recent</h2></div><div class="feedlist">${L.history.map((h) => `<div class="it"><span class="grow">${esc(h.text)}</span><span class="amt ${h.delta >= 0 ? "plus" : "minus"}">${h.delta >= 0 ? "+" : "−"}${coin(16)}${fmt(Math.abs(h.delta))}</span></div>`).join("")}</div></section>` : ""}`;
}
function syncSliders() {
  for (const el of document.querySelectorAll("input[type=range]")) el.style.setProperty("--p", `${((el.value - el.min) / (el.max - el.min)) * 100}%`);
}

// ---------- Raid ----------
// The same bars as the app: one scale per panel (the next round milestone above the biggest number), whole numbers,
// and a notch for the test squad's average.
const STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
function statScale(...vals) {
  const top = Math.max(10, ...vals.filter(Number.isFinite)) * 1.12;
  for (let p = 1; ; p *= 10) for (const k of STEPS) if (k * p >= top) return k * p;
}
const barPct = (v, max) => `${Math.min(100, (Math.max(0, v || 0) / max) * 100).toFixed(1)}%`;
function statRows(st) {
  const { g } = G.loadout(st, L.equipped, L.inv);
  const gs = botSquad().map((m) => G.loadout(m.stats, m.equipped, m.inv).g);
  const avg = Object.fromEntries(G.STATS.map(({ id }) => [id, gs.reduce((a, x) => a + (x[id] || 0), 0) / gs.length]));
  const max = statScale(...G.STATS.map(({ id }) => g[id]), ...Object.values(avg));
  return G.STATS.map((s) => {
    const [icon, col] = STAT_LOOK[s.id];
    return `<div class="stat" title="${esc(s.what)}"><span class="sic" style="background:${col}">${ic(icon)}</span><span class="sn">${s.label}</span>
      <div class="bar"><i class="base" style="--sc:${col};width:${barPct(Math.round(g[s.id]), max)}"></i><b class="avg" style="left:${barPct(avg[s.id], max)}"></b></div><span class="sv">${fmt(g[s.id])}</span></div>`;
  }).join("") + `<p class="stat-key"><b class="avg"></b>Squad average</p>`;
}
function botKit(cls, kind) {
  if (kind === "none") return {};
  if (kind === "some") return { weapon: "tin-bag", armour: "bin-lid-buckler" };
  const mine = I.ITEMS.filter((i) => i.cls === cls && i.tier === "legendary");
  return Object.fromEntries(mine.map((i) => [i.slot, i.id]));
}
function botSquad() {
  const names = ["Priya", "Tom", "Jas", "Mo", "Ellie"];
  const st = myStats();
  // Each bot a different class from you and from each other, so playtests see a mix of specials.
  const used = new Set([G.classOf(st).id]);
  const bots = names.slice(0, L.bots).map((name, i) => {
    let answers = Walker.fallbackAnswers("bot-" + name), stats = G.stats(answers);
    for (let k = 1; k < 200 && used.has(G.classOf(stats).id); k++) { answers = Walker.fallbackAnswers(`bot-${name}-${k}`); stats = G.stats(answers); }
    used.add(G.classOf(stats).id);
    return { id: "bot" + i, name, answers, stats, equipped: botKit(G.classOf(stats).id, L.botGear), inv: {}, bot: true, weekSteps: botWeek(i) };
  });
  // Fill the rows the player isn't covering so a test squad always has some shape.
  const mine = L.pos || G.suggestedPosition(st);
  const need = ["front", "back", "mid"].filter((p) => p !== mine);
  bots.forEach((b, i) => (b.pos = need[i] || G.suggestedPosition(b.stats)));
  return [{ id: "me", you: true, name: L.name, answers: L.answers, stats: st, equipped: L.equipped, inv: L.inv, pos: mine, weekSteps: L.week }, ...bots];
}
const poolFor = (R) => G.RULES.raidRewardPerMember * R.members.length * R.lvl ** G.RULES.raidRewardCurve * R.boss.reward * R.timeShare;
function tabRaid() {
  const st = myStats(), cls = myClass(), sug = G.suggestedPosition(st), pos = L.pos || sug;
  const preview = G.raidCreate(botSquad(), { minutes: L.raidMin, seed: 1, tier: L.tier });
  const boss = preview.boss;
  return `
    <section class="panel hero">
      <div class="art"><div class="bg" style="background:radial-gradient(90% 120% at 80% 100%, #5a4bb0 0%, #24306e 45%, #121a44 100%)"></div>
        <div class="label"><span class="chip red">${ic("raid")} Sunday · Boss ${boss.tier}${boss.lap > 1 ? ` · Lap ${boss.lap}` : ""}</span><h3 class="ol">${esc(boss.name)}</h3><p>${esc(boss.title)}${/[.!?]$/.test(boss.title) ? "" : "."}</p></div>
        <div class="portrait">${portraitImg("boss", boss.id, { w: 300, h: 320 })}</div></div>
      <div class="body">
        <div class="tiles">
          <div class="tile red"><div class="k">${ic("heart")} Health</div><div class="v num">${fmt(boss.max)}</div></div>
          <div class="tile"><div class="k">${ic("upgrade")} Boss level</div><div class="v">${preview.lvl.toFixed(2)}<small>from gear</small></div></div>
          <div class="tile gold"><div class="k">${ic("chest")} Win reward</div><div class="v">${effortTag(poolFor(preview))}<small>squad</small></div></div>
          <div class="tile ${preview.members[0].stride > 1 ? "green" : preview.members[0].stride < 1 ? "red" : ""}"><div class="k">${ic("steps")} Your power</div><div class="v">×${preview.members[0].stride.toFixed(2)}<small>from steps</small></div></div>
        </div>
        <button class="btn green xl block" style="margin-top:14px" data-act="raid">${ic("raid")} Start raid</button>
      </div>
    </section>
    ${weekPanel()}
    <section class="panel">
      <div class="ptitle"><span class="ic-badge red">${ic("ladder")}</span><h2 class="ol-sm">The ladder</h2><span class="side chip">Lap ${boss.lap}</span></div>
      <div class="ladder">${G.BOSSES.map((b, i) => {
        const t = (boss.lap - 1) * G.BOSSES.length + i + 1, state = t < L.tier ? "beaten" : t === L.tier ? "next" : "locked";
        return `<div class="rung ${state}"><span class="n">${state === "beaten" ? ic("check") : i + 1}</span><span class="grow"><b>${esc(b.name)}</b><small>${esc(b.title)}</small></span>${state === "next" ? `<span class="chip gold">Next</span>` : state === "locked" ? `<span class="lockic">${ic("lock")}</span>` : ""}</div>`;
      }).join("")}</div>
      <p class="small muted" style="margin:10px 0 0">Win and next Sunday brings the next boss. After Vex the ladder keeps going, each step a little tougher and richer.</p>
      <div class="btn-row" style="margin-top:10px"><button class="btn xs" data-act="tier-down" ${L.tier <= 1 ? "disabled" : ""}>${ic("chevronLeft")} Easier</button><button class="btn xs" data-act="tier-up">Harder ${ic("arrowRight")}</button></div>
    </section>
    <section class="panel">
      <div class="ptitle"><span class="ic-badge blue">${ic("squad")}</span><h2 class="ol-sm">Squad</h2><span class="side chip">Playtest</span></div>
      <span class="field-label">Your row</span>
      <div class="seg">${G.POSITIONS.map((p) => `<button data-pos="${p.id}" aria-pressed="${p.id === pos}">${ic(ROW_ICON[p.id])}${p.label}</button>`).join("")}</div>
      <span class="field-label">Bot teammates</span>
      <div class="seg">${[1, 2, 3, 4, 5].map((k) => `<button data-bots="${k}" aria-pressed="${k === L.bots}">${k}</button>`).join("")}</div>
      <span class="field-label">Bots' gear</span>
      <div class="seg">${[["none", "None"], ["some", "Rare"], ["lots", "Legendary"]].map(([k, l]) => `<button data-botgear="${k}" aria-pressed="${k === L.botGear}">${l}</button>`).join("")}</div>
      <span class="field-label">Raid length</span>
      <div class="seg">${[15, 5, 2].map((k) => `<button data-raidmin="${k}" aria-pressed="${k === L.raidMin}">${k} min</button>`).join("")}</div>
      <p class="tiny faint" style="margin:8px 0 0">Shorter test raids shrink the boss to match.</p>
    </section>
    <section class="panel">
      <div class="ptitle"><span class="ic-badge">${ic("crown")}</span><h2 class="ol-sm">${esc(cls.name)}</h2><span class="side chip gold">Best: ${G.posOf(sug).label}</span></div>
      <p class="small muted" style="margin:-4px 0 8px">${esc(cls.blurb)} Your top two stats set your class, and your class sets your gear.</p>
      ${statRows(st)}
      <div class="btn-row" style="margin-top:12px"><button class="btn xs" data-act="reroll">${ic("refresh")} New walker</button><button class="btn xs blue" data-act="use-mine">Use my walker</button></div>
    </section>
    <section class="panel">
      <div class="ptitle"><span class="ic-badge">${ic("info")}</span><h2 class="ol-sm">How raids work</h2></div>
      <div class="how">
        <div class="hrow"><span class="hic">${ic("steps")}</span><div><b>Steps are power</b><span>Your week's steps against the squad average set how hard you hit (×${G.RULES.strideMin}–×${G.RULES.strideMax}). Half the loot is split by steps, half by what you did in the fight. The lowest walker is hunted by the boss and pays ${Math.round(G.RULES.slackerTax * 100)}% of their week to the top walker.</span></div></div>
        <div class="hrow"><span class="hic">${ic("squad")}</span><div><b>Three rows</b><span>${G.POSITIONS.map((p) => `${p.label}: ×${p.mult} damage, takes ${p.aggro}% of single hits, ${p.ability}`).join(". ")}. Moving takes a few seconds.</span></div></div>
        <div class="hrow"><span class="hic">${ic("warning")}</span><div><b>Read the warnings</b><span>Every attack is called a couple of seconds early: single hits, stomps on the front two rows, screams on everyone, and a feast that heals it unless you burst it.</span></div></div>
        <div class="hrow"><span class="hic">${ic("brains")}</span><div><b>When someone falls</b><span>Everyone gets one question: name a thing in ${G.RULES.triviaSeconds}s. If ${Math.round(G.RULES.triviaFailShare * 100)}% of the squad gets theirs wrong, you're all paralysed and start tomorrow ${fmt(G.RULES.paralysedSteps)} steps down. Rare answers hurt the boss.</span></div></div>
        <div class="hrow"><span class="hic">${ic("guard")}</span><div><b>Each row has a job</b><span>${G.POSITIONS.map((p) => `${p.label}, ${p.passive}: ${p.passiveWhat.charAt(0).toLowerCase() + p.passiveWhat.slice(1)}`).join(". ")}.</span></div></div>
        <div class="hrow"><span class="hic">${ic("star")}</span><div><b>Class specials</b><span>${esc(G.specialOf({ cls: cls.id }).name)}: ${esc(G.specialOf({ cls: cls.id }).what)}. It charges as you tap, use your ability and take hits.</span></div></div>
        <div class="hrow"><span class="hic">${ic("upgrade")}</span><div><b>Gear wins it</b><span>The boss doesn't change with your gear. Each boss expects a gear tier: none for Brett, common for Rory and Wisp, rare for Gale, epic for The Kraken, legendary for Grimm, mythic for Vex.</span></div></div>
      </div>
    </section>`;
}

// ---------- Shop ----------
function itemCard(item, { deal = false } = {}) {
  const t = G.tierOf(item.tier), own = item.id in L.inv, on = L.equipped[item.slot] === item.id, locked = !own && t.lvl > level();
  const st = G.itemStats(item, L.inv[item.id] || 0, myStats()), price = G.priceOf(item, deal);
  return `<button class="item ${item.tier} ${locked ? "locked" : ""}" style="--rc:${t.color}" data-item="${item.id}" data-deal="${deal ? 1 : ""}" aria-label="${esc(item.name)}">
    <div class="art-wrap"><span class="rarity">${t.label}</span><div class="art">${itemArt(item)}</div>
      ${own && L.inv[item.id] ? `<span class="upb">+${L.inv[item.id]}</span>` : ""}${on ? `<span class="eq">${ic("check")}</span>` : ""}${deal && !own ? `<span class="deal">−${Math.round((1 - price / G.priceOf(item, false)) * 100)}%</span>` : ""}
      ${locked ? `<span class="lockover">${ic("lock")}</span>` : ""}</div>
    <div class="meta"><h4>${esc(item.name)}</h4>
      <div class="stats">${Object.entries(st).map(([k, v]) => `<span class="st" style="color:${STAT_LOOK[k][1]}">${ic(STAT_LOOK[k][0])}+${v}</span>`).join("")}</div></div>
    ${item.perk ? `<div class="perk">${esc(perkText(item.perk))}</div>` : "<div></div>"}
    <div class="foot">${locked ? `<span class="buy">Level ${t.lvl}</span>` : own ? `<span class="buy owned">${on ? "Equipped" : "Owned"}</span>` : `<span class="buy ${L.wallet < price ? "poor" : ""}">${gem(18)}${fmt(price / PER_E())}</span>`}</div>
  </button>`;
}
function tabShop() {
  const cls = myClass(), lvl = level();
  const tierRank = (i) => I.TIERS.findIndex((t) => t.id === i.tier);
  const sort = (a, b) => tierRank(a) - tierRank(b) || G.SLOTS.indexOf(a.slot) - G.SLOTS.indexOf(b.slot);
  const deals = G.dealsFor(today(), cls.id, lvl);
  const lists = {
    class: I.ITEMS.filter((i) => i.cls === cls.id).sort(sort),
    all: I.ITEMS.filter((i) => !i.cls).sort(sort),
    deals: deals.map(G.itemById).filter(Boolean),
    bag: I.ITEMS.filter((i) => i.id in L.inv).sort(sort),
  };
  const tab = lists[L.shopTab] ? L.shopTab : "class";
  const next = I.TIERS.find((t) => t.lvl > lvl);
  const slotName = { weapon: "Weapon", armour: "Armour", trinket: "Trinket" };
  return `
    <section class="panel">
      <div class="ptitle"><span class="ic-badge">${ic("guard")}</span><h2 class="ol-sm">Loadout</h2>${next ? `<span class="side chip">${ic("lock")} ${next.label} at Lv ${next.lvl}</span>` : ""}</div>
      <div class="loadout">${G.SLOTS.map((s) => {
        const it = G.itemById(L.equipped[s]);
        return it ? `<button class="slot full" style="--rc:${G.tierOf(it.tier).color}" data-item="${it.id}" aria-label="${esc(it.name)}"><div class="art">${itemArt(it)}</div><span class="slab">${esc(it.name)}</span></button>`
          : `<div class="slot"><div class="ph">${ic({ weapon: "sword", armour: "guard", trinket: "star" }[s])}<span>${slotName[s]}</span></div></div>`;
      }).join("")}</div>
    </section>
    <div class="tabs-sub">${[["class", cls.name, 0], ["all", "Everyone", 0], ["deals", "Deals", lists.deals.filter((i) => !(i.id in L.inv)).length], ["bag", "Bag", Object.keys(L.inv).length]].map(([k, l, n]) =>
      `<button data-shoptab="${k}" aria-pressed="${tab === k}">${esc(l)}${n ? `<span class="cnt">${n}</span>` : ""}</button>`).join("")}</div>
    ${tab === "deals" ? `<p class="small muted" style="margin:0">Three picks for your class each day, about ${Math.round(G.RULES.dealDiscount * 100)}% off. New ones at midnight.</p>` : ""}
    <div class="items">${lists[tab].length ? lists[tab].map((i) => itemCard(i, { deal: tab === "deals" })).join("") : `<p class="muted small" style="grid-column:1/-1;text-align:center;padding:20px 0">Nothing here yet.</p>`}</div>`;
}
function itemSheet(id, deal) {
  const item = G.itemById(id); if (!item) return;
  const t = G.tierOf(item.tier), up = L.inv[id] || 0, own = id in L.inv, on = L.equipped[item.slot] === id;
  const locked = !own && t.lvl > level(), price = G.priceOf(item, deal), cls = item.cls ? I.CLASSES.find((c) => c.id === item.cls) : null;
  const st = G.itemStats(item, up, myStats()), next = G.itemStats(item, up + 1, myStats()), cost = G.upgradeCost(item, up), maxed = up >= G.RULES.upgradeMax;
  const sh = $("#sheet");
  sh.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(item.name)}" style="--rc:${t.color}"><div class="grab"></div>
    <div class="row spread" style="margin-bottom:10px"><span class="chip" style="background:color-mix(in srgb, ${t.color} 30%, transparent);border-color:${t.color};color:#fff">${t.label}${cls ? ` · ${esc(cls.name)}` : " · Any class"} · ${esc(item.slot)}</span><button class="iconbtn" data-act="close-sheet" aria-label="Close">${ic("close")}</button></div>
    <div class="bigart"><div class="art">${itemArt(item)}</div>${up ? `<span class="upb">+${up}</span>` : ""}</div>
    <h2 class="ol-sm">${esc(item.name)}</h2>
    <p class="flavour">${esc(item.text)}</p>
    <div class="tiles">${Object.entries(st).map(([k, v]) => `<div class="tile"><div class="k" style="color:${STAT_LOOK[k][1]}">${ic(STAT_LOOK[k][0])} ${statLabel(k)}</div><div class="v">+${v}${own && !maxed ? `<small>→ +${next[k]}</small>` : ""}</div></div>`).join("")}</div>
    ${item.perk ? `<div class="perkbox">${ic("star")}<span>${esc(perkText(item.perk))}</span></div>` : ""}
    <div class="btn-row" style="margin-top:12px">
      ${locked ? `<button class="btn block" disabled>${ic("lock")} Unlocks at level ${t.lvl}</button>`
        : !own ? `<button class="btn green xl block" data-buy="${id}" data-deal="${deal ? 1 : ""}" ${L.wallet < price ? "disabled" : ""}>Buy ${priceTag(price)}</button>`
        : `${on ? `<button class="btn" data-unequip="${item.slot}">Take off</button>` : `<button class="btn blue" data-equip="${id}">Equip</button>`}
           ${maxed ? `<button class="btn" disabled>Max level</button>` : `<button class="btn gold" data-upgrade="${id}" ${L.wallet < cost ? "disabled" : ""}>${ic("upgrade")} +${up + 1} ${priceTag(cost)}</button>`}`}
    </div>
    ${!own && !locked && L.wallet < price ? `<p class="small muted" style="text-align:center;margin:10px 0 0">You need ${fmt((price - L.wallet) / PER_E())} more Endeavour${price - L.wallet > PER_E() ? "s" : ""}.</p>` : ""}
  </div>`;
  sh.hidden = false;
}

// ---------- Tuning ----------
const KNOBS = [
  ["Taxman", [["baseTax", "Base tax", "0.2 = 20%"], ["taxPerOverMin", "Extra tax per minute over budget"], ["taxMaxExtra", "Most extra tax from scrolling"], ["stealCap", "Most you can steal", "0.15 = 15%"],
    ["dailyWindowMin", "Fight length (min)"], ["taxmanBaseHp", "Base health"], ["taxmanHpPerEffort", "Health per Effort earned"], ["taxmanHpPerOverMin", "Health per minute over budget"],
    ["taxmanRegen", "Health regained per idle second", "share of max"], ["taxmanPerLevel", "Toughness per player level"], ["stealPerLevel", "Extra steal cap per level"],
    ["auditEvery", "Seconds between Audits"], ["auditFor", "Audit length (s)"], ["auditBlock", "Damage through an Audit", "share"], ["stealDmgPerPct", "Damage per 1% stolen", "× his health"], ["comboWindowMs", "Combo window (ms)"]]],
  ["Raid", [["raidHpBase", "Boss health (Brett)"], ["tapCap", "Taps a second that count"], ["feastShare", "Feast: share of health to stop it"], ["raidRewardCurve", "Reward growth vs boss level"], ["enragedHp", "Enraged health", "×"], ["enragedDmg", "Enraged damage", "×"],
    ["raidAtkEvery", "Seconds between attacks"], ["raidBossDmg", "Single-hit damage"], ["raidRewardPerMember", "Win reward per member per level", "Efforts"]]],
  ["Rows and specials", [["guardShare", "Front: share of back-row hits taken"], ["interruptShare", "Middle: wind-up damage to stagger", "share of boss health"], ["staggerMult", "Staggered attack lands", "×"],
    ["tapHeal", "Second Wind: heal per tap", "share of health"], ["openingBonus", "Opening bonus"], ["formationBonus", "Formation bonus"], ["counterTaps", "Front: Counter (taps)"], ["backCrit", "Back: extra crit"], ["spPerTap", "Special charge per tap"], ["spPerAbility", "Special charge per ability"], ["spPerHit", "Special charge per hit taken"]]],
  ["Competition", [["strideMin", "Lowest raid power", "×"], ["strideMax", "Highest raid power", "×"],
    ["slackerTax", "Lowest walker pays this share of their week"], ["slackerAggro", "How much more the boss targets them", "×"], ["paceTax", "Daily tax swing vs squad average"]]],
  ["Trivia", [["triviaSeconds", "Seconds per question"], ["triviaFailShare", "Share wrong that paralyses"], ["rarityBossDmg", "Boss damage per rarity point", "share of health"], ["paralysedSteps", "Step penalty when paralysed"], ["paralysedStunSec", "Stun when paralysed (s)"]]],
  ["Economy", [["stepsPerEffort", "Steps per Effort"], ["dailyEffortCap", "Most Efforts a day"], ["xpPerLevel", "XP curve", "level n needs this × (n−1)²"], ["dealDiscount", "Deal discount"]]],
];
function tabTune() {
  const changed = (k) => L.rules[k] !== undefined && L.rules[k] !== G.DEFAULT_RULES[k];
  return `
    <section class="panel">
      <div class="ptitle"><span class="ic-badge green">${ic("gift")}</span><h2 class="ol-sm">Playtest tools</h2></div>
      <label class="row spread" style="margin-bottom:14px"><span><b>3D battles</b><span class="small muted" style="display:block">Switch off to compare with the flat version</span></span><input class="switch" type="checkbox" data-toggle3d ${L.no3d ? "" : "checked"} aria-label="3D battles"></label>
      <div class="grid3"><button class="btn xs gold" data-act="cheat">${gem(16)} +5</button><button class="btn xs blue" data-act="cheat-lvl">+1 level</button><button class="btn xs blue" data-act="cheat-lvl5">+5 levels</button></div>
    </section>
    ${KNOBS.map(([group, rows]) => `<section class="panel">
      <div class="ptitle"><span class="ic-badge blue">${ic("sliders")}</span><h2 class="ol-sm">${group}</h2></div>
      ${rows.map(([k, label, hint]) => `<label class="knob ${changed(k) ? "changed" : ""}"><span><b>${label}</b><small>${hint ? `${hint} · ` : ""}default ${G.DEFAULT_RULES[k]}</small></span><input type="number" step="any" inputmode="decimal" data-knob="${k}" value="${G.RULES[k]}"></label>`).join("")}
    </section>`).join("")}
    <section class="panel">
      <div class="btn-row"><button class="btn sm blue" data-act="copy-knobs">Copy changes</button><button class="btn sm" data-act="reset-knobs">Reset numbers</button></div>
      <div class="divider"></div>
      <div class="row spread"><span class="small muted">Wipes the lab wallet, level, gear and history on this device.</span><button class="btn xs red" data-act="reset-lab">Reset lab</button></div>
    </section>`;
}

// ---------- shared battle bits ----------
function banner(text, small = "") {
  const el = document.createElement("div");
  el.className = "banner"; el.innerHTML = `<span>${esc(text)}</span>${small ? `<small>${esc(small)}</small>` : ""}`;
  $("#arena")?.appendChild(el);
  setTimeout(() => el.remove(), 1250);
}
// The 3D arena, when the device can run it (and it's not switched off in Tuning).
const use3d = () => !L.no3d && !V.no3d && window.Arena3D && Arena3D.supported();
// If the 3D view can't start (old GPU, too many contexts), carry on in 2D for the rest of the session.
function make3d(opts) {
  try { return Arena3D.create($("#stage"), opts); }
  catch (err) { console.warn("3D arena unavailable, using 2D", err); V.no3d = true; return null; }
}
const arena = () => (V.tax && V.tax.A) || (V.raid && V.raid.A) || null;
// Arena3D positions are relative to the stage; the effects canvas covers the whole arena.
function toArena(pt) {
  if (!pt) return [0, 0];
  const st = $("#stage").getBoundingClientRect(), ar = $("#arena").getBoundingClientRect();
  return [pt[0] + st.left - ar.left, pt[1] + st.top - ar.top];
}
function bossXY(frac = 0.55) {
  const A = arena();
  if (A) return toArena(A.screenOf("boss", frac));
  const b = $("#boss"); return b ? FX.centre(b) : [0, 0];
}
function bossHurt(crit = false) {
  const A = arena(); if (A) { A.bossHit(crit); return; }
  const b = $("#boss"); if (!b) return;
  b.classList.add("hurt");
  clearTimeout(bossHurt.t); bossHurt.t = setTimeout(() => b.classList.remove("hurt"), 90);
}
function setBar(bar, frac, text) {
  const w = `${Math.max(0, Math.min(1, frac)) * 100}%`;
  bar.querySelector(".fill").style.width = w;
  const ghost = bar.querySelector(".ghost"); if (ghost) ghost.style.width = w;
  bar.querySelector("span").textContent = text;
}
let comboShown = 0;
function paintCombo(combo, mult) {
  const el = $("#combo"); if (!el) return;
  if (combo < 5) { el.innerHTML = ""; comboShown = 0; return; }
  el.innerHTML = `<span class="ol">×${mult.toFixed(2)}</span><small>${combo} combo</small>`;
  el.classList.toggle("hot", combo >= 25);
  for (const m of [10, 25, 50]) if (comboShown < m && combo >= m) { FX.play("combo"); el.classList.add("bump"); setTimeout(() => el.classList.remove("bump"), 120); if (m >= 25) banner(m >= 50 ? "Max combo" : "On fire"); }
  comboShown = combo;
}
function stagePoint(e) {
  const st = $("#stage").getBoundingClientRect();
  return { x: (e.clientX - st.left) / st.width, y: (e.clientY - st.top) / st.height };
}
function hint(text) {
  const h = $("#hint"); if (!h) return;
  if (text == null) { h.classList.add("gone"); return; }
  h.classList.remove("gone"); h.innerHTML = text;
}

// ---------- 6pm to 9pm: the Taxman ----------
function startTax(seconds) {
  FX.unlock();
  const S = taxSetup(), full = G.RULES.dailyWindowMin * 60;
  // Short test fights get a proportionally smaller Taxman so they're still winnable.
  if (seconds < full) S.hp = Math.round(S.hp * (seconds / full));
  S.seconds = seconds;
  V.tax = { B: G.taxmanStart(S), S, left: seconds, last: performance.now(), taps: 0 };
  V.view = "tax";
  render();
  V.tax.timer = setInterval(taxTick, 50);
  FX.play("roar");
  setTimeout(() => banner("Fight!", `${Math.round(S.taxRate * 100)}% of your Efforts on the line`), 150);
}
function renderTax() {
  const S = V.tax.S, three = use3d();
  $("#app").innerHTML = `<div class="arena tax" id="arena"><div class="shake-wrap" id="shake">
    <div class="hud">
      <div class="bossbar"><div class="por">${ic("receipt")}<span class="lv">${Math.round(S.taxRate * 100)}% TAX</span></div>
        <div class="nm"><b class="ol-sm">The Taxman</b><small>Collector of the evening levy</small></div>
        <div class="right"><span class="timer">${ic("clock")}<span id="t-clock">${mmss(V.tax.left)}</span></span><button class="hbtn" data-act="tax-stop" aria-label="End fight">${ic("close")}</button></div></div>
      <div class="hp green" id="t-hp"><i class="ghost"></i><i class="fill"></i><div class="ticks"></div><span></span></div>
      <div class="hp gold thin" id="t-steal"><i class="fill" style="width:0"></i><span></span></div>
    </div>
    <div class="arena-stage" id="stage">
      <div class="dome" id="dome" hidden></div>
      ${three ? "" : `<div class="boss2d" id="boss">${Walker.boss(1, false)}</div>`}
      <div class="weak" id="weak" hidden></div>
      <div class="receipt" id="receipt" hidden>${ic("receipt")}</div>
      <div class="combo" id="combo"></div>
      <div class="taphint" id="hint">${ic("target")} Tap to attack</div>
    </div>
    <div class="foot"><div class="log" id="t-feed"></div></div>
  </div></div>`;
  FX.init($("#arena"));
  if (three) { V.tax.A = make3d({ mode: "tax", boss: { id: "taxman" }, team: [{ id: "me", you: true, answers: L.answers, pos: "front" }] }); if (!V.tax.A) return renderTax(); }
  paintTax();
}
function taxTick() {
  const v = V.tax; if (!v) return;
  const now = performance.now(), dt = Math.min(0.25, (now - v.last) / 1000);
  v.last = now; v.left -= dt;
  G.taxmanStep(v.B, dt);
  for (const e of v.B.fx.splice(0)) {
    if (e.type === "audit") { FX.play("audit"); banner("Audit!", "Only the weak spot takes damage"); $("#dome").hidden = false; }
    if (e.type === "auditEnd") $("#dome").hidden = true;
    if (e.type === "receipt") FX.play("receipt");
    if (e.type === "ko") {
      FX.play("ko"); banner("K.O.!", "Now rob him blind");
      if (v.A) v.A.bossKO();
      const [x, y] = bossXY(0.5); FX.coins(x, y, 26); FX.ring(x, y, { r1: 260, color: "rgba(255,210,80,.9)", width: 16 }); FX.shake($("#shake"), 14, 500);
    }
  }
  if (v.left <= 0) return finishTax();
  paintTax();
}
function paintTax() {
  const v = V.tax, B = v.B, S = v.S, r = G.taxmanResult(B);
  const clock = $("#t-clock");
  clock.textContent = mmss(v.left); clock.parentElement.classList.toggle("low", v.left <= 30);
  setBar($("#t-hp"), 1 - B.dmg / S.hp, r.beaten ? "KNOCKED OUT · NO TAX" : `${fmt(Math.max(0, S.hp - B.dmg))} · TAX ${Math.round(S.taxRate * 100 * (1 - r.knocked))}%`);
  setBar($("#t-steal"), r.stealPct / S.stealCap, r.beaten ? `STOLEN ${Math.round(r.stealPct * 100)}% · +${r.stolen} EFFORTS` : "KNOCK HIM OUT TO START STEALING");
  const weak = $("#weak");
  weak.hidden = !B.audit;
  if (B.audit) { weak.style.left = `${B.audit.x * 100}%`; weak.style.top = `${B.audit.y * 100}%`; }
  const rc = $("#receipt");
  rc.hidden = !B.receipt;
  if (B.receipt) { rc.style.left = `${B.receipt.x * 100}%`; rc.style.top = `${B.receipt.y * 100}%`; }
  paintCombo(B.combo, 1 + B.combo / G.RULES.comboMax);
  const feed = $("#t-feed");
  if (!B.ko && B.dmg > 0 && B.t - B.lastTap > 0.8) feed.innerHTML = `<div class="warn">He's recounting his money. Keep tapping.</div>`;
  else if (B.audit) feed.innerHTML = `<div class="warn">Audit: hit the moving target.</div>`;
  else if (B.ko) feed.innerHTML = `<div class="good">Knocked out. Every hit now steals.</div>`;
  else feed.innerHTML = "";
}
function taxTap(e) {
  const v = V.tax; if (!v || v.looting) return;
  const p = stagePoint(e), hit = G.taxmanTap(v.B, p.x, p.y);
  const [x, y] = FX.local(e.clientX, e.clientY);
  if (++v.taps === 6) hint(null);
  if (hit.kind === "receipt") { FX.play("coin"); FX.coins(x, y, 10); FX.number(x, y - 20, hit.bonus, { size: 26, grad: ["#fff3a0", "#f2b51d"] }); return; }
  FX.tapHit(x, y, { crit: hit.crit, dmg: hit.dmg, kind: hit.kind, color: hit.kind === "weak" ? "#6fd4ff" : hit.kind === "blocked" ? "#9aa8ff" : "#ffd166" });
  FX.play(hit.kind === "blocked" ? "blocked" : hit.kind === "weak" ? "weak" : hit.crit ? "crit" : "hit");
  if (hit.crit || hit.kind === "weak") { FX.shake($("#shake"), 6, 180); FX.buzz(20); } else FX.buzz(6);
  if (v.B.ko) {
    FX.coins(x, y, hit.crit ? 6 : 2); FX.play("coin");
    v.A?.loot("me", { big: hit.crit || hit.kind === "barge" });
    // Taken all you can: rob him, then the fight ends by itself.
    if (G.taxmanDone(v.B)) { v.looting = true; banner("Cleaned out!", "His pockets are empty"); v.A?.lootFinale("me"); setTimeout(() => { if (V.tax === v) finishTax(); }, 2800); }
    return;
  }
  v.A?.heroAttack("me", { crit: hit.crit || hit.kind === "weak" || hit.kind === "barge" });
  if (hit.kind !== "blocked") bossHurt(hit.crit || hit.kind === "weak" || hit.kind === "barge");
}
function finishTax() {
  const v = V.tax;
  clearInterval(v.timer);
  const r = G.taxmanResult(v.B);
  r.taps = v.B.taps; r.crits = v.B.crits; r.weak = v.B.weak; r.receipts = v.B.receipts;
  v.A?.dispose();
  FX.destroy();
  V.tax = null;
  V.result = { kind: "tax", r, banked: false };
  V.view = "result";
  render();
  FX.play(r.beaten ? "win" : "lose");
}

// ---------- Sunday raid ----------
function startRaid() {
  FX.unlock();
  const squad = botSquad();
  // Playtests use this season's affix once the season is on.
  const so = G.seasonOn(new Date().toISOString().slice(0, 10)), affix = so && !so.upcoming ? so.season.affix : null;
  V.raid = { R: G.raidCreate(squad, { minutes: L.raidMin, tier: L.tier, affix }), last: performance.now(), q: null, bossPct: 1, taps: 0 };
  V.view = "raid";
  render();
  V.raid.timer = setInterval(raidTick, 50);
  FX.play("roar");
  setTimeout(() => V.raid && banner(V.raid.R.boss.name, V.raid.R.boss.title), 150);
  const me = V.raid.R.members.find((m) => m.id === "me");
  if (me.title === "top") setTimeout(() => toast(`Top walker this week: you hit ×${me.stride.toFixed(2)}`), 1600);
  else if (me.title === "last") setTimeout(() => toast(`Dead weight this week: ×${me.stride.toFixed(2)} power, and the boss knows it`), 1600);
  else setTimeout(() => toast(`Your steps give you ×${me.stride.toFixed(2)} power`), 1600);
}
function renderRaid() {
  const R = V.raid.R, three = use3d();
  $("#app").innerHTML = `<div class="arena raid" id="arena"><div class="shake-wrap" id="shake">
    <div class="hud">
      <div class="bossbar"><div class="por">${ic("raid")}<span class="lv">LV ${R.lvl.toFixed(1)}</span></div>
        <div class="nm"><b class="ol-sm">${esc(R.boss.name)}</b><small>Boss ${R.tier} · ${esc(R.boss.title)}</small></div>
        <div class="right"><span class="timer">${ic("clock")}<span id="r-clock"></span></span><button class="hbtn" data-act="raid-quit" aria-label="End raid">${ic("close")}</button></div></div>
      <div class="hp" id="r-hp"><i class="ghost"></i><i class="fill"></i><div class="ticks"></div><span></span></div>
      <div class="buffs" id="buffs"></div>
    </div>
    <div class="tele idle" id="tele"><span class="ti">${ic("eye")}</span><span class="tt"></span><i class="cd"></i></div>
    <div class="arena-stage" id="stage">${three ? '<div id="plates"></div>' : `<div class="boss2d" id="boss">${Walker.boss(1, false)}</div>`}<div class="combo" id="combo"></div><div class="taphint" id="hint">${ic("target")} Tap the boss</div></div>
    ${three ? "" : `<div class="party2d">${R.members.map((m) => `<div class="m" id="m-${m.id}"><div class="f" style="transform:scale(${G.stepScale(m.stride)})">${head2d(m.answers)}</div>${esc(m.you ? "You" : m.name)}</div>`).join("")}</div>`}
    <div class="foot"><div class="log" id="feed"></div>
      <div class="controls"><button class="ability" id="ab" data-act="ability" aria-label="Ability"><span class="cdv"></span><span class="ic-slot"></span><span class="secs"></span><span class="al"></span></button>
        <button class="special" id="sp" data-act="special" aria-label="Special"><span class="ring"></span><span class="ic-slot"></span><span class="pct"></span><span class="al"></span></button>
        <div class="rows">${G.POSITIONS.map((p) => `<button data-move="${p.id}" aria-label="Move to ${p.label}">${ic(ROW_ICON[p.id])}${p.label}</button>`).join("")}</div></div>
    </div>
  </div><div id="trivia"></div><div id="veil"></div></div>`;
  FX.init($("#arena"));
  if (!R.over) FX.music(true, R.boss.phase || 1);
  if (three) {
    V.raid.A = make3d({ mode: "raid", boss: { id: R.boss.id }, team: R.members.map((m) => ({ id: m.id, you: !!m.you, answers: { ...m.answers, ...Object.fromEntries(G.SLOTS.filter((sl) => m.equipped?.[sl]).map((sl) => [`_${sl}`, m.equipped[sl]])) }, pos: m.pos, scale: G.stepScale(m.stride) })) });
    if (!V.raid.A) return renderRaid();
    $("#plates").innerHTML = R.members.map((m) => `<div class="plate ${m.you ? "me" : ""} ${m.title || ""}" id="np-${m.id}">${m.title === "top" ? `<span class="tt">${ic("crown")}</span>` : m.title === "last" ? `<span class="tt">${ic("warning")}</span>` : ""}${esc(m.you ? "You" : m.name)}<span class="st"></span><i><s></s></i></div>`).join("");
  }
  V.raid.abRow = null;
  paintRaid();
}
function raidTick() {
  const v = V.raid; if (!v) return;
  const now = performance.now();
  let dt = (now - v.last) / 1000;
  v.last = now;
  while (dt > 0 && !v.R.over) { G.raidStep(v.R, Math.min(0.25, dt)); dt -= 0.25; }
  for (const e of v.R.fx.splice(0)) raidFx(e);
  if (v.R.over) {
    clearInterval(v.timer);
    // Let the boss fall over before the results.
    if (v.A && v.R.result.how === "won") { v.A.bossKO(); banner("K.O.!", `${v.R.boss.name} is down`); FX.play("ko"); setTimeout(finishRaid, 1800); }
    else finishRaid();
    return;
  }
  paintRaid();
}
const SIG_FX = { ooze: ["ooze", 6, "Slimed: half damage till you move or get healed"], spores: ["spores", 4, "Spores: healing clears them"], vanish: ["swipe", 9, ""],
  gust: ["gust", 8, "Blown back: get back to your row"], grab: ["grab", 7, "Grabbed: your squad has to free you"], slam: ["slam", 16, ""], breath: ["breath", 10, "Burning: healing puts it out"] };
const SIG_COL = { ooze: "#7dff6a", spores: "#ffa13d", vanish: "#b9c8ff", gust: "#9ff3ff", grab: "#9b5cff", slam: "#ff7a2f", breath: "#ff7a1a" };
const SPECIAL_COL = { bouncer: "#ffc83d", menace: "#ff4d5e", mad: "#7dff6a", gremlin: "#ff8a2b", lollipop: "#fff04a", librarian: "#9fb4ff", pigeon: "#e8e8f0", courier: "#45d483", pickpocket: "#c77dff", hedge: "#6fd4ff" };
function paintBuffs(R) {
  const el = $("#buffs"); if (!el) return;
  const left = (u) => Math.max(0, Math.ceil(u - R.t)), mine = R.members.find((m) => m.id === "me");
  const list = [
    R.t < R.vulnUntil && ["fire", `Brew +${Math.round(G.RULES.brewVuln * 100)}%`, left(R.vulnUntil)],
    R.t < R.weakUntil && ["coin", "Wallet lifted", left(R.weakUntil)],
    R.t < R.prophecyUntil && ["eye", "Prophecy", left(R.prophecyUntil)],
    R.t < R.swarmUntil && ["crown", "Pigeons", left(R.swarmUntil)],
    mine && R.t < mine.joyUntil && ["speed", "Joyride", left(mine.joyUntil)],
    R.blockNext && ["flag", "Next attack blocked", ""],
    R.feeble && ["brains", `SHHH ×${R.feeble}`, ""],
  ].filter(Boolean);
  const html = list.map(([i, t, s]) => `<span class="buff">${ic(i)}${esc(t)}${s !== "" ? `<b>${s}</b>` : ""}</span>`).join("");
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
}
const mateEl = (id) => $(`#np-${id}`) || $(`#m-${id}`);
const mateXY = (id) => { const A = arena(); if (A) return toArena(A.screenOf(id, 0.75)); return mateEl(id) ? FX.centre(mateEl(id)) : [0, 0]; };
function raidFx(e) {
  const v = V.raid, R = v.R, boss = $("#boss"), A = v.A;
  const [bx, by] = bossXY();
  switch (e.type) {
    case "tap": if (!e.miss) A?.heroAttack(e.id, { crit: e.crit, big: e.swing }); break;
    case "move": A?.move(e.id, e.pos); break;
    case "windup": {
      if (A) A.bossWindup(e.attack, e.ids || []);
      FX.play(e.attack === "vanish" ? "vanish" : "warn");
      const mine = R.members.find((m) => m.id === "me");
      if (mine?.pos === "mid" && G.ATTACKS[e.attack]?.cut) hint(`${ic("bigSwing")} ${G.ATTACKS[e.attack].stop ? "Stop it" : "Stagger it"}: hit hard now`);
      break;
    }
    case "attack": {
      A?.bossAttack(e.attack, e.ids);
      if (e.attack === "swipe") { FX.play("swipe"); for (const id of e.ids) { const [x, y] = mateXY(id); FX.claw(x, y); } FX.shake($("#shake"), 6, 220); }
      if (e.attack === "stomp") { FX.play("stomp"); FX.shake($("#shake"), A ? 8 : 14, 500); }
      if (e.attack === "scream") { FX.play("scream"); if (!A) FX.screamWaves(bx, by); FX.shake($("#shake"), 6, 600); }
      if (e.attack === "feast") { FX.play("feast"); FX.chomp(bx, by + 30); banner(R.boss.attacks?.feast || "Feast", "Burst it down before it heals"); }
      if (SIG_FX[e.attack]) {
        const [snd, shake, sub] = SIG_FX[e.attack];
        FX.play(snd); FX.shake($("#shake"), shake, 500);
        if (e.attack === "vanish") FX.play("appear");
        if (!A) for (const id of e.ids || []) { const [x, y] = mateXY(id); FX.sparks(x, y, SIG_COL[e.attack], 14, 400); }
        if (sub && (e.ids || []).includes("me")) banner(R.boss.attacks?.[e.attack] || G.ATTACKS[e.attack].label, sub);
      }
      break;
    }
    case "special": {
      const m = R.members.find((x) => x.id === e.id), S = m && G.specialOf(m);
      FX.play("special"); A?.special(e.id, e.cls, e.roll); FX.shake($("#shake"), 10, 450); FX.buzz(30);
      if (S) {
        const [x, y] = mateXY(e.id);
        FX.number(x, y - 34, S.name, { size: 24, grad: ["#ffffff", SPECIAL_COL[e.cls] || "#ffd166"] });
        if (e.id === "me" || ["lollipop", "librarian", "hedge", "pigeon"].includes(e.cls)) banner(S.name, e.id === "me" ? S.what : `${m.name}: ${S.what}`);
        if (["bouncer", "mad", "pickpocket"].includes(e.cls) || e.roll === "crit") setTimeout(() => { FX.sparks(bx, by, SPECIAL_COL[e.cls] || "#ffd166", 30, 700); bossHurt(true); }, 380);
      }
      break;
    }
    case "stagger": {
      A?.stagger(e.stopped); FX.play("stagger"); FX.shake($("#shake"), e.stopped ? 12 : 7, 350);
      FX.number(bx, by - 50, e.stopped ? "Stopped!" : "Staggered", { size: e.stopped ? 34 : 28, grad: ["#ffffff", "#ffd166"] });
      if (e.id === "me") FX.buzz(25);
      break;
    }
    case "blocked": A?.blocked(); FX.play("shield"); FX.number(bx, by + 10, e.stopped ? "Never landed" : "Blocked", { size: 26, grad: ["#ffffff", "#8fd8ff"] }); break;
    case "pulse": { A?.pulse(e.by, e.id); if (e.id === "me" || e.by === "me") FX.play("pulse"); const [x, y] = mateXY(e.id); FX.number(x, y - 20, `+${e.amt}`, { size: 16, color: "#7ee29d" }); break; }
    case "release": { A?.release(e.id, e.freed); if (e.freed) { FX.play("release"); const [x, y] = mateXY(e.id); FX.number(x, y - 28, "Free!", { size: 22, grad: ["#ffffff", "#c9a6ff"] }); } break; }
    case "hurt": {
      A?.hurt(e.id);
      const [x, y] = mateXY(e.id); FX.number(x, y - 20, `-${e.amt}`, { size: 22, color: "#ff6b78" });
      if (e.id === "me") { FX.flash($("#arena")); FX.play("hurt"); FX.buzz(40); }
      break;
    }
    case "dodge": { const [x, y] = mateXY(e.id); FX.number(x, y - 20, "Dodge", { size: 20, color: "#9af0ff" }); break; }
    case "shield": FX.play("shield"); A?.shield(e.ids, 6 + (R.members.find((m) => m.id === e.by)?.perks.shield || 0)); break;
    case "swing": { FX.play("swing"); A?.heroAttack(e.by, { big: true }); const [x, y] = mateXY(e.by); FX.number(x, y - 30, "Big swing!", { size: 22, grad: ["#fff3a0", "#ff7a3d"] }); break; }
    case "heal": { FX.play("heal"); A?.heal(e.by, e.id); const [x, y] = mateXY(e.id); if (!A) FX.heal(x, y); FX.number(x, y - 26, `+${e.amt}`, { size: 22, color: "#7ee29d" }); break; }
    case "down": { FX.play("down"); A?.down(e.id); const [x, y] = mateXY(e.id); FX.number(x, y - 20, "Down", { size: 22, color: "#ff6b78" }); FX.sparks(x, y, "#ff6b78", 16, 300); break; }
    case "secondWind": { const [x, y] = mateXY(e.id); FX.number(x, y - 26, "Second wind", { size: 20, grad: ["#ffffff", "#7ee29d"] }); FX.play("revive"); break; }
    case "revive": FX.play("revive"); for (const id of e.ids) { A?.revive(id); const [x, y] = mateXY(id); FX.heal(x, y); } banner("Back up!"); break;
    case "phase": FX.play("phase"); FX.music(true, e.phase); A?.phase(e.phase); $("#arena").classList.toggle("p2", e.phase === 2); $("#arena").classList.toggle("p3", e.phase === 3); banner(e.phase === 2 ? "Phase 2" : "Enraged", e.phase === 2 ? "It hits harder" : "It's fast now"); FX.shake($("#shake"), 12, 600); break;
    case "feastEnd": if (e.healed) { FX.number(bx, by - 40, `+${fmt(e.healed)}`, { size: 30, color: "#7ee29d" }); FX.play("heal"); } else { FX.number(bx, by - 40, "Interrupted", { size: 26, grad: ["#fff3a0", "#ff7a3d"] }); FX.play("combo"); } break;
    case "trivia": FX.play("warn"); break;
    case "answered": if (e.id !== "me") FX.play(e.valid ? "tap" : "blocked"); break;
    case "triviaDone": FX.play(e.failed ? "wrong" : "right"); if (e.dive) { FX.number(bx, by, `-${fmt(e.dive)}`, { size: 38, grad: ["#c8f7ff", "#2bb3ff"] }); FX.sparks(bx, by, "#6fd4ff", 24, 600); bossHurt(true); } break;
    case "paralysed": FX.play("stun"); banner("Paralysed", `${fmt(G.RULES.paralysedSteps)} steps down tomorrow`); break;
  }
}
function paintRaid() {
  const v = V.raid, R = v.R, B = R.boss, me = R.members.find((m) => m.id === "me");
  const clock = $("#r-clock"); clock.textContent = mmss(R.dur - R.t); clock.parentElement.classList.toggle("low", R.dur - R.t <= 30);
  setBar($("#r-hp"), B.hp / B.max, `${fmt(B.hp)} / ${fmt(B.max)}`);
  const pct = Math.ceil((B.hp / B.max) * 10) / 10;
  if (!v.A && pct !== v.bossPct && $("#boss")) { v.bossPct = pct; $("#boss").innerHTML = Walker.boss(B.hp / B.max, false); }
  const tele = $("#tele"), tt = tele.querySelector(".tt"), cdbar = tele.querySelector(".cd");
  if (R.grab) {
    const who = R.members.find((m) => m.id === R.grab.id);
    tele.className = "tele grab";
    tt.innerHTML = `${esc(B.attacks.grab || "Grab")}: ${esc(who?.you ? "you" : who?.name || "")}<small>${fmt(R.grab.dealt)} / ${fmt(R.grab.need)} to break free</small>`;
    cdbar.style.width = `${Math.max(0, (R.grab.until - R.t) / 10) * 100}%`;
  } else if (B.feast) {
    tele.className = "tele feast";
    tt.innerHTML = `${esc(B.attacks.feast)}<small>${fmt(B.feast.dealt)} / ${fmt(B.feast.need)} damage</small>`;
    cdbar.style.width = `${Math.max(0, (B.feast.until - R.t) / 6) * 100}%`;
  } else if (B.next && R.t >= B.next.warnAt) {
    const a = G.ATTACKS[B.next.type], total = B.next.at - B.next.warnAt;
    const N = B.next, need = a.cut ? G.interruptNeed(R, N.type) : 0;
    tele.className = `tele hot ${N.staggered ? "staggered" : ""}`;
    const meter = a.cut && !N.staggered && R.members.some((m) => m.alive && m.pos === "mid") ? ` · middle ${Math.min(100, Math.round((N.mid / need) * 100))}% to ${a.stop ? "stop" : "stagger"}` : N.staggered ? (N.cancel ? " · stopped" : " · staggered") : "";
    tt.innerHTML = `${esc(B.attacks[N.type] || a.label)}<small>${esc(a.what)}${meter} · ${Math.max(0, N.at - R.t).toFixed(1)}s</small>`;
    cdbar.style.width = `${Math.max(0, (B.next.at - R.t) / total) * 100}%`;
  } else {
    tele.className = "tele idle";
    tt.innerHTML = `Phase ${B.phase}<small>watching for its next move</small>`;
    cdbar.style.width = "0";
  }
  paintBuffs(R);
  for (const m of R.members) {
    const el = mateEl(m.id); if (!el) continue;
    const f = m.hp / m.max;
    el.classList.toggle("dead", !m.alive);
    if (v.A) {
      // Floating nameplates above each walker's head.
      const pt = v.A.screenOf(m.id, 1.05);
      if (pt) el.style.transform = `translate(${pt[0]}px, ${pt[1]}px) translate(-50%, -100%)`;
      const bar = el.querySelector("s");
      bar.style.width = `${f * 100}%`;
      bar.style.background = f > 0.5 ? "var(--green)" : f > 0.25 ? "var(--gold)" : "var(--red)";
      const st = !m.alive ? "skull" : R.grab?.id === m.id ? "lock" : R.t < m.stunUntil ? "bolt" : R.t < m.dotUntil ? "fire" : R.t < m.slimeUntil ? "warning" : R.t < m.shieldUntil ? "guard" : m.swing ? "bigSwing" : (m.sp || 0) >= G.RULES.spMax ? "star" : "";
      const stEl = el.querySelector(".st");
      if (stEl.dataset.s !== st) { stEl.dataset.s = st; stEl.innerHTML = st ? ic(st) : ""; }
    }
  }
  // Ability button: icon and label follow your row; a dark sweep shows the cooldown.
  const ab = $("#ab"), p = G.posOf(me.pos), cd = Math.max(0, me.cdUntil - R.t), total = G.abilityCd(me);
  if (v.abRow !== me.pos) { v.abRow = me.pos; ab.querySelector(".ic-slot").innerHTML = ic(ROW_ICON[me.pos]); ab.querySelector(".al").textContent = p.ability; }
  ab.querySelector(".secs").textContent = cd > 0 ? Math.ceil(cd) : "";
  ab.querySelector(".ic-slot").style.opacity = cd > 0 ? 0.25 : 1;
  ab.style.setProperty("--cd", `${cd > 0 ? (cd / total) * 360 : 0}deg`);
  ab.disabled = cd > 0 || !me.alive;
  ab.classList.toggle("ready", cd <= 0 && me.alive && R.t >= me.stunUntil);
  const sp = $("#sp"), S = G.specialOf(me), chg = Math.min(1, (me.sp || 0) / G.RULES.spMax);
  if (v.spCls !== me.cls) { v.spCls = me.cls; sp.querySelector(".ic-slot").innerHTML = ic(S.icon); sp.querySelector(".al").textContent = S.short; sp.setAttribute("aria-label", `${S.name}: ${S.what}`); sp.style.setProperty("--sc", SPECIAL_COL[me.cls] || "#ffd166"); }
  sp.style.setProperty("--sp", `${chg * 360}deg`);
  sp.querySelector(".pct").textContent = chg < 1 ? `${Math.floor(chg * 100)}%` : "";
  const spReady = chg >= 1 && me.alive && R.t >= me.stunUntil && R.t >= me.moveUntil;
  sp.disabled = !spReady; sp.classList.toggle("ready", spReady);
  if (spReady && !v.spToast) { v.spToast = true; FX.play("combo"); toast(`${S.name} is ready: ${S.what}`); }
  if (!spReady) v.spToast = false;
  document.querySelectorAll("[data-move]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.move === me.pos)));
  if (!me.alive) hint(`${ic("skull")} You're down. Answer your question`);
  else if (R.grab?.id === me.id) hint(`${ic("lock")} Grabbed! Your squad has to hit it to free you`);
  else if (R.t < me.stunUntil) hint(`${ic("bolt")} Paralysed`);
  else if (R.t < me.moveUntil) hint(`${ic("arrowRight")} Moving rows`);
  else if (B.hidden) hint(`${ic("eye")} It's vanished. It'll go for the weakest`);
  else if (me.pos !== me.home && me.botBackAt && R.t < me.botBackAt + 6) hint(`${ic("arrowRight")} Blown out of place: tap ${G.posOf(me.home).label} to get back`);
  else if (R.t < me.slimeUntil) hint(`${ic("warning")} Slimed: half damage. Move rows or get healed`);
  else if (me.swing) hint(`${ic("fire")} Big swing: ${me.swing} hits left`);
  else hint(v.taps >= 6 ? null : `${ic("target")} Tap the boss`);
  paintCombo(me.combo, 1 + me.combo / (G.RULES.comboMax * 2));
  $("#feed").innerHTML = R.log.slice(0, 2).map((l) => `<div class="${l.kind}">${esc(l.text)}</div>`).join("");
  const veil = $("#veil");
  const want = me.alive && R.t < me.stunUntil ? "stun" : !me.alive ? "down" : "";
  if (veil.dataset.s !== want || want === "stun") {
    veil.dataset.s = want;
    veil.innerHTML = want === "stun" ? `<div class="veil stun"><b class="ol">Paralysed<br>${Math.ceil(me.stunUntil - R.t)}s</b></div>` : want === "down" ? '<div class="veil down"></div>' : "";
  }
  paintTrivia();
}
function paintTrivia() {
  const v = V.raid, R = v.R, T = R.trivia, box = $("#trivia");
  if (!T) { if (box.innerHTML) box.innerHTML = ""; v.q = null; return; }
  const mineP = T.per.me, Q = mineP.q, key = `${R.triviaRuns}`;
  if (v.q !== key) {
    v.q = key; v.ticked = 0; v.qAt = performance.now();
    setTimeout(() => { if (v.q === key) for (const b of document.querySelectorAll("#tv-opts .tv-opt.wait")) b.classList.remove("wait"); }, 1000);
    box.innerHTML = `<div class="trivia"><div class="tt"><div><div class="caps">Squad question · ${esc(Q.kind === "maths" ? "Maths" : "Science")}<span class="tv-paused">Fight paused</span></div><div class="tiny" style="color:rgba(255,255,255,.7);margin-top:3px">${Object.keys(T.per).length === 1 ? "Right: they're back up. Wrong: you're paralysed" : `${Math.round(G.RULES.triviaFailShare * 100)}% of the squad wrong = everyone paralysed`}</div></div><div class="ring" id="tv-clock"><span></span></div></div>
      <h3 class="ol-sm">${esc(Q.q)}</h3>
      <div class="tv-opts" id="tv-opts">${(Q.opts || []).map((o, i) => `<button type="button" class="tv-opt wait" data-act="tv-pick" data-i="${i}"><b>${"ABCD"[i]}</b><span>${esc(Q.kind === "maths" ? Number(o).toLocaleString("en-GB") : o)}</span></button>`).join("")}</div>
      <div class="verdict" id="tv-verdict"></div>
      <div class="votes" id="tv-votes"></div></div>`;
  }
  const left = Math.max(0, mineP.until - R.t);
  const clock = $("#tv-clock");
  clock.style.setProperty("--t", left / mineP.secs); clock.classList.toggle("low", left <= 5 && !mineP.ans);
  clock.querySelector("span").innerHTML = mineP.ans ? ic("check") : Math.ceil(left);
  if (!mineP.ans && left <= 5 && Math.ceil(left) !== v.ticked) { v.ticked = Math.ceil(left); FX.play("tick"); }
  const wrong = Object.values(T.per).filter((p) => p.ans && !p.ans.valid).length;
  $("#tv-votes").innerHTML = R.members.map((m) => {
    const a = T.per[m.id].ans;
    return `<span class="vote ${a ? (a.valid ? "ok" : "no") : ""}">${esc(m.you ? "You" : m.name)} ${a ? ic(a.valid ? "check" : "close") : "…"}</span>`;
  }).join("") + `<span class="vote" style="background:none">${wrong} of ${R.members.length} wrong</span>`;
  const mine = mineP.ans;
  if (mine) {
    for (const b of document.querySelectorAll("#tv-opts .tv-opt")) {
      const o = Q.opts[+b.dataset.i];
      b.disabled = true; b.classList.toggle("pick", o === mine.text); b.classList.toggle("ok", o === Q.good); b.classList.toggle("no", o === mine.text && !mine.valid);
    }
    $("#tv-verdict").innerHTML = `<b>${mine.valid ? "Right." : mine.text ? "Wrong." : "Out of time."}</b> <span class="muted">Waiting for the squad…</span>`;
  }
}
function raidTap(e) {
  const v = V.raid; if (!v) return;
  const hit = G.raidTap(v.R, "me");
  if (!hit) return;
  v.taps++;
  const [x, y] = FX.local(e.clientX, e.clientY);
  if (hit.miss) { FX.number(x, y, "Miss", { size: 18, color: "#b9c8ff" }); FX.play("blocked"); return; }
  FX.tapHit(x, y, { crit: hit.crit, dmg: hit.dmg, color: hit.swing ? "#ff9f43" : "#ffd166" });
  FX.play(hit.crit || hit.swing ? "crit" : "hit");
  if (hit.crit || hit.swing) { FX.shake($("#shake"), hit.swing ? 9 : 5, 180); FX.buzz(18); } else FX.buzz(5);
  v.A?.heroAttack("me", { crit: hit.crit, big: hit.swing });
  bossHurt(hit.crit || hit.swing);
}
function finishRaid() {
  const v = V.raid; if (!v) return;
  clearInterval(v.timer);
  v.A?.dispose();
  FX.destroy();
  V.result = { kind: "raid", R: v.R, banked: false };
  V.raid = null; V.view = "result";
  render();
  FX.play(v.R.result.how === "won" ? "win" : "lose");
}

// ---------- results ----------
function renderResult() {
  const res = V.result;
  let body, won, title, sub, amount;
  if (res.kind === "tax") {
    const r = res.r; won = r.beaten; amount = r.net;
    title = won ? "Victory" : "Taxed";
    sub = `${fmt(r.taps)} taps · ${r.crits} crits · ${r.weak} weak-spot hits · ${r.receipts} receipt${r.receipts === 1 ? "" : "s"}`;
    body = `<section class="panel">
        <div class="rline plus"><span>Earned from steps</span><span class="rv">+${effortTag(r.earned)}</span></div>
        <div class="rline minus"><span>Taxman took · ${Math.round(r.taxRate * (1 - r.knocked) * 100)}%</span><span class="rv">−${effortTag(r.taxed)}</span></div>
        <div class="rline plus"><span>Stolen back · ${Math.round(r.stealPct * 100)}%</span><span class="rv">+${effortTag(r.stolen)}</span></div>
        <div class="rline total"><span class="disp" style="font-size:18px">You keep</span><span class="rv">${coin(26)}<span id="count">0</span></span></div>
      </section>`;
  } else {
    const R = res.R, out = R.result, mine = out.shares.find((s) => s.id === "me"), T = R.lastTrivia;
    won = out.how === "won"; amount = mine.total;
    title = { won: "Victory", timeout: "Time up", wiped: "Defeat" }[out.how];
    sub = `${esc(R.boss.name)} · ${Math.round(out.frac * 100)}% dealt in ${mmss(R.t)}${R.triviaRuns ? ` · ${R.triviaRuns} trivia round${R.triviaRuns === 1 ? "" : "s"}` : ""}`;
    body = `${out.paralysed ? `<section class="panel" style="border-color:var(--red)"><div class="row">${ic("bolt")}<b class="disp">Paralysed.</b><span class="small muted">Everyone starts tomorrow ${fmt(G.RULES.paralysedSteps)} steps down.</span></div></section>` : ""}
      <section class="panel"><table class="rtable"><tr><th>Squad</th><th>Steps</th><th>Damage</th><th>Taps/s</th><th>Loot</th><th>Tax</th></tr>
        ${[...out.shares].sort((a, b) => b.weekSteps - a.weekSteps).map((s) => `<tr class="${s.id === "me" ? "me" : ""}"><td>${s.title === "top" ? ic("crown") + " " : s.title === "last" ? ic("warning") + " " : ""}${esc(s.id === "me" ? "You" : s.name)}</td><td>${fmt(s.weekSteps / 1000)}k</td><td>${fmt(s.dmg)}</td><td>${(s.tps ?? 0).toFixed(1)}</td><td>${fmt(s.reward)}</td><td style="color:${s.tax > 0 ? "var(--green)" : s.tax < 0 ? "var(--red)" : "inherit"}">${s.tax > 0 ? "+" : s.tax < 0 ? "−" : ""}${s.tax ? fmt(Math.abs(s.tax)) : "–"}</td></tr>`).join("")}</table>
        ${out.settle ? `<p class="small muted" style="margin:10px 0 0">${ic("coins")} Weekly settlement: ${esc(out.shares.find((x) => x.id === out.settle.from).id === "me" ? "you" : out.shares.find((x) => x.id === out.settle.from).name)} (lowest walker) paid ${esc(out.shares.find((x) => x.id === out.settle.to).id === "me" ? "you" : out.shares.find((x) => x.id === out.settle.to).name)} ${fmt(out.settle.amount)} Efforts.</p>` : ""}</section>
      ${T ? `<section class="panel"><div class="ptitle"><h2 class="ol-sm">Last trivia · ${T.n - T.wrong}/${T.n} right</h2>${T.failed ? `<span class="side chip red">Paralysed</span>` : `<span class="side chip green">Passed</span>`}</div>
        ${T.results.map((q) => `<div class="rline"><span class="grow"><b>${esc(q.id === "me" ? "You" : q.name)}</b> · ${esc(q.q)}<br><span class="small muted">“${esc(q.ans.text || "no answer")}”${!q.ans.valid && q.right ? ` · answer: ${esc(q.right)}` : ""}</span></span><span class="rv" style="color:${q.ans.valid ? "var(--green)" : "var(--red)"}">${ic(q.ans.valid ? "check" : "close")}</span></div>`).join("")}</section>` : ""}
      <section class="panel"><div class="rline total" style="border-top:0;margin-top:0"><span class="disp" style="font-size:18px">Your share</span><span class="rv">${coin(26)}<span id="count">0</span></span></div>
        ${won ? `<div class="small muted">Next Sunday: ${esc(G.bossFor(R.tier + 1).name)}</div>` : ""}</section>`;
  }
  const p = G.levelProgress(L.xp);
  $("#app").innerHTML = `<div class="results ${won ? "" : "lost"}" id="arena"><div class="inner">
    <div class="ribbon ol">${title}</div>
    <div class="subline">${sub}</div>
    <div class="stack">${body}
      <section class="panel"><div class="row spread"><b class="disp" style="font-size:17px">Level ${p.lvl}</b><span class="small muted">+${fmt(Math.max(0, xpFor(res)))} XP</span></div><div class="xp" style="height:10px"><i style="width:${p.pct * 100}%"></i></div><div id="lvlup"></div></section>
      <button class="btn gold xl block" data-act="collect">${ic("coins")} Collect</button>
    </div></div></div>`;
  countUp($("#count"), amount);
  FX.init($("#arena"));
  if (won) setTimeout(() => FX.confetti(140), 250);
}
// XP: what you bank, plus a little for raid damage.
function xpFor(res) {
  if (res.kind === "tax") return res.r.net;
  const mine = res.R.result.shares.find((s) => s.id === "me");
  return mine.reward + mine.dmg / 1000;
}
function countUp(el, to) {
  const start = performance.now(), dur = 900;
  const step = (now) => { const k = Math.min(1, (now - start) / dur), v = Math.round(to * (1 - (1 - k) ** 3)); el.textContent = (v < 0 ? "−" : "") + fmt(Math.abs(v)); if (k < 1) requestAnimationFrame(step); else FX.play(to < 0 ? "lose" : "coin"); };
  requestAnimationFrame(step);
}
function collect() {
  const res = V.result;
  if (!res || res.banked) return;
  res.banked = true;
  let amount, text;
  if (res.kind === "tax") {
    const r = res.r; amount = r.net; L.debt = 0;
    text = `Taxman: earned ${r.earned}, taxed ${r.taxed}, stole ${r.stolen}`;
  } else {
    const out = res.R.result, mine = out.shares.find((s) => s.id === "me");
    amount = mine.total;
    if (out.paralysed) L.debt = G.RULES.paralysedSteps;
    if (out.how === "won") L.tier = res.R.tier + 1;
    text = `${res.R.boss.name}: ${{ won: "won", timeout: "out of time", wiped: "wiped" }[out.how]}${out.paralysed ? ", paralysed" : ""}`;
  }
  L.wallet = Math.max(0, L.wallet + amount);
  const ups = gainXp(xpFor(res));
  addHistory(text, amount);
  save();
  const btn = $("[data-act=collect]"), [x, y] = FX.centre(btn);
  FX.coins(x, y, 30, x, -40); FX.play("coin");
  const p = G.levelProgress(L.xp);
  $(".results .xp i").style.width = `${p.pct * 100}%`;
  if (ups) { $("#lvlup").innerHTML = `<div class="lvlup ol">Level ${p.lvl}!</div>`; FX.play("levelup"); FX.confetti(100); }
  btn.innerHTML = `Continue ${ic("arrowRight")}`;
  btn.dataset.act = "back";
}

// ---------- my walker from the app ----------
async function useMyWalker() {
  let token = null;
  try { token = JSON.parse(localStorage.getItem("ef_token")); } catch { /* none */ }
  if (!token) return toast("Open the Effort app on this device first, then come back.");
  try {
    const res = await fetch(`${API}/me`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const d = await res.json();
    if (!d.ok || !d.player?.character) return toast("Your account doesn't have a walker yet.");
    L.answers = d.player.character; L.name = d.player.name; L.fromApp = true; L.pos = null;
    save(); render(); toast(`Playing as ${d.player.name}`);
  } catch { toast("Couldn't reach the server."); }
}

// ---------- events ----------
document.addEventListener("pointerdown", (e) => {
  FX.unlock();
  if (!e.target.closest("#stage")) return;
  e.preventDefault();
  if (V.view === "tax") taxTap(e);
  else if (V.view === "raid") raidTap(e);
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-form=answer]");
  if (!f || !V.raid) return;
  e.preventDefault();
  const text = $("#tv-in").value.trim();
  if (!text) return;
  const res = G.raidAnswer(V.raid.R, "me", text);
  if (res) FX.play(res.valid ? (res.rarity === 3 ? "rare" : "right") : "wrong");
  paintTrivia();
});
document.addEventListener("click", (e) => {
  if (e.target.id === "sheet") { $("#sheet").hidden = true; return; }
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.act === "tv-pick" && V.raid?.R?.trivia?.per.me && !V.raid.R.trivia.per.me.ans && performance.now() - (V.raid.qAt || 0) >= 1000) {
    const res = G.raidAnswer(V.raid.R, "me", V.raid.R.trivia.per.me.q.opts[+d.i]);
    if (res) FX.play(res.valid ? "right" : "wrong");
    paintTrivia(); return;
  }
  if (d.tab) { V.tab = d.tab; render(); window.scrollTo(0, 0); FX.play("tap"); return; }
  if (d.pos) { L.pos = d.pos; save(); render(); return; }
  if (d.bots) { L.bots = Number(d.bots); save(); render(); return; }
  if (d.pace) { L.botPace = d.pace; save(); render(); return; }
  if (d.botgear) { L.botGear = d.botgear; save(); render(); return; }
  if (d.raidmin) { L.raidMin = Number(d.raidmin); save(); render(); return; }
  if (d.shoptab) { L.shopTab = d.shoptab; save(); render(); return; }
  if (d.item) { itemSheet(d.item, d.deal === "1"); FX.play("tap"); return; }
  if (d.buy) {
    const item = G.itemById(d.buy), price = G.priceOf(item, d.deal === "1");
    if (L.wallet < price || item.id in L.inv) return;
    L.wallet -= price; L.inv[item.id] = 0; L.equipped[item.slot] = item.id;
    addHistory(`Bought ${item.name}`, -price); save(); FX.play("buy"); render(); itemSheet(item.id, false); toast(`${item.name} equipped`);
    return;
  }
  if (d.upgrade) {
    const item = G.itemById(d.upgrade), cost = G.upgradeCost(item, L.inv[item.id]);
    if (L.wallet < cost || L.inv[item.id] >= G.RULES.upgradeMax) return;
    L.wallet -= cost; L.inv[item.id]++;
    addHistory(`Upgraded ${item.name} to +${L.inv[item.id]}`, -cost); save(); FX.play("levelup"); render(); itemSheet(item.id, false);
    return;
  }
  if (d.equip) { const it = G.itemById(d.equip); L.equipped[it.slot] = it.id; save(); FX.play("buy"); render(); itemSheet(it.id, false); return; }
  if (d.unequip) { delete L.equipped[d.unequip]; save(); render(); $("#sheet").hidden = true; return; }
  if (d.move && V.raid) { G.raidMove(V.raid.R, "me", d.move); FX.play("tap"); return; }
  switch (d.act) {
    case "close-sheet": $("#sheet").hidden = true; break;
    case "camp-day": { const r = LabCamp.nextDay(Number(d.n)); CampUI.load(); toast(`${r.e} for walking${r.pay ? `, ${r.pay} from the allotments` : ""}. ${r.kept}% stood`); break; }
    case "camp-coins": L.wallet += 1000; save(); CampUI.load(); break;
    case "camp-reset": LabCamp.reset(); L.wallet = window.Camp.START_EFFORTS; save(); localStorage.removeItem("ef_lab_campIntro"); CampUI.reset(); render(); break;
    case "mute": FX.setMuted(!FX.muted); render(); break;
    case "tax": startTax(Number(d.sec)); break;
    case "skip-tax": {
      const S = taxSetup();
      const taxed = Math.round(S.efforts * S.taxRate), net = S.efforts - taxed;
      L.wallet += net; L.debt = 0; gainXp(net); addHistory(`Paid the Taxman ${taxed} of ${S.efforts}`, net); save(); render(); toast(`Kept ${net} Efforts`);
      break;
    }
    case "tax-stop": if (V.tax) finishTax(); break;
    case "raid": startRaid(); break;
    case "tier-up": L.tier++; save(); render(); break;
    case "tier-down": L.tier = Math.max(1, L.tier - 1); save(); render(); break;
    case "ability": if (V.raid) G.raidAbility(V.raid.R, "me"); break;
    case "special": if (V.raid) G.raidSpecial(V.raid.R, "me"); break;
    case "raid-quit": if (V.raid && confirm("End the raid now? It counts as running out of time.")) V.raid.R.dur = V.raid.R.t; break;
    case "collect": collect(); break;
    case "back": FX.destroy(); V.result = null; V.view = "main"; render(); window.scrollTo(0, 0); break;
    case "reroll": L.answers = Walker.fallbackAnswers("lab-" + Math.floor(Math.random() * 1e9)); L.name = "You"; L.fromApp = false; L.pos = null; save(); render(); break;
    case "use-mine": useMyWalker(); break;
    case "cheat": L.wallet += 5 * PER_E(); addHistory("Playtest top-up", 5 * PER_E()); save(); FX.play("coin"); render(); break;
    case "cheat-lvl": case "cheat-lvl5": { const to = level() + (d.act === "cheat-lvl" ? 1 : 5); L.xp = Math.max(L.xp, G.xpFor(to)); save(); FX.play("levelup"); render(); toast(`Level ${level()}`); break; }
    case "reset-knobs": L.rules = {}; G.setRules({}); save(); render(); toast("Numbers back to default"); break;
    case "copy-knobs": {
      const changed = Object.entries(L.rules).filter(([k, v]) => v !== G.DEFAULT_RULES[k]).map(([k, v]) => `${k}: ${v} (default ${G.DEFAULT_RULES[k]})`).join("\n") || "No changes";
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(changed).then(() => toast("Copied"), () => prompt("Copy this", changed));
      else prompt("Copy this", changed);
      break;
    }
    case "reset-lab": if (confirm("Reset the lab? Your wallet, level, gear and history on this device are wiped.")) { const keep = L.rules; L = { ...fresh(), rules: keep }; save(); render(); } break;
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (["steps", "scroll", "week"].includes(t.dataset.input)) {
    const k = t.dataset.input;
    L[k] = Number(t.value); save();
    $(`#o-${k}`).firstChild.textContent = k === "scroll" ? L.scroll : fmt(L[k]);
    $("#day-tiles").innerHTML = dayTiles();
    $("#week-panel").outerHTML = weekPanel();
    syncSliders();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-toggle3d]")) { L.no3d = !e.target.checked; save(); return; }
  const k = e.target.dataset.knob;
  if (!k) return;
  const n = Number(e.target.value);
  const mustBePositive = ["xpPerLevel", "stepsPerEffort", "effortsPerEndeavour", "dailyWindowMin", "raidAtkEvery", "taxmanBaseHp", "raidHpBase", "triviaSeconds", "comboWindowMs"];
  if (!Number.isFinite(n) || n < 0 || (n === 0 && mustBePositive.includes(k))) { e.target.value = G.RULES[k]; return toast(n === 0 ? "That one can't be zero" : "Needs a number of zero or more"); }
  L.rules[k] = n; G.setRules(L.rules); save();
  const y = window.scrollY; render(); window.scrollTo(0, y);
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) $("#sheet").hidden = true; });

// The Lab is the owner's: check who this phone is signed in as before opening it.
const OWNER_ID = "ff9cc9b5-b51a-4643-a779-63ed178862f9";
(async () => {
  let ok = false;
  try {
    const t = JSON.parse(localStorage.getItem("ef_token"));
    if (t) ok = (await (await fetch(`${API}/game`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t }) })).json())?.me?.id === OWNER_ID;
  } catch { /* not signed in, or offline */ }
  if (ok || ["localhost", "127.0.0.1"].includes(location.hostname)) return render();
  $("#app").innerHTML = `<div class="boot"><div class="logo ol">EFFORT</div><p class="muted">The Lab is only open to the game's owner.</p><a class="btn gold" href="./">Back to the game</a></div>`;
})();
})();
