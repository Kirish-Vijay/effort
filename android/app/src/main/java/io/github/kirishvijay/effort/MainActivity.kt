package io.github.kirishvijay.effort

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject

// The whole game, in the app: the same Effort the website runs, plus what only an app can do on
// Android: read steps, read short-video screen time, and ping in the evening. The game talks to the app
// through window.EffortAndroid, and the app tells the game what's connected via window.onEffortNative.
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var health = "none"     // ok | update (Health Connect needs installing) | none
    private var stepsOn = false
    private var background = false
    private var healthGroups = Health.GROUPS.mapValues { false } // which kinds of health reading are fully allowed
    private var askedHealth: String? = null
    private var askedHealthAt = 0L
    private var lastError: String? = null
    private val credentials by lazy { CredentialManager.create(this) }
    // Live steps while the app's open: read every 10 seconds, shown at once, sent at most every 15.
    private val live by lazy { Live(this) { n -> onLive(n) } }
    private var liveJob: Job? = null
    private var postedSteps = -1L
    private var postedAt = 0L

    private val askSteps: ActivityResultLauncher<Set<String>> =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted: Set<String> ->
            stepsOn = Sync.STEPS in granted
            sync()
            askMotionOnce()
        }
    // One kind of health reading at a time. After two refusals Android stops showing its box and answers at once, so
    // an answer too quick for a person means the only way left is Health Connect's own settings.
    private val askHealth: ActivityResultLauncher<Set<String>> =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { _: Set<String> ->
            val group = askedHealth
            val unseen = askedHealth != null && SystemClock.elapsedRealtime() - askedHealthAt < 1000
            askedHealth = null
            lifecycleScope.launch {
                healthGroups = Health.groups(this@MainActivity)
                pushStatus()
                if (unseen && healthGroups[group] == false) openHealthSettings()
                syncHealth(force = true)
            }
        }
    // The phone's own step counter, which keeps the count moving between Health Connect's updates.
    private val askMotion: ActivityResultLauncher<String> =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok: Boolean ->
            if (ok) live.start()
            pushStatus()
        }
    // Asked once after signing in, so chat mentions can show (Android 13+ needs it); evening reminders stay off
    // until they're turned on in the game.
    private val askChatNotify: ActivityResultLauncher<String> =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _: Boolean -> pushStatus() }
    private val askNotify: ActivityResultLauncher<String> =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok: Boolean ->
            if (ok) { Reminders.enable(this, true); Reminders.show(this, test = true) }
            pushStatus()
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this).apply {
            setBackgroundColor(Ui.BG)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            addJavascriptInterface(Bridge(), "EffortAndroid")
            webChromeClient = WebChromeClient() // the game's confirm() and prompt() boxes
            webViewClient = object : WebViewClient() {
                // The game stays in the app; anything else (calendar links, the app download, Health Connect's Play page) opens outside it.
                override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                    val u = req.url
                    if (u.host == Uri.parse(Sync.APP_URL).host && !u.path.orEmpty().endsWith(".ics") && !u.path.orEmpty().endsWith(".apk")) return false
                    openOutside(u)
                    return true
                }
            }
            setDownloadListener { url, _, _, _, _ -> openOutside(Uri.parse(url)) }
        }
        setContentView(web)
        web.loadUrl(startUrl(intent) ?: Sync.APP_URL)
        Reminders.schedule(this) // Android drops the app's alarms on an update; book the evening pings again
        // Back closes sheets and steps back through the game; at the top it leaves the app.
        onBackPressedDispatcher.addCallback(this) {
            web.evaluateJavascript("window.effortBack ? window.effortBack() : false") { handled -> if (handled != "true") moveTaskToBack(true) }
        }
    }

    // effort://connect?t=TOKEN signs in (from the website's "Open in the app"); effort://join?g=CODE joins a squad.
    private fun startUrl(intent: Intent?): String? {
        val d = intent?.data?.takeIf { it.scheme == "effort" } ?: return null
        val t = d.getQueryParameter("t")?.takeIf { it.matches(Regex("[A-Za-z0-9]{10,64}")) }
        val g = d.getQueryParameter("g")?.takeIf { it.matches(Regex("[A-Za-z0-9]{4,12}")) }
        return when {
            t != null -> "${Sync.APP_URL}?me=$t"
            g != null -> "${Sync.APP_URL}?g=$g"
            else -> null
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        startUrl(intent)?.let { web.loadUrl(it) }
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        // Coming back from Settings or Health Connect: see what's now allowed, and sync.
        sync()
        startLive()
    }

    override fun onPause() {
        stopLive()
        web.onPause()
        super.onPause()
    }

    private fun startLive() {
        live.start()
        liveJob?.cancel()
        liveJob = lifecycleScope.launch {
            while (isActive) {
                if (stepsOn && Sync.token(this@MainActivity) != null) {
                    try { live.health(Sync.todaySteps(this@MainActivity)) } catch (e: Exception) { /* try again in a moment */ }
                    postLive()
                }
                delay(10_000)
            }
        }
    }

    private fun stopLive() {
        live.stop()
        liveJob?.cancel()
        liveJob = null
        lifecycleScope.launch { postLive(force = true) } // don't leave the last few steps unsent
    }

    private fun onLive(n: Long) {
        web.evaluateJavascript("window.onEffortSteps && window.onEffortSteps($n)", null)
    }

    private suspend fun postLive(force: Boolean = false) {
        val n = live.steps
        val day = live.day
        if (n < 0 || n == postedSteps || (!force && System.currentTimeMillis() - postedAt < 15_000)) return
        try { Sync.logLive(this, day, n); postedSteps = n; postedAt = System.currentTimeMillis() } catch (e: Exception) { /* next time */ }
    }

    // Asked once, after steps are connected; saying no just means the count moves when Health Connect updates.
    private fun askMotionOnce() {
        if (Build.VERSION.SDK_INT < 29 || !stepsOn || live.allowed() || !live.hasCounter()) return
        val p = Sync.prefs(this)
        if (p.getBoolean("askedMotion", false)) return
        p.edit().putBoolean("askedMotion", true).apply()
        askMotion.launch(Manifest.permission.ACTIVITY_RECOGNITION)
    }

    private fun askNotifyOnce() {
        if (Build.VERSION.SDK_INT < 33 || Reminders.canNotify(this) || Sync.token(this) == null) return
        val p = Sync.prefs(this)
        if (p.getBoolean("askedNotify", false)) return
        p.edit().putBoolean("askedNotify", true).apply()
        askChatNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun openOutside(u: Uri) {
        try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (e: Exception) { /* nothing can open it */ }
    }

    private fun openHealthConnectPage() = openOutside(Uri.parse("market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding"))

    private fun openHealthSettings() {
        try { startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)) } catch (e: Exception) { /* not on this phone */ }
    }

    // The server can turn health readings off, so the page hears about it if that changed.
    private suspend fun syncHealth(force: Boolean) {
        val was = Health.on(this)
        Health.sync(this, force)
        if (Health.on(this) != was) pushStatus()
    }

    private fun sync(force: Boolean = false) {
        lifecycleScope.launch {
            health = when (HealthConnectClient.getSdkStatus(this@MainActivity)) {
                HealthConnectClient.SDK_AVAILABLE -> "ok"
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
                else -> "none"
            }
            stepsOn = health == "ok" && Sync.stepsAllowed(this@MainActivity)
            background = stepsOn && Sync.backgroundAllowed(this@MainActivity)
            healthGroups = Health.groups(this@MainActivity)
            pushStatus()
            askMotionOnce()
            askNotifyOnce()
            if (Sync.token(this@MainActivity) == null || !(stepsOn || Sync.scrollAllowed(this@MainActivity))) return@launch
            Sync.schedule(this@MainActivity)
            var sent = false
            lastError = try { Sync.run(this@MainActivity); sent = true; null } catch (e: Exception) { e.message }
            pushStatus()
            if (sent) syncHealth(force) // last, so the steps are in and on screen first
        }
    }

    private fun status(): String {
        val p = Sync.prefs(this)
        return JSONObject()
            .put("health", health).put("steps", stepsOn).put("scroll", Sync.scrollAllowed(this))
            .put("reminders", Reminders.enabled(this) && Reminders.canNotify(this))
            .put("live", live.hasCounter() && live.allowed())
            .put("syncedAt", p.getLong("syncedAt", 0)).put("todaySteps", p.getLong("syncedSteps", -1))
            .put("background", background).put("battery", Sync.batteryFree(this))
            .put("healthOn", Health.on(this)).put("healthGroups", JSONObject(healthGroups))
            .put("error", lastError ?: JSONObject.NULL)
            .put("version", packageManager.getPackageInfo(packageName, 0).versionName)
            .toString()
    }

    private fun pushStatus() = runOnUiThread {
        web.evaluateJavascript("window.onEffortNative && window.onEffortNative(${status()})", null)
    }

    // What the game can ask the app to do. These run off the main thread, so each hops back onto it.
    inner class Bridge {
        @JavascriptInterface fun status(): String = this@MainActivity.status()

        // The game hands over the signed-in player's token, so the background sync knows whose steps these are.
        @JavascriptInterface fun setToken(t: String?) = runOnUiThread {
            val changed = t != Sync.token(this@MainActivity)
            Sync.setToken(this@MainActivity, t)
            if (changed && !t.isNullOrBlank()) sync()
        }

        @JavascriptInterface fun connectSteps() = runOnUiThread {
            when (health) {
                "ok" -> askSteps.launch(Sync.PERMISSIONS)
                "update" -> openHealthConnectPage()
            }
        }

        // "activity", "heart" or "sleep": the Fitness tab asks for each when the player wants it.
        @JavascriptInterface fun connectHealth(group: String) = runOnUiThread {
            val wanted = Health.GROUPS[group] ?: return@runOnUiThread
            when (health) {
                "ok" -> { askedHealth = group; askedHealthAt = SystemClock.elapsedRealtime(); askHealth.launch(wanted) }
                "update" -> openHealthConnectPage()
            }
        }

        // The page tells the server first (/health_consent); this is the phone's half of the switch.
        @JavascriptInterface fun setHealth(on: Boolean) = runOnUiThread {
            Health.set(this@MainActivity, on)
            pushStatus()
            if (on) lifecycleScope.launch { syncHealth(force = true) }
        }

        // Android's own box: "Let app always run in background?" Without it many phones stop the sync after a few days.
        @SuppressLint("BatteryLife")
        @JavascriptInterface fun fixBattery() = runOnUiThread {
            try { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) }
            catch (e: Exception) { try { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (e: Exception) { /* not on this phone */ } }
        }

        @JavascriptInterface fun connectScroll() = runOnUiThread { Sync.openScrollSettings(this@MainActivity) }

        @JavascriptInterface fun reminders(on: Boolean) = runOnUiThread {
            if (!on) { Reminders.enable(this@MainActivity, false); pushStatus() }
            else if (Build.VERSION.SDK_INT >= 33 && !Reminders.canNotify(this@MainActivity)) askNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
            else { Reminders.enable(this@MainActivity, true); Reminders.show(this@MainActivity, test = true); pushStatus() }
        }

        @JavascriptInterface fun taxDone(day: String) = Reminders.taxDone(this@MainActivity, day)

        @JavascriptInterface fun setCamps(on: Boolean) = Reminders.setCamps(this@MainActivity, on)

        @JavascriptInterface fun testReminder() = runOnUiThread { Reminders.show(this@MainActivity, test = true) }

        @JavascriptInterface fun syncNow() = runOnUiThread { sync(force = true) }

        // Passkeys need Android 9+. The game passes WebAuthn options JSON; the answer goes back to
        // window.onEffortPasskey(id, ok, json-or-reason).
        @JavascriptInterface fun passkeysAvailable(): Boolean = Build.VERSION.SDK_INT >= 28

        @JavascriptInterface fun passkey(kind: String, requestJson: String, id: String) = runOnUiThread {
            lifecycleScope.launch {
                val (ok, out) = try {
                    if (kind == "create") {
                        val r = credentials.createCredential(this@MainActivity, CreatePublicKeyCredentialRequest(requestJson)) as CreatePublicKeyCredentialResponse
                        true to r.registrationResponseJson
                    } else {
                        val r = credentials.getCredential(this@MainActivity, GetCredentialRequest(listOf(GetPublicKeyCredentialOption(requestJson))))
                        true to (r.credential as PublicKeyCredential).authenticationResponseJson
                    }
                } catch (e: CreateCredentialCancellationException) { false to "cancelled" }
                catch (e: GetCredentialCancellationException) { false to "cancelled" }
                catch (e: NoCredentialException) { false to "none" }
                catch (e: Exception) { false to (e.message ?: "failed") }
                web.evaluateJavascript("window.onEffortPasskey && window.onEffortPasskey(${JSONObject.quote(id)}, $ok, ${JSONObject.quote(out)})", null)
            }
        }
    }
}
