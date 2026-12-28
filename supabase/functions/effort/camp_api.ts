// Last Light: camps, the 10pm horde, raids and the clan table. The rules and the battle are docs/camp.js, the same file
// the phone runs (kept in app_files, see rules.ts). Open to a squad from groups.camp_from.
//   POST /camp        your camp, tonight, last night, who you can raid, the table. Opens the camp the first time
//   POST /camp_act    { v, action } build, upgrade, hq, move or sell. v is the version you were looking at
//   POST /camp_raid   { target, v, side, packs } raid a copy of a friend's camp
//   POST /camp_view   { id } a squad mate's camp and their last night
//   POST /camp_seen   { day } you've watched that night
//   POST /camp_night  the scheduled job (needs the cron key): runs the horde for every squad once it's past 10pm in the UK
// deno-lint-ignore-file no-explicit-any
type Any = any;
const TZ = "Europe/London", DAY_MS = 86400000, HOUR = 22, LATE_DAYS = 14, CATCH_UP = 3, SEASON_WEEKS = 4, SALVAGE = 40;
const ROUTES = new Set(["camp", "camp_act", "camp_raid", "camp_view", "camp_seen"]);
export const isCampRoute = (a: string) => ROUTES.has(a);

const localDate = (t: number, tz = TZ) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
const addDays = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
const mondayOf = (day: string) => addDays(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
const hourIn = (t: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(t));
const range = (a: string, b: string) => { const o: string[] = []; for (let d = a; d <= b && o.length < 400; d = addDays(d, 1)) o.push(d); return o; };
const later = (...d: string[]) => d.sort().at(-1)!;
// hh:00 in the UK on a day, whichever side of a clock change it falls.
export const ukTime = (day: string, hh: number) => { const base = Date.parse(`${day}T${String(hh).padStart(2, "0")}:00:00Z`); return [base, base - 3600000].find((t) => hourIn(t) === hh && localDate(t) === day) ?? base; };
// The last day whose horde has been and gone.
export const lastNight = (now: number) => { const d = localDate(now); return now >= ukTime(d, HOUR) ? d : addDays(d, -1); };
const must = ({ data, error }: Any) => { if (error) throw error; return data; };

export const campOn = (squad: Any, now: number) => !!squad?.group.camp_from && localDate(now) >= squad.group.camp_from;
// Someone without a squad still gets a camp, the nightly horde and three made-up camps to raid, from RULES.campsFrom.
export const solo = (player: Any, G: Any) => ({ key: player.id, group: { id: null, code: "solo", camp_from: G.RULES.campsFrom ?? null }, members: [{ ...player, joined_at: player.created_at }] });

// Steps pay from camp_from on. A day that syncs late, or keeps climbing, is topped up for two weeks; one that's
// corrected down keeps what it paid.
export async function payWalks(db: Any, C: Any, player: Any, from: string, now: number) {
  const today = localDate(now, player.tz || TZ), a = later(from, localDate(Date.parse(player.created_at), player.tz || TZ), addDays(today, -LATE_DAYS));
  const [steps, had] = await Promise.all([
    db.from("daily_steps").select("day,steps").eq("player_id", player.id).gte("day", a).lte("day", today),
    db.from("ledger").select("kind,ref,amount").eq("player_id", player.id).in("kind", ["walk", "day", "tax"]).gte("ref", a),
  ]);
  // A day the old game paid (they weren't in this squad yet) isn't paid again.
  const paid = Object.fromEntries(must(had).filter((r: Any) => r.kind === "walk").map((r: Any) => [r.ref, r.amount])), old = new Set(must(had).filter((r: Any) => r.kind !== "walk").map((r: Any) => r.ref));
  const rows = must(steps).map((r: Any) => ({ day: r.day, e: C.pay(r.steps), steps: r.steps })).filter((r: Any) => !old.has(r.day) && r.e > (paid[r.day] ?? 0))
    .map((r: Any) => ({ player_id: player.id, kind: "walk", ref: r.day, amount: r.e, xp: r.e, note: `${r.steps.toLocaleString("en-GB")} steps` }));
  if (rows.length) must(await db.from("ledger").upsert(rows, { onConflict: "player_id,kind,ref" }));
  return rows.length;
}

const campOf = (r: Any) => ({ hq: r.hq, n: r.n, b: r.b });
// The horde for one day, for everyone in the squad with a camp. Safe to run twice: the first result stands, and what's
// paid is read back from it.
export async function runNight(db: Any, { C, G, inv }: Any, squad: Any, day: string, now: number) {
  const ids = squad.members.map((m: Any) => m.id), at = ukTime(day, HOUR);
  const [camps, had] = await Promise.all([db.from("camps").select("*").in("player_id", ids), db.from("camp_nights").select("player_id").in("player_id", ids).eq("day", day)]);
  const done = new Set(must(had).map((r: Any) => r.player_id)), due = must(camps).filter((c: Any) => !done.has(c.player_id) && Date.parse(c.created_at) < at);
  if (due.length) {
    const who = due.map((c: Any) => c.player_id);
    const [steps, scroll, gear] = await Promise.all([
      db.from("daily_steps").select("player_id,steps").in("player_id", who).eq("day", day),
      db.from("daily_scroll").select("player_id,minutes,auto_minutes").in("player_id", who).eq("day", day),
      inv(who),
    ]);
    const rows = due.map((c: Any) => {
      const p = squad.members.find((m: Any) => m.id === c.player_id), sc = must(scroll).find((r: Any) => r.player_id === p.id), st = must(steps).find((r: Any) => r.player_id === p.id)?.steps ?? 0;
      // Linked and nothing opened all day leaves no row at all, and that's the calmest day there is.
      const linked = p.scroll_source === "auto", mins = sc?.minutes ?? sc?.auto_minutes ?? 0, stats = G.stats(p.character || {}), camp = campOf(c);
      const o = C.night({ camp, squad: squad.key, day, monday: mondayOf(day), cls: G.classOf(stats).id, calm: linked && G.overBudget(st, mins) === 0, gear: gearBonus(G, p, stats, gear[p.id] ?? {}) });
      const res = C.run(o);
      return { player_id: p.id, day, o, kept: res.kept, hq: res.hq, res, pay: C.nightPay(camp, res), at: new Date(now).toISOString() };
    });
    must(await db.from("camp_nights").upsert(rows, { onConflict: "player_id,day", ignoreDuplicates: true }));
  }
  const nights = must(await db.from("camp_nights").select("player_id,pay,kept").in("player_id", ids).eq("day", day)).filter((r: Any) => r.pay > 0);
  if (nights.length) must(await db.from("ledger").upsert(nights.map((r: Any) => ({ player_id: r.player_id, kind: "night", ref: day, amount: r.pay, xp: r.pay, note: `Allotments, ${r.kept}% of the camp standing` })), { onConflict: "player_id,kind,ref", ignoreDuplicates: true }));
  return due.length;
}
// Gear adds up to 20% to your walker, and slows down the closer it gets.
function gearBonus(G: Any, p: Any, stats: Any, inv: Record<string, number>) {
  const on = Object.fromEntries(Object.entries(p.gear || {}).filter(([, id]) => (id as string) in inv)), pts = G.loadout(stats, on, inv).points;
  return G.Camp.gearFor(pts);
}

// ---------- the clan table ----------
export async function weekTable(db: Any, C: Any, squad: Any, monday: string, now: number) {
  const ids = squad.members.map((m: Any) => m.id), today = localDate(now), end = addDays(monday, 6), to = today < end ? today : end, from = addDays(monday, -60);
  const [steps, nights, raids, camps] = await Promise.all([
    Promise.all(ids.map((id: string) => db.from("daily_steps").select("day,steps").eq("player_id", id).gte("day", from).lte("day", to).order("day"))),
    db.from("camp_nights").select("player_id,day,kept").in("player_id", ids).gte("day", monday).lte("day", end),
    db.from("camp_raids").select("player_id,stars").in("player_id", ids).eq("week", monday),
    db.from("camps").select("player_id,created_at").in("player_id", ids),
  ]);
  // New means new to the game: leaving and rejoining on a Friday doesn't wipe out a slow start to the week.
  const since = (m: Any) => Math.min(Date.parse(m.joined_at), Date.parse(must(camps).find((c: Any) => c.player_id === m.id)?.created_at ?? m.joined_at));
  const rows = squad.members.map((m: Any, i: number) => {
    const all = must(steps[i]), joined = later(monday, localDate(since(m))), on = Object.fromEntries(all.map((r: Any) => [r.day, r.steps]));
    const base = C.usual(all.filter((r: Any) => r.day < monday).map((r: Any) => r.steps)), inFor = joined > end ? 0 : range(joined, end).length;
    const mine = must(raids).filter((r: Any) => r.player_id === m.id), kept = must(nights).filter((r: Any) => r.player_id === m.id).map((r: Any) => r.kept);
    const s = C.score({ days: joined > to ? [] : range(joined, to).map((d) => on[d] ?? 0), base, nights: kept, stars: mine.reduce((a: number, r: Any) => a + r.stars, 0), weekDays: inFor });
    return { id: m.id, name: m.name, fresh: inFor < 3, base, nightsIn: kept.length, raidsIn: mine.length, stars: mine.reduce((a: number, r: Any) => a + r.stars, 0), ...s };
  });
  return C.table(rows);
}
// A week closes at noon on the Monday after, so phones that sync late still count. The first person to open the app after
// that closes it, once, or that night's job does. Any week that was missed is closed too: a trophy needs all four.
export async function closeWeeks(db: Any, C: Any, squad: Any, now: number) {
  if (!squad.group.id) return;
  const first = mondayOf(squad.group.camp_from), weeks: string[] = [];
  for (let w = addDays(mondayOf(localDate(now)), -7); w >= first && weeks.length < 12; w = addDays(w, -7)) if (now >= ukTime(addDays(w, 7), 12)) weeks.push(w);
  if (!weeks.length) return;
  const had = new Set(must(await db.from("camp_weeks").select("week").eq("group_id", squad.group.id).in("week", weeks)).map((r: Any) => r.week));
  for (const w of weeks.reverse()) if (!had.has(w)) await closeWeek(db, C, squad, w, now);
}
async function closeWeek(db: Any, C: Any, squad: Any, week: string, now: number) {
  const rows = await weekTable(db, C, squad, week, now), placed = rows.filter((r: Any) => r.place);
  const { error } = await db.from("camp_weeks").insert({ group_id: squad.group.id, week, rows });
  if (error) return; // someone else closed it at the same moment
  const last = placed.length > 1 ? placed.at(-1) : null, ref = `${squad.group.code}:${week}`;
  if (last && last.total < placed[0].total) must(await db.from("ledger").upsert({ player_id: last.id, kind: "salvage", ref, amount: SALVAGE, note: "Salvage crate for last place. Chin up" }, { onConflict: "player_id,kind,ref", ignoreDuplicates: true }));
}
// Four weeks to a season, counted from the squad's first Monday. The total of their closed weeks decides it.
async function seasonFor(db: Any, squad: Any, now: number) {
  if (!squad.group.id) return null;
  const first = mondayOf(squad.group.camp_from), w = Math.round((Date.parse(mondayOf(localDate(now))) - Date.parse(first)) / (7 * DAY_MS)), n = Math.floor(w / SEASON_WEEKS);
  const closed = must(await db.from("camp_weeks").select("week,rows").eq("group_id", squad.group.id).order("week"));
  const sum = (k: number) => {
    const weeks = closed.filter((r: Any) => r.week >= addDays(first, k * 28) && r.week < addDays(first, k * 28 + 28)), t: Record<string, Any> = {};
    for (const r of weeks) for (const x of r.rows) if (!x.fresh) { const y = (t[x.id] ??= { id: x.id, name: x.name, total: 0 }); y.total = Math.round((y.total + x.total) * 10) / 10; }
    return { weeks: weeks.length, rows: Object.values(t).sort((a: Any, b: Any) => b.total - a.total) };
  };
  const trophies = []; for (let k = 0; k < n; k++) { const s = sum(k); if (s.weeks === SEASON_WEEKS && s.rows[0]) trophies.push({ season: k + 1, ...s.rows[0] }); }
  return { n: n + 1, week: (w % SEASON_WEEKS) + 1, of: SEASON_WEEKS, rows: sum(n).rows, trophies };
}

// Friends with a camp come first; a squad too small for three raids gets made-up camps near your own level.
async function targets(db: Any, C: Any, squad: Any, me: Any, week: string) {
  const ids = squad.members.map((m: Any) => m.id).filter((id: string) => id !== me.player_id), rows = ids.length ? must(await db.from("camps").select("player_id,hq,n,b,v").in("player_id", ids)) : [];
  const out = rows.map((r: Any) => ({ id: r.player_id, name: squad.members.find((m: Any) => m.id === r.player_id).name, v: r.v, camp: campOf(r) }));
  const NAMES = ["Wickes car park", "The bowls club", "Site B"];
  for (let i = 1; out.length < C.RAIDS; i++) out.push({ id: `camp-${i}`, name: NAMES[i - 1], v: 1, made: true, camp: C.sample(Math.max(1, Math.min(C.HQ_MAX, me.hq + (i === 2 ? 1 : 0))), C.seedOf(`${squad.key}:${week}:${i}`), i === 3 ? "loose" : i === 2 ? "ring" : "gap") });
  return out;
}

export async function campRoute(action: string, body: Any, { db, json, fail, player, squad: sq, G, inv, now, settleOld }: Any) {
  const C = G.Camp;
  if (!(C?.API >= 1)) return fail("Camps are down for a minute. Try again shortly", 503);
  const squad = sq ? { ...sq, key: sq.group.id } : solo(player, G);
  if (!campOn(squad, now)) return fail("Camps aren't open yet", 409);
  const from = squad.group.camp_from, today = localDate(now), monday = mondayOf(today);
  const mine = async () => must(await db.from("camps").select("*").eq("player_id", player.id).maybeSingle());
  const wallet = async () => { let s = 0; for (let a = 0; ; a += 1000) { const r = must(await db.from("ledger").select("id,amount").eq("player_id", player.id).order("id").range(a, a + 999)); for (const x of r) s += x.amount; if (r.length < 1000) return s; } };
  let camp = await mine(), opened = false;
  if (!camp) {
    await settleOld(); // the old game's last days are paid before the carry-over is worked out
    opened = must(await db.rpc("camp_open", { p_player: player.id, p_b: C.fresh().b, p_keep: C.CARRY_MAX, p_start: C.START_EFFORTS }));
    camp = await mine();
  }

  switch (action) {
    case "camp": {
      // Normally the 10pm job has done this already.
      const last = lastNight(now);
      for (const d of range(later(from, addDays(last, 1 - CATCH_UP)), last)) await runNight(db, { C, G, inv }, squad, d, now);
      await payWalks(db, C, player, from, now);
      await closeWeeks(db, C, squad, now);
      const [nights, raids, raided, foes, table, prev, season, E] = await Promise.all([
        db.from("camp_nights").select("day,o,kept,hq,res,pay,seen_at").eq("player_id", player.id).order("day", { ascending: false }).limit(1),
        db.from("camp_raids").select("target,target_name,slot,o,stars,res,at").eq("player_id", player.id).eq("week", monday).order("slot"),
        db.from("camp_raids").select("player_id,stars,o,res,at").eq("target", player.id).gte("at", new Date(now - 7 * DAY_MS).toISOString()).order("at", { ascending: false }).limit(5),
        targets(db, C, squad, camp, monday), weekTable(db, C, squad, monday, now),
        addDays(monday, -7) >= from ? weekTable(db, C, squad, addDays(monday, -7), now) : null, seasonFor(db, squad, now), wallet(),
      ]);
      const tonight = now >= ukTime(today, HOUR) ? addDays(today, 1) : today, tw = C.twistFor(mondayOf(tonight)), name = (id: string) => squad.members.find((m: Any) => m.id === id)?.name ?? "Someone";
      const done = must(raids), closed = squad.group.id ? must(await db.from("camp_weeks").select("rows").eq("group_id", squad.group.id).eq("week", addDays(monday, -7)).maybeSingle()) : null;
      return json({ ok: true, now, opened, camp: { ...campOf(camp), v: camp.v }, wallet: E, cls: G.classOf(G.stats(player.character || {})).id,
        tonight: { day: tonight, at: ukTime(tonight, HOUR), twist: tw, side: tw.id === "oneway" ? C.sideFor(squad.key, tonight) : null, sunday: C.isSunday(tonight) },
        night: must(nights)[0] ?? null, raids: done, left: C.RAIDS - done.length, targets: foes.map((t: Any) => ({ ...t, done: done.some((r: Any) => r.target === t.id) })),
        raided: must(raided).map(({ player_id, ...r }: Any) => ({ ...r, by: name(player_id) })),
        week: monday, table, lastWeek: prev ? { week: addDays(monday, -7), rows: closed?.rows ?? prev, open: !closed } : null, season });
    }
    case "camp_act": {
      if (body.v !== camp.v) return fail("Your camp changed on another phone. Have another look", 409);
      const r = C.act(campOf(camp), body.action);
      if (r.error) return fail(r.error);
      const bal = must(await db.rpc("camp_save", { p_player: player.id, p_v: camp.v, p_hq: r.camp.hq, p_n: r.camp.n, p_b: r.camp.b, p_cost: r.cost, p_note: r.note }));
      if (bal === -3) return fail("Your camp changed on another phone. Have another look", 409);
      if (bal === -1) return fail("Not enough Efforts yet");
      return json({ ok: true, camp: { ...r.camp, v: camp.v + 1 }, wallet: bal, cost: r.cost });
    }
    case "camp_raid": {
      if (!C.goodRaid(body.side, body.packs)) return fail("Pick a side and three packs");
      const done = must(await db.from("camp_raids").select("target,slot").eq("player_id", player.id).eq("week", monday));
      if (done.length >= C.RAIDS) return fail("That's your three raids. More on Monday");
      const t = (await targets(db, C, squad, camp, monday)).find((x: Any) => x.id === body.target);
      if (!t) return fail("You can't raid that camp");
      if (done.some((r: Any) => r.target === t.id)) return fail("You've raided them this week");
      if (t.v !== body.v) return fail(`${t.name} just changed their camp. Have another look`, 409);
      const o = C.raid({ camp: t.camp, seed: crypto.getRandomValues(new Uint32Array(1))[0], side: body.side, packs: body.packs }), res = C.run(o);
      const slot = [1, 2, 3].find((n) => !done.some((r: Any) => r.slot === n));
      const { error } = await db.from("camp_raids").insert({ player_id: player.id, target: t.id, target_name: t.name, week: monday, slot, o, stars: res.stars, res });
      if (error?.code === "23505") return fail("That raid's already happened");
      if (error) throw error;
      return json({ ok: true, o, res, left: C.RAIDS - done.length - 1 });
    }
    case "camp_view": {
      const m = squad.members.find((x: Any) => x.id === body.id);
      const c = m && must(await db.from("camps").select("hq,n,b,v").eq("player_id", m.id).maybeSingle());
      if (!c) return fail("They haven't opened their camp yet", 404);
      const n = must(await db.from("camp_nights").select("day,o,kept,hq,res").eq("player_id", m.id).order("day", { ascending: false }).limit(1))[0] ?? null;
      return json({ ok: true, id: m.id, name: m.name, camp: campOf(c), night: n });
    }
    case "camp_seen": {
      if (/^\d{4}-\d{2}-\d{2}$/.test(body.day ?? "")) must(await db.from("camp_nights").update({ seen_at: new Date(now).toISOString() }).eq("player_id", player.id).eq("day", body.day));
      return json({ ok: true });
    }
  }
  return null;
}

// The scheduled job. It's called at 21:00 and 22:00 UTC, so one of the two is 10pm in the UK all year round; the other
// finds nothing to do.
export async function nightJob(db: Any, squadsOf: (g: Any) => Promise<Any>, R: Any, now: number) {
  const day = lastNight(now), out = { day, squads: 0, camps: 0, failed: 0 };
  for (const g of must(await db.from("groups").select("*").lte("camp_from", day))) {
    try { const s = { ...(await squadsOf(g)), key: g.id }; out.camps += await runNight(db, R, s, day, now); await closeWeeks(db, R.C, s, now); out.squads++; }
    catch (e) { console.error("night", g.id, e); out.failed++; } // one squad's trouble mustn't cost the rest their night
  }
  return out;
}
