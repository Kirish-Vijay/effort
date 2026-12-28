// The Fitness tab: private to the player. Their squad's responses never include any of this.
//   POST /fitness        their steps history, health readings and body details
//   POST /body           save height and weight (needs consent: true the first time); also leans their class a little
//   POST /body_delete    remove them, and the lean
//   POST /health         { days: { "2026-12-27": { dist, kcal, …, hours: [24] } }, can: ["dist", …] } from the Android app.
//                        can: what it's still allowed to read. Anything saved that isn't in it is kept.
//   POST /health_consent { on } saying no deletes every reading
// deno-lint-ignore no-explicit-any
type Any = any;
const DAY_MS = 86400000, LEAN_DAYS = 28, KEEP_DAYS = 400, SEND_DAYS = 31;

// What a phone may send for a day, and the range that's believable. Anything else is dropped, never rounded into range.
export const HEALTH: Record<string, [number, number]> = {
  dist: [0, 200000],  // metres
  kcal: [0, 12000],   // burned moving, not counting rest
  active: [0, 1440],  // minutes with steps in them
  brisk: [0, 1440],   // minutes at 100 to 129 steps a minute
  vig: [0, 1440],     // minutes at 130 or more
  rhr: [25, 150],     // resting heart rate
  sleep: [0, 1440],   // minutes asleep, on the day they woke up
  vo2: [10, 95], spo2: [70, 100], floors: [0, 1000],
};
export function cleanHealth(raw: unknown, ok: (day: string) => boolean) {
  const out: Record<string, { m: Any; hours: number[] | null }> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [day, v] of Object.entries(raw as Record<string, Any>).slice(0, SEND_DAYS)) {
    if (!ok(day) || !v || typeof v !== "object") continue;
    const m: Any = {};
    for (const [k, [lo, hi]] of Object.entries(HEALTH)) { const n = v[k]; if (typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi) m[k] = Math.round(n * 10) / 10; }
    if (Array.isArray(v.ex)) {
      const ex = v.ex.filter((e: Any) => typeof e?.t === "string" && /^[a-z_ ]{2,30}$/i.test(e.t) && e.min >= 1 && e.min <= 1440).slice(0, 6).map((e: Any) => ({ t: e.t, min: Math.round(e.min) }));
      if (ex.length) m.ex = ex;
    }
    const h = v.hours, hours = Array.isArray(h) && h.length === 24 && h.every((n: Any) => Number.isFinite(n) && n >= 0 && n <= 30000) ? h.map((n: number) => Math.round(n)) : null;
    if (Object.keys(m).length || hours) out[day] = { m, hours };
  }
  return out;
}

// Height and weight each nudge two stats by a point, less than one quiz answer. Weight counts on its own rather than
// against height, so nothing like a BMI is ever worked out.
export function leanFor(cm: number, kg: number) {
  return [cm >= 181 ? "speed brains" : cm <= 164 ? "speed luck" : "", kg >= 86 ? "power guard" : kg <= 59 ? "speed luck" : ""].filter(Boolean).join(" ");
}

export async function fitnessRoute(action: string, body: Any, { db, json, fail, playerByToken, dayIsSane }: Any) {
  if (!["fitness", "body", "body_delete", "health", "health_consent"].includes(action)) return null;
  const player = await playerByToken(body.token);
  if (!player) return fail("Unknown token", 401);
  const must = ({ data, error }: Any) => { if (error) throw error; return data; };
  const now = new Date().toISOString();
  const stats = async () => must(await db.from("body_stats").select("height_cm,weight_kg,updated_at").eq("player_id", player.id).maybeSingle());
  const setLean = async (lean: string, at?: string) => {
    const { lean: _old, ...rest } = player.character ?? {};
    must(await db.from("players").update({ character: lean ? { ...rest, lean } : rest, ...(at ? { lean_at: at } : {}) }).eq("id", player.id));
  };
  // Their class changes the first time they add this, then at most once every 28 days.
  const lean = async (b: Any) => {
    if (!b || !player.character) return false;
    const want = leanFor(b.height_cm, Number(b.weight_kg)), due = !player.lean_at || Date.now() - Date.parse(player.lean_at) >= LEAN_DAYS * DAY_MS;
    if (want === (player.character.lean ?? "") || !due) return false;
    await setLean(want, now);
    return true;
  };

  switch (action) {
    case "fitness": {
      const since = new Date(Date.now() - KEEP_DAYS * DAY_MS).toISOString().slice(0, 10);
      const [steps, health, b] = await Promise.all([
        db.from("daily_steps").select("day,steps").eq("player_id", player.id).order("day", { ascending: false }).limit(1000),
        player.health_ok ? db.from("health_days").select("day,m,hours").eq("player_id", player.id).gte("day", since).order("day", { ascending: false }).limit(KEEP_DAYS) : { data: [] },
        stats(),
      ]);
      const leaned = await lean(b);
      return json({ ok: true, steps: must(steps).map((r: Any) => [r.day, r.steps]), health: must(health), healthOn: !!player.health_ok, goal: player.daily_goal,
        body: b ? { height_cm: b.height_cm, weight_kg: Number(b.weight_kg) } : null, leaned });
    }
    case "body": {
      const cm = Math.round(Number(body.height_cm)), kg = Math.round(Number(body.weight_kg) * 10) / 10;
      if (!(cm >= 100 && cm <= 230)) return fail("Height should be between 100 and 230 cm");
      if (!(kg >= 30 && kg <= 250)) return fail("Weight should be between 30 and 250 kg");
      const had = await stats();
      if (!had && body.consent !== true) return fail("Tick the box to save your height and weight");
      must(await db.from("body_stats").upsert({ player_id: player.id, height_cm: cm, weight_kg: kg, updated_at: now, ...(had ? {} : { consent_at: now }) }, { onConflict: "player_id" }));
      const leaned = await lean({ height_cm: cm, weight_kg: kg });
      const next = !leaned && player.lean_at && leanFor(cm, kg) !== (player.character?.lean ?? "") ? new Date(Date.parse(player.lean_at) + LEAN_DAYS * DAY_MS).toISOString().slice(0, 10) : null;
      return json({ ok: true, body: { height_cm: cm, weight_kg: kg }, leaned, next });
    }
    case "body_delete": {
      must(await db.from("body_stats").delete().eq("player_id", player.id));
      if (player.character?.lean) await setLean("");
      return json({ ok: true });
    }
    case "health_consent": {
      if (body.on === true) must(await db.from("players").update({ health_ok: player.health_ok ?? now }).eq("id", player.id));
      else {
        must(await db.from("players").update({ health_ok: null }).eq("id", player.id));
        must(await db.from("health_days").delete().eq("player_id", player.id));
      }
      return json({ ok: true, on: body.on === true });
    }
    case "health": {
      // The phone asks too, but the account decides: no consent, nothing saved.
      if (!player.health_ok) return json({ ok: true, saved: 0, off: true });
      const days = Object.entries(cleanHealth(body.days, (d) => dayIsSane(d, player.tz)));
      if (days.length) {
        const can = Array.isArray(body.can) ? new Set(body.can) : null, old: Any = {};
        if (can) for (const r of must(await db.from("health_days").select("day,m,hours").eq("player_id", player.id).in("day", days.map(([d]) => d)))) old[r.day] = r;
        const kept = (day: string) => Object.fromEntries(Object.entries(old[day]?.m ?? {}).filter(([k]) => !can!.has(k)));
        must(await db.from("health_days").upsert(days.map(([day, v]) => ({ player_id: player.id, day, m: can ? { ...kept(day), ...v.m } : v.m, hours: can && !can.has("hours") ? old[day]?.hours ?? null : v.hours, updated_at: now })), { onConflict: "player_id,day" }));
        // They may have said no while this was being saved: then it goes too.
        if (!must(await db.from("players").select("health_ok").eq("id", player.id).maybeSingle())?.health_ok) { must(await db.from("health_days").delete().eq("player_id", player.id)); return json({ ok: true, saved: 0, off: true }); }
      }
      return json({ ok: true, saved: days.length });
    }
  }
  return null;
}
