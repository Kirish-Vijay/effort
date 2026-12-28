package io.github.kirishvijay.effort

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

// The sums behind Health.kt, with nothing from Android in them, so they can be checked on any computer.
// Times are milliseconds since 1970; "offset" is how many seconds ahead of UTC the clock was when it was recorded.
object HealthMath {
    class Steps(val start: Long, val end: Long, val count: Long, val source: String, val offset: Int)
    class Moving(val active: Int, val brisk: Int, val vig: Int)
    class Sleep(val start: Long, val end: Long, val awake: List<LongArray>, val staged: Boolean, val endOffset: Int)
    class Workout(val start: Long, val end: Long, val name: String, val offset: Int)

    private const val MINUTE = 60_000L
    private const val FINE = 10 * MINUTE // a longer record says how many steps, but not how fast they came
    const val BRISK = 100
    const val VIGOROUS = 130
    private const val MAX_WORKOUTS = 6

    fun day(ms: Long, offset: Int): LocalDate = LocalDate.ofEpochDay(Math.floorDiv(ms + offset * 1000L, 86_400_000L))

    // Minutes on the move, from raw step records. A phone and a watch both count the same walk, so each day uses only
    // the source with the most steps. Days where the fine records explain less than half the day's real total (which
    // Health Connect works out) are left out: a guess from part of a day would look like a quiet day.
    fun moving(records: List<Steps>, totals: Map<LocalDate, Long>): Map<LocalDate, Moving> {
        val bySource = HashMap<LocalDate, HashMap<String, Long>>()
        fun credit(d: LocalDate, r: Steps, n: Long) = bySource.getOrPut(d) { HashMap() }.merge(r.source, n, Long::plus)
        for (r in records) {
            val first = day(r.start, r.offset)
            val last = day(r.end - 1, r.offset)
            // A walk across midnight belongs partly to each day.
            val after = if (last == first || r.end <= r.start) 0L
            else Math.round(r.count.toDouble() * (r.end - (last.toEpochDay() * 86_400_000L - r.offset * 1000L)) / (r.end - r.start))
            credit(first, r, r.count - after)
            if (after > 0) credit(last, r, after)
        }
        val best = bySource.mapValues { (_, s) -> s.entries.sortedBy { it.key }.maxByOrNull { it.value }!!.key }

        val minutes = HashMap<LocalDate, HashMap<Long, Double>>()
        for ((source, mine) in records.filter { it.end > it.start && it.end - it.start <= FINE }.groupBy { it.source }) {
            var done = Long.MIN_VALUE // everything before this has been counted, so overlapping records don't count twice
            for (r in mine.sortedWith(compareBy({ it.start }, { it.end }))) {
                var t = maxOf(r.start, done)
                val perMs = r.count.toDouble() / (r.end - r.start)
                while (t < r.end) {
                    val m = Math.floorDiv(t, MINUTE)
                    val next = minOf((m + 1) * MINUTE, r.end)
                    val d = day(t, r.offset)
                    if (best[d] == source) minutes.getOrPut(d) { HashMap() }.merge(m, perMs * (next - t), Double::plus)
                    t = next
                }
                done = maxOf(done, r.end)
            }
        }

        val out = HashMap<LocalDate, Moving>()
        for ((d, byMinute) in minutes) {
            val total = totals[d] ?: continue
            if (total <= 0 || byMinute.values.sum() * 2 < total) continue
            val pace = byMinute.values.map { it.roundToInt() }
            out[d] = Moving(pace.count { it >= 1 }, pace.count { it in BRISK until VIGOROUS }, pace.count { it >= VIGOROUS })
        }
        return out
    }

    // Steps in each hour on the clock. When the clocks go back an hour happens twice and both count towards it; when
    // they go forward the missing hour stays at 0.
    fun hours(buckets: List<Pair<Long, Long>>, zone: ZoneId): IntArray {
        val out = IntArray(24)
        for ((start, n) in buckets) out[Instant.ofEpochMilli(start).atZone(zone).hour] += n.toInt()
        return out
    }

    // Minutes asleep, on the day they woke up. When two apps recorded the same night, the one that knew when they were
    // awake wins; the other only adds a stretch the first one missed.
    fun asleep(sessions: List<Sleep>): Map<LocalDate, Int> {
        val kept = ArrayList<LongArray>()
        val ms = HashMap<LocalDate, Long>()
        for (s in sessions.filter { it.end > it.start }.sortedWith(compareBy({ !it.staged }, { it.start - it.end }))) {
            val span = longArrayOf(s.start, s.end)
            if (mostlyIn(span, kept)) continue
            ms.merge(day(s.end, s.endOffset), length(cut(span, s.awake + kept)), Long::plus)
            kept.add(span)
        }
        return ms.mapValues { (it.value.toDouble() / MINUTE).roundToInt() }.filterValues { it > 0 }
    }

    // Each day's workouts in order, the longest few if there are a lot. The same one from two apps counts once.
    fun workouts(all: List<Workout>): Map<LocalDate, List<Pair<String, Int>>> {
        val spans = ArrayList<LongArray>()
        val kept = ArrayList<Workout>()
        for (w in all.filter { it.end - it.start >= MINUTE }.sortedBy { it.start - it.end }) {
            val span = longArrayOf(w.start, w.end)
            if (mostlyIn(span, spans)) continue
            spans.add(span)
            kept.add(w)
        }
        return kept.groupBy { day(it.start, it.offset) }.mapValues { (_, ws) ->
            ws.take(MAX_WORKOUTS).sortedBy { it.start }.map { it.name to ((it.end - it.start).toDouble() / MINUTE).roundToInt() }
        }
    }

    private fun mostlyIn(span: LongArray, kept: List<LongArray>) = length(cut(span, kept)) * 2 < span[1] - span[0]

    private fun length(parts: List<LongArray>) = parts.sumOf { it[1] - it[0] }

    // What's left of a stretch of time once the holes are taken out of it.
    private fun cut(span: LongArray, holes: List<LongArray>): List<LongArray> {
        val out = ArrayList<LongArray>()
        var t = span[0]
        for (h in holes.sortedBy { it[0] }) {
            if (h[0] > t && t < span[1]) out.add(longArrayOf(t, minOf(h[0], span[1])))
            t = maxOf(t, h[1])
        }
        if (t < span[1]) out.add(longArrayOf(t, span[1]))
        return out
    }
}
