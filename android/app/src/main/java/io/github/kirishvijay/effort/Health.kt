package io.github.kirishvijay.effort

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.FloorsClimbedRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.Vo2MaxRecord
import androidx.health.connect.client.request.AggregateGroupByDurationRequest
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.reflect.KClass

// The private readings behind the Fitness tab: what the phone and any watch put in Health Connect, beyond steps. Only
// the player sees them. It's all optional: whatever's refused or missing is left out, and steps carry on regardless.
object Health {
    private const val EVERY = 60 * 60_000L // Health Connect limits how often an app reads, more so in the background
    private const val LIMIT = 120_000L

    private val DISTANCE = HealthPermission.getReadPermission(DistanceRecord::class)
    private val CALORIES = HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)
    private val FLOORS = HealthPermission.getReadPermission(FloorsClimbedRecord::class)
    private val EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val RESTING = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
    private val VO2 = HealthPermission.getReadPermission(Vo2MaxRecord::class)
    private val OXYGEN = HealthPermission.getReadPermission(OxygenSaturationRecord::class)
    private val SLEEP = HealthPermission.getReadPermission(SleepSessionRecord::class)

    // Asked for one group at a time, so saying no to one costs nothing else.
    val GROUPS = linkedMapOf(
        "activity" to setOf(DISTANCE, CALORIES, FLOORS, EXERCISE),
        "heart" to setOf(RESTING, VO2, OXYGEN),
        "sleep" to setOf(SLEEP),
    )
    private val ALL = GROUPS.values.flatten().toSet()
    private val turn = Mutex()

    private suspend fun granted(c: Context): Set<String> =
        if (HealthConnectClient.getSdkStatus(c) != HealthConnectClient.SDK_AVAILABLE) emptySet()
        else HealthConnectClient.getOrCreate(c).permissionController.getGrantedPermissions()

    suspend fun groups(c: Context): Map<String, Boolean> {
        val ok = try { granted(c) } catch (e: CancellationException) { throw e } catch (e: Exception) { emptySet() }
        return GROUPS.mapValues { ok.containsAll(it.value) }
    }

    fun on(c: Context) = Sync.prefs(c).getBoolean("healthOn", false)

    // Saying no deletes every reading on the server, so saying yes again has to send the whole month again.
    fun set(c: Context, on: Boolean) {
        if (on == on(c)) return
        Sync.prefs(c).edit().putBoolean("healthOn", on).remove("healthTo").remove("healthAt").remove("lastHealthError").apply()
    }

    // Sends the readings if the player's turned them on. Runs once steps are safely in, and nothing that goes wrong
    // here gets out: it isn't worth a failed steps sync or a strike against their account.
    suspend fun sync(c: Context, force: Boolean = false) = withContext(Dispatchers.Default) {
        turn.withLock {
            val p = Sync.prefs(c)
            val token = Sync.token(c)
            if (token == null || !on(c)) return@withLock
            try {
                withTimeout(LIMIT) {
                    val have = granted(c) intersect ALL
                    if (have.isEmpty()) return@withTimeout
                    // Something newly allowed has a month of its own to send, whether they said yes here or in Settings.
                    val fresh = !p.getStringSet("healthPerms", emptySet())!!.containsAll(have)
                    val now = System.currentTimeMillis()
                    if (!force && !fresh && now - p.getLong("healthAt", 0) in 0 until EVERY) return@withTimeout
                    // Noted before reading, so a phone where this keeps failing still only tries once an hour.
                    p.edit().putLong("healthAt", now).putStringSet("healthPerms", have).apply { if (fresh) remove("healthTo") }.apply()

                    val today = LocalDate.now()
                    val (days, can) = read(c, Sync.from(c, today, "healthTo"), today)
                    if (!on(c) || Sync.token(c) != token) return@withTimeout // turned off, or signed out, while reading
                    val r = Sync.postJson("health", JSONObject().put("token", token).put("days", days).put("can", can))
                    if (Sync.token(c) != token) return@withTimeout
                    if (r.optBoolean("off")) set(c, false) // the account says no, and it decides
                    else p.edit().putString("healthTo", today.toString()).remove("lastHealthError").apply()
                }
            } catch (e: TimeoutCancellationException) {
                p.edit().putString("lastHealthError", "Took too long").apply()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                p.edit().putString("lastHealthError", (e.message ?: e.javaClass.simpleName).take(120)).apply()
            }
        }
    }

    // Everything allowed, by day. A key that isn't there means nothing was recorded, which isn't the same as 0. If any
    // part can't be read the whole thing fails: the server replaces everything on the list of kinds, so half a day would wipe the rest.
    // Second: every kind it could read, so the server keeps what it already has of the others.
    suspend fun read(c: Context, from: LocalDate, today: LocalDate): Pair<JSONObject, JSONArray> {
        val client = HealthConnectClient.getOrCreate(c)
        val can = granted(c)
        val zone = ZoneId.systemDefault()
        val range = TimeRangeFilter.between(from.atStartOfDay(), today.plusDays(1).atStartOfDay())
        val days = sortedMapOf<LocalDate, JSONObject>()
        fun put(d: LocalDate, key: String, v: Any) { if (d in from..today) days.getOrPut(d) { JSONObject() }.put(key, v) }

        // Totals come from Health Connect's own sums, which count a walk once when both phone and watch recorded it.
        val metrics = buildSet<AggregateMetric<*>> {
            if (Sync.STEPS in can) add(StepsRecord.COUNT_TOTAL)
            if (DISTANCE in can) add(DistanceRecord.DISTANCE_TOTAL)
            if (CALORIES in can) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
            if (FLOORS in can) add(FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL)
            if (RESTING in can) add(RestingHeartRateRecord.BPM_AVG)
        }
        val steps = HashMap<LocalDate, Long>()
        if (metrics.isNotEmpty()) for (row in client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, range, Period.ofDays(1)))) {
            val d = row.startTime.toLocalDate()
            val r = row.result
            if (Sync.STEPS in can) r[StepsRecord.COUNT_TOTAL]?.takeIf { it > 0 }?.let { steps[d] = it }
            if (DISTANCE in can) r[DistanceRecord.DISTANCE_TOTAL]?.inMeters?.takeIf { it > 0 }?.let { put(d, "dist", tenth(it)) }
            if (CALORIES in can) r[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories?.takeIf { it > 0 }?.let { put(d, "kcal", tenth(it)) }
            if (FLOORS in can) r[FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL]?.takeIf { it > 0 }?.let { put(d, "floors", tenth(it)) }
            if (RESTING in can) r[RestingHeartRateRecord.BPM_AVG]?.takeIf { it > 0 }?.let { put(d, "rhr", it) }
        }

        // From midnight to midnight as real time, so a day when the clocks change is 23 or 25 hours long.
        for (d in steps.keys) {
            val rows = client.aggregateGroupByDuration(AggregateGroupByDurationRequest(
                setOf(StepsRecord.COUNT_TOTAL),
                TimeRangeFilter.between(d.atStartOfDay(zone).toInstant(), d.plusDays(1).atStartOfDay(zone).toInstant()), Duration.ofHours(1),
            ))
            val hours = HealthMath.hours(rows.map { it.startTime.toEpochMilli() to (it.result[StepsRecord.COUNT_TOTAL] ?: 0L) }, zone)
            if (hours.any { it > 0 }) put(d, "hours", JSONArray(hours.toList()))
        }
        if (steps.isNotEmpty()) {
            val raw = ArrayList<HealthMath.Steps>()
            each(client, StepsRecord::class, range) {
                raw.add(HealthMath.Steps(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), it.count, it.metadata.dataOrigin.packageName, offset(it.startTime, it.startZoneOffset, zone)))
            }
            for ((d, m) in HealthMath.moving(raw, steps)) { put(d, "active", m.active); put(d, "brisk", m.brisk); put(d, "vig", m.vig) }
        }

        if (EXERCISE in can) {
            val all = ArrayList<HealthMath.Workout>()
            each(client, ExerciseSessionRecord::class, range) {
                all.add(HealthMath.Workout(it.startTime.toEpochMilli(), it.endTime.toEpochMilli(), WORKOUTS[it.exerciseType] ?: "workout", offset(it.startTime, it.startZoneOffset, zone)))
            }
            for ((d, ws) in HealthMath.workouts(all)) put(d, "ex", JSONArray(ws.map { (t, min) -> JSONObject().put("t", t).put("min", min) }))
        }

        if (SLEEP in can) {
            // A night starts the evening before, but asking for more than 30 days back is an error.
            val start = maxOf(from.minusDays(1).atStartOfDay(), LocalDateTime.now().minusDays(30).plusMinutes(5))
            val all = ArrayList<HealthMath.Sleep>()
            each(client, SleepSessionRecord::class, TimeRangeFilter.between(start, today.plusDays(1).atStartOfDay())) { s ->
                val awake = s.stages.filter { it.stage in AWAKE }.map { longArrayOf(it.startTime.toEpochMilli(), it.endTime.toEpochMilli()) }
                all.add(HealthMath.Sleep(s.startTime.toEpochMilli(), s.endTime.toEpochMilli(), awake, s.stages.isNotEmpty(), offset(s.endTime, s.endZoneOffset, zone)))
            }
            for ((d, min) in HealthMath.asleep(all)) put(d, "sleep", min)
        }

        // Health Connect has no sums for these two. Records come oldest first, so the last one in a day is the latest.
        if (VO2 in can) each(client, Vo2MaxRecord::class, range) {
            put(HealthMath.day(it.time.toEpochMilli(), offset(it.time, it.zoneOffset, zone)), "vo2", tenth(it.vo2MillilitersPerMinuteKilogram))
        }
        if (OXYGEN in can) {
            val all = HashMap<LocalDate, MutableList<Double>>()
            each(client, OxygenSaturationRecord::class, range) {
                all.getOrPut(HealthMath.day(it.time.toEpochMilli(), offset(it.time, it.zoneOffset, zone))) { ArrayList() }.add(it.percentage.value)
            }
            for ((d, v) in all) put(d, "spo2", tenth(v.average()))
        }
        val kinds = buildList {
            if (Sync.STEPS in can) addAll(listOf("hours", "active", "brisk", "vig"))
            for ((perm, key) in listOf(DISTANCE to "dist", CALORIES to "kcal", FLOORS to "floors", RESTING to "rhr", EXERCISE to "ex", SLEEP to "sleep", VO2 to "vo2", OXYGEN to "spo2")) if (perm in can) add(key)
        }
        return JSONObject().apply { days.forEach { (d, v) -> put(d.toString(), v) } } to JSONArray(kinds)
    }

    // Every record in a range, a page at a time. Some phones end with an empty page token rather than none.
    private suspend fun <T : Record> each(client: HealthConnectClient, type: KClass<T>, range: TimeRangeFilter, use: (T) -> Unit) {
        var page: String? = null
        do {
            val r = client.readRecords(ReadRecordsRequest(recordType = type, timeRangeFilter = range, pageToken = page))
            r.records.forEach(use)
            page = r.pageToken
        } while (!page.isNullOrEmpty())
    }

    // The clock where it was recorded, if the app that saved it said; otherwise this phone's.
    private fun offset(at: Instant, recorded: ZoneOffset?, zone: ZoneId) = (recorded ?: zone.rules.getOffset(at)).totalSeconds

    private fun tenth(v: Double) = Math.round(v * 10) / 10.0

    private val AWAKE = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED)

    // The server takes letters, spaces and underscores, 30 at most. Anything not here goes as "workout".
    private val WORKOUTS = mapOf(
        ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON to "badminton",
        ExerciseSessionRecord.EXERCISE_TYPE_BASEBALL to "baseball",
        ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL to "basketball",
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING to "cycling",
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY to "indoor cycling",
        ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP to "boot camp",
        ExerciseSessionRecord.EXERCISE_TYPE_BOXING to "boxing",
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS to "calisthenics",
        ExerciseSessionRecord.EXERCISE_TYPE_CRICKET to "cricket",
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING to "dancing",
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL to "elliptical",
        ExerciseSessionRecord.EXERCISE_TYPE_EXERCISE_CLASS to "exercise class",
        ExerciseSessionRecord.EXERCISE_TYPE_FENCING to "fencing",
        ExerciseSessionRecord.EXERCISE_TYPE_FOOTBALL_AMERICAN to "american football",
        ExerciseSessionRecord.EXERCISE_TYPE_FOOTBALL_AUSTRALIAN to "australian football",
        ExerciseSessionRecord.EXERCISE_TYPE_FRISBEE_DISC to "frisbee",
        ExerciseSessionRecord.EXERCISE_TYPE_GOLF to "golf",
        ExerciseSessionRecord.EXERCISE_TYPE_GUIDED_BREATHING to "guided breathing",
        ExerciseSessionRecord.EXERCISE_TYPE_GYMNASTICS to "gymnastics",
        ExerciseSessionRecord.EXERCISE_TYPE_HANDBALL to "handball",
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING to "interval training",
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING to "hiking",
        ExerciseSessionRecord.EXERCISE_TYPE_ICE_HOCKEY to "ice hockey",
        ExerciseSessionRecord.EXERCISE_TYPE_ICE_SKATING to "ice skating",
        ExerciseSessionRecord.EXERCISE_TYPE_MARTIAL_ARTS to "martial arts",
        ExerciseSessionRecord.EXERCISE_TYPE_PADDLING to "paddling",
        ExerciseSessionRecord.EXERCISE_TYPE_PARAGLIDING to "paragliding",
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES to "pilates",
        ExerciseSessionRecord.EXERCISE_TYPE_RACQUETBALL to "racquetball",
        ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING to "rock climbing",
        ExerciseSessionRecord.EXERCISE_TYPE_ROLLER_HOCKEY to "roller hockey",
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING to "rowing",
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE to "indoor rowing",
        ExerciseSessionRecord.EXERCISE_TYPE_RUGBY to "rugby",
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING to "running",
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL to "treadmill running",
        ExerciseSessionRecord.EXERCISE_TYPE_SAILING to "sailing",
        ExerciseSessionRecord.EXERCISE_TYPE_SCUBA_DIVING to "scuba diving",
        ExerciseSessionRecord.EXERCISE_TYPE_SKATING to "skating",
        ExerciseSessionRecord.EXERCISE_TYPE_SKIING to "skiing",
        ExerciseSessionRecord.EXERCISE_TYPE_SNOWBOARDING to "snowboarding",
        ExerciseSessionRecord.EXERCISE_TYPE_SNOWSHOEING to "snowshoeing",
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER to "football",
        ExerciseSessionRecord.EXERCISE_TYPE_SOFTBALL to "softball",
        ExerciseSessionRecord.EXERCISE_TYPE_SQUASH to "squash",
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING to "stair climbing",
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE to "stair machine",
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING to "strength training",
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING to "stretching",
        ExerciseSessionRecord.EXERCISE_TYPE_SURFING to "surfing",
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER to "open water swimming",
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL to "swimming",
        ExerciseSessionRecord.EXERCISE_TYPE_TABLE_TENNIS to "table tennis",
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS to "tennis",
        ExerciseSessionRecord.EXERCISE_TYPE_VOLLEYBALL to "volleyball",
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING to "walking",
        ExerciseSessionRecord.EXERCISE_TYPE_WATER_POLO to "water polo",
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING to "weightlifting",
        ExerciseSessionRecord.EXERCISE_TYPE_WHEELCHAIR to "wheelchair",
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA to "yoga",
    )
}
