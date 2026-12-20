package io.github.lieen111.suisui

import android.Manifest
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.ContentValues
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.speech.RecognizerIntent
import android.provider.Settings
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * Hosts the bundled web app (../app) in a WebView and connects it to native features through the
 * `SuiSuiAndroid` JavaScript bridge. MainActivity is the normal app; LockActivity shows the same page
 * in lock mode on top of the system lock screen.
 */
open class WebHostActivity : ComponentActivity() {
    protected lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingExport: String? = null

    /** Lock mode: full-screen lock view over the keyguard, no system-bar padding. */
    protected open val lockMode = false
    protected open val startPath = "index.html"

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data))
        fileCallback = null
    }

    private val createDocument = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val data = pendingExport
        var ok = false
        if (uri != null && data != null) {
            ok = runCatching { contentResolver.openOutputStream(uri)?.use { it.write(data.toByteArray()) } != null }.getOrDefault(false)
        }
        pendingExport = null
        js("window.suisuiExportDone && window.suisuiExportDone($ok)")
    }

    /** 1.49 语音添加: the phone's speech recogniser (讯飞/小爱/Google, whichever is installed); text goes to window.suisuiVoiceResult. */
    private val listen = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val text = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
        js("window.suisuiVoiceResult && window.suisuiVoiceResult(${JSONObject.quote(text)})")
    }

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        LockCard.update(this)
        js("window.suisuiAndroidPermission && window.suisuiAndroidPermission(${LockCard.notificationsAllowed(this)})")
    }

    protected open fun configureWindow() {}

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        CrashLog.install(this) // 1.49 问题上报
        super.onCreate(savedInstanceState)
        configureWindow()
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // The phone's own wallpaper shows through (themes.xml: windowShowWallpaper), so everything here is
        // transparent; the page paints its own background and leaves holes where the wallpaper should show.
        val root = FrameLayout(this)
        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        if (!lockMode) {
            // Opaque strips behind the status and navigation bars; the web view sits between them.
            val canvas = if (isNight()) 0xFF131313.toInt() else 0xFFFBFBFD.toInt()
            val top = View(this).apply { setBackgroundColor(canvas) }
            val bottom = View(this).apply { setBackgroundColor(canvas) }
            root.addView(top, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.TOP))
            root.addView(bottom, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM))
            ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
                val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
                val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
                val below = maxOf(bars.bottom, ime.bottom)
                top.layoutParams = (top.layoutParams as FrameLayout.LayoutParams).apply { height = bars.top }
                bottom.layoutParams = (bottom.layoutParams as FrameLayout.LayoutParams).apply { height = below }
                web.layoutParams = (web.layoutParams as FrameLayout.LayoutParams).apply { setMargins(bars.left, bars.top, bars.right, below) }
                insets
            }
            // Back closes the open sheet / settings page first (handled by the page), then leaves the app.
            onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    web.evaluateJavascript("(window.suisuiBack && window.suisuiBack()) ? 1 : 0") { handled ->
                        if (handled != "1") { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
                    }
                }
            })
        }
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = !lockMode && !isNight()
            isAppearanceLightNavigationBars = !lockMode && !isNight()
        }

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            // The app sizes its own text (设置 → 外观 → 字号). Left alone, the WebView also scales every font by the
            // phone's system font size while boxes keep their size, so words crowd the card edges. Pin it to 100%.
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = true
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == "appassets.androidplatform.net") return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                return runCatching { pickFiles.launch(params.createIntent()); true }.getOrElse {
                    fileCallback = null
                    false
                }
            }
        }
        web.addJavascriptInterface(Bridge(), "SuiSuiAndroid")
        web.loadUrl("https://appassets.androidplatform.net/assets/$startPath")
    }

    override fun onResume() {
        super.onResume()
        AlarmService.stop(this) // opening the app stops a ringing reminder
        placeLockView()
        TodoStore.onChange = { js("window.suisuiNativeChanged && window.suisuiNativeChanged()") }
        LockCard.updateSoon(this)
        js("window.suisuiNativeChanged && window.suisuiNativeChanged(); window.suisuiAndroidResume && window.suisuiAndroidResume()")
        Updater.resume(this)?.let { js("window.suisuiUpdateProgress && window.suisuiUpdateProgress($it)") }
    }

    override fun onPause() {
        TodoStore.onChange = null
        if (lockMode) {
            // Remember how the lock view was left, so onResume can tell a lock-screen moment from the lock view being
            // brought forward while the phone is in use (see placeLockView).
            val km = getSystemService(KeyguardManager::class.java)
            val pm = getSystemService(android.os.PowerManager::class.java)
            pausedAt = System.currentTimeMillis()
            pausedLocked = km?.isKeyguardLocked == true
            pausedAwake = pm?.isInteractive == true
            pausedByUs = dismissing
            // left while the phone was in use: it is no longer waiting for a wake-up
            if (pausedAwake && !pausedLocked) armed = false
        }
        super.onPause()
    }
    private var pausedAt = 0L
    private var pausedLocked = false
    private var pausedAwake = false
    private var pausedByUs = false
    private var leaveHintAt = 0L
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        leaveHintAt = System.currentTimeMillis()
    }
    /** Set when ScreenService puts the lock view up for the next wake-up; cleared once the phone is in use. */
    protected var armed = false

    /**
     * 1.44: the lock view is only for the lock screen. When it comes forward while the phone is unlocked and in use,
     * something else brought it there:
     *  - the phone's own unlock right after its home gesture took the swipe (paused awake and locked, back within 4 s):
     *    step aside so the user lands in the app they were using (1.43);
     *  - the launcher icon or recents (ColorOS can bring up the most recent 碎碎清单 window, which may be this one):
     *    open the App itself instead — before, tapping the icon showed nothing or the lock view.
     * A wake-up (also with face unlock) or a still-locked phone keeps the lock view as it is.
     */
    private fun placeLockView() {
        if (!lockMode) return
        val pm = getSystemService(android.os.PowerManager::class.java) ?: return
        val km = getSystemService(KeyguardManager::class.java) ?: return
        if (!pm.isInteractive || km.isKeyguardLocked) return
        // only when the user really made the system's leave gesture (home) — not a pause/resume some phones do while unlocking by face
        val systemTookIt = pausedAwake && pausedLocked && !pausedByUs && System.currentTimeMillis() - leaveHintAt < 6_000
        val quick = System.currentTimeMillis() - pausedAt < 4_000
        if (!systemTookIt && armed) return
        pausedLocked = false; armed = false
        if (!(systemTookIt && quick)) runCatching { startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        if (!moveTaskToBack(true)) finish()
    }

    // The lock view now waits in the background between screen-offs: let its page rest while it is out of sight.
    override fun onStop() {
        super.onStop()
        if (lockMode && ::web.isInitialized) web.onPause()
    }

    override fun onStart() {
        super.onStart()
        if (lockMode && ::web.isInitialized) web.onResume()
    }

    private fun isNight() = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    protected fun js(code: String) {
        if (::web.isInitialized) web.post { web.evaluateJavascript(code, null) }
    }

    protected fun requestNotificationsIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 && !LockCard.permissionGranted(this)) {
            askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    /**
     * Leave the lock view: ask the system to dismiss the keyguard (PIN / fingerprint / face), then close.
     * 1.26 (security): users found that a swipe sometimes opened the phone without fingerprint or password. Before,
     * we only asked for verification when KeyguardManager.isKeyguardLocked was true, and some phones report false
     * while our view covers the keyguard. Now a phone with a lock (PIN/password/pattern) always goes through the
     * system verification, and the lock view only steps aside after it succeeds, or when the system itself says
     * the phone is not locked (isDeviceLocked, which does not depend on what covers the keyguard).
     */
    private var dismissing = false
    protected fun leaveLock(openApp: Boolean) {
        val done = {
            if (openApp) startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            // Keep the lock view alive in the background instead of finishing it: the next screen-off brings the same,
            // already-loaded page back (onNewIntent) instead of starting a new WebView, which is what made it slow to appear.
            if (!moveTaskToBack(true)) finish()
        }
        val km = getSystemService(KeyguardManager::class.java)
        if (km == null || !km.isDeviceSecure) { done(); return } // no lock set on this phone: nothing to verify
        if (dismissing) return
        dismissing = true
        km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() { dismissing = false; done() }
            override fun onDismissCancelled() { dismissing = false /* stay on the lock view */ }
            override fun onDismissError() {
                dismissing = false
                // The system could not show its verification. Only step aside if it confirms the phone is unlocked
                // (e.g. within the phone's own "lock after N seconds" window); otherwise stay and let the user retry.
                // 1.42: both checks must agree — some ColorOS builds report isDeviceLocked=false while the keyguard is up.
                if (!km.isDeviceLocked && !km.isKeyguardLocked) done()
            }
        })
    }

    /** Methods called from app.js. They run on a background thread; UI work is posted to the main thread. */
    inner class Bridge {
        private val ctx get() = this@WebHostActivity

        @JavascriptInterface
        fun load(): String = TodoStore.read(ctx) ?: ""

        /** 1.49 问题上报: crashes and freezes (ANR) recorded since the last call, JSON array. */
        @JavascriptInterface
        fun problems(): String = runCatching { CrashLog.take(ctx) }.getOrDefault("[]")

        /** false = rejected because the stored copy is newer; the page reloads it. */
        @JavascriptInterface
        fun save(json: String): Boolean {
            // the page always sends a whole JSON object; a full parse here only made each save slower (1.46)
            val t = json.trim()
            if (!t.startsWith("{") || !t.endsWith("}")) return true
            if (!TodoStore.writeFromPage(ctx, json)) return false
            LockCard.updateSoon(ctx)
            return true
        }

        @JavascriptInterface
        fun isLockMode(): Boolean = lockMode

        /** The phone's model for Pro orders and unlocks (after-sales help only): the marketing name where the
            maker publishes one (小米 / 红米 / OPPO / 一加 / vivo / 荣耀 / 华为), else maker + model code. */
        @JavascriptInterface
        fun deviceModel(): String {
            val prop = { k: String -> runCatching { Class.forName("android.os.SystemProperties").getMethod("get", String::class.java).invoke(null, k) as String }.getOrDefault("") }
            val market = listOf("ro.product.marketname", "ro.vendor.oplus.market.name", "ro.oppo.market.name", "ro.vivo.market.name", "ro.config.marketing_name", "ro.product.vendor.marketname")
                .map(prop).firstOrNull { it.isNotBlank() }
            val maker = (Build.MANUFACTURER ?: "").replaceFirstChar { it.uppercase() }
            val name = market ?: "$maker ${Build.MODEL ?: ""}".trim()
            return name.take(40)
        }

        @JavascriptInterface
        fun notificationsAllowed(): Boolean = LockCard.notificationsAllowed(ctx)

        @JavascriptInterface
        fun permissions(): String = JSONObject()
            .put("notifications", LockCard.notificationsAllowed(ctx))
            .put("overlay", Settings.canDrawOverlays(ctx))
            .put("lockScreenRunning", ScreenService.running)
            .put("battery", LockLauncher.batteryUnrestricted(ctx))
            .put("fullScreen", LockLauncher.fullScreenAllowed(ctx))
            .put("needsFullScreenSetting", Build.VERSION.SDK_INT >= 34)
            .put("killedAt", ScreenService.killedAt(ctx))
            .put("killedCount", ScreenService.killedCount(ctx))
            .put("screenOffs", LockLauncher.stats(ctx).first)
            .put("shown", LockLauncher.stats(ctx).second)
            .put("brand", (Build.MANUFACTURER ?: "").lowercase())
            .put("widget", SuiSuiWidget.placed(ctx))
            .put("widgetPinnable", SuiSuiWidget.pinSupported(ctx))
            .put("miuiLockShow", BrandPages.lockShow(ctx))
            .put("miuiBgStart", BrandPages.bgStart(ctx))
            .toString()

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= 33 && !LockCard.permissionGranted(ctx)) {
                    askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    if (!LockCard.notificationsAllowed(ctx)) openNotificationSettings()
                    js("window.suisuiAndroidPermission && window.suisuiAndroidPermission(${LockCard.notificationsAllowed(ctx)})")
                }
            }
        }

        @JavascriptInterface
        fun openNotificationSettings() {
            runOnUiThread {
                runCatching { startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)) }
            }
        }

        /** "显示在其他应用上层": lets the app put its lock view in front when the screen turns off. */
        @JavascriptInterface
        fun openOverlaySettings() {
            runOnUiThread {
                runCatching { startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))) }
            }
        }

        /** System dialog: let 碎碎清单 run without battery optimization (keeps the screen-off listener alive). */
        @SuppressLint("BatteryLife")
        @JavascriptInterface
        fun requestBatteryExemption() {
            runOnUiThread {
                val ask = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))
                if (runCatching { startActivity(ask) }.isFailure) runCatching { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
            }
        }

        /** Asks the launcher to put the "今天的待办" card on the home screen (the launcher shows its own 添加 dialog).
            Answers false when this launcher can't do that; the page then explains how to add it by hand. */
        @JavascriptInterface
        fun pinWidget(): Boolean = SuiSuiWidget.requestPin(ctx)

        /** Android 14+: "全屏通知" special access, used as the second way to bring up the lock view. */
        @JavascriptInterface
        fun openFullScreenSettings() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= 34) runCatching { startActivity(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:$packageName"))) }
            }
        }

        /** Countdown for a task: ongoing notification with a live timer, alarm notification when it ends. "" stops it. */
        @JavascriptInterface
        fun setTimer(json: String) = TaskTimer.set(ctx, json)

        /** Saves the review poster (base64 PNG) to Pictures/碎碎清单, calling back suisuiImageSaved(ok). */
        @JavascriptInterface
        fun saveImage(base64: String, fileName: String) {
            val ok = runCatching { TaskTimer.saveImage(ctx, android.util.Base64.decode(base64, android.util.Base64.DEFAULT), fileName) }.getOrDefault(false)
            js("window.suisuiImageSaved && window.suisuiImageSaved($ok)")
        }

        @JavascriptInterface
        fun resetLockStats() = LockLauncher.resetStats(ctx)

        /** Brand permission pages ("锁屏显示", "后台弹出界面"), falling back to the app details page. */
        @JavascriptInterface
        fun openAppPermissions() {
            runOnUiThread { BrandPages.openLockPermissions(this@WebHostActivity) }
        }

        /**
         * 1.30: an id for this phone that stays the same when the app is deleted and installed again (ANDROID_ID is
         * fixed per phone and signing key), hashed so the raw id never leaves the phone. Used only so the free trial
         * can be started once per phone.
         */
        @JavascriptInterface
        fun hardwareId(): String = runCatching {
            val raw = Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID).orEmpty()
            if (raw.isEmpty()) "" else java.security.MessageDigest.getInstance("SHA-256")
                .digest("suisui-trial:$raw".toByteArray()).joinToString("") { "%02x".format(it) }.take(40)
        }.getOrDefault("")

        /** 1.25: the brand's 自启动 page, so a killed app may be brought back by its own keep-alive. */
        @JavascriptInterface
        fun openAutoStart() {
            runOnUiThread { BrandPages.openAutoStart(this@WebHostActivity) }
        }

        /** 1.43: some phones (ColorOS) do not raise the keyboard over the lock screen for a plain focus(). */
        @JavascriptInterface
        fun showKeyboard() {
            runOnUiThread {
                runCatching {
                    web.requestFocus()
                    getSystemService(android.view.inputmethod.InputMethodManager::class.java)?.showSoftInput(web, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT)
                }
            }
        }

        @JavascriptInterface
        fun unlock(openApp: Boolean) {
            runOnUiThread { if (lockMode) leaveLock(openApp) }
        }

        @JavascriptInterface
        fun exportBackup(json: String, fileName: String) {
            pendingExport = json
            runOnUiThread { createDocument.launch(fileName) }
        }

        /**
         * 1.37: a copy of the to-dos in the phone's own 「下载/碎碎清单」 folder, kept up to date by the app, so that
         * deleting the app does not take the list with it (files there stay; after reinstalling, 「导入备份」 picks it).
         * Android 10+ only (MediaStore, no storage permission needed). Returns false when it could not be written.
         */
        @JavascriptInterface
        fun autoBackup(json: String): Boolean = runCatching {
            if (Build.VERSION.SDK_INT < 29) return@runCatching false
            val prefs = getSharedPreferences("suisui_backup", MODE_PRIVATE)
            val bytes = json.toByteArray(Charsets.UTF_8)
            fun write(u: Uri) = contentResolver.openOutputStream(u, "wt")!!.use { it.write(bytes) }
            prefs.getString("uri", null)?.let { saved -> if (runCatching { write(Uri.parse(saved)) }.isSuccess) return@runCatching true }
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, "碎碎清单-自动备份.json")
                put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/碎碎清单")
            }
            val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return@runCatching false
            write(uri)
            prefs.edit().putString("uri", uri.toString()).apply()
            true
        }.getOrDefault(false).also { ok -> if (ok) weekdayBackup(json) }

        /** 1.39: one more copy per weekday (碎碎清单-备份-周一.json …), so a new list never overwrites last week's. */
        private fun weekdayBackup(json: String) {
            runCatching {
                val days = arrayOf("周日", "周一", "周二", "周三", "周四", "周五", "周六")
                val day = days[java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_WEEK) - 1]
                val prefs = getSharedPreferences("suisui_backup", MODE_PRIVATE)
                val key = "uri_$day"
                val bytes = json.toByteArray(Charsets.UTF_8)
                fun write(u: Uri) = contentResolver.openOutputStream(u, "wt")!!.use { it.write(bytes) }
                prefs.getString(key, null)?.let { saved -> if (runCatching { write(Uri.parse(saved)) }.isSuccess) return }
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "碎碎清单-备份-$day.json")
                    put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/碎碎清单")
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return
                write(uri)
                prefs.edit().putString(key, uri.toString()).apply()
            }
        }

        /**
         * 1.39: every backup this app can read without asking: the copies in 「下载/碎碎清单」 that this install wrote,
         * plus the safety copy TodoStore keeps when a list was about to become empty. JSON array of
         * {name, at (ms), text}; newest first.
         */
        @JavascriptInterface
        fun listBackups(): String {
            val out = org.json.JSONArray()
            runCatching { TodoStore.safeCopy(ctx)?.let { (at, text) -> out.put(JSONObject().put("name", "App 内保留的副本").put("at", at).put("text", text)) } }
            if (Build.VERSION.SDK_INT >= 29) runCatching {
                val cols = arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.SIZE)
                contentResolver.query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cols,
                    "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ?",
                    arrayOf(Environment.DIRECTORY_DOWNLOADS + "/碎碎清单%", "碎碎清单%.json"), "${MediaStore.MediaColumns.DATE_MODIFIED} DESC")?.use { c ->
                    while (c.moveToNext() && out.length() < 8) {
                        if (c.getLong(3) > 2L * 1024 * 1024) continue
                        val uri = android.content.ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, c.getLong(0))
                        val text = runCatching { contentResolver.openInputStream(uri)!!.use { it.readBytes().toString(Charsets.UTF_8) } }.getOrNull() ?: continue
                        out.put(JSONObject().put("name", c.getString(1)).put("at", c.getLong(2) * 1000).put("text", text))
                    }
                }
            }
            return out.toString()
        }

        /** Short system haptic: "tick" when a swipe arms, "done" when a task is finished. */
        @JavascriptInterface
        fun haptic(kind: String) {
            runOnUiThread {
                val effect = if (kind == "done" && Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.CLOCK_TICK
                web.performHapticFeedback(effect)
            }
        }

        /** The window shows the phone's wallpaper behind the page (themes.xml). */
        @JavascriptInterface
        fun hasSystemWallpaper(): Boolean = true

        /** 1.40: download the new version from our site and open the installer; progress goes to window.suisuiUpdateProgress. */
        @JavascriptInterface
        fun downloadUpdate(url: String) {
            Updater.start(this@WebHostActivity, url) { p -> js("window.suisuiUpdateProgress && window.suisuiUpdateProgress($p)") }
        }

        /** false = no speech recogniser on this phone; the page then suggests the keyboard's microphone key. */
        @JavascriptInterface
        fun voice(): Boolean {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, if (resources.configuration.locales[0].language == "en") "en-US" else "zh-CN")
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "说出要做的事")
            if (intent.resolveActivity(packageManager) == null) return false
            return runCatching { runOnUiThread { runCatching { listen.launch(intent) }.onFailure { js("window.suisuiVoiceResult && window.suisuiVoiceResult(null)") } }; true }.getOrDefault(false)
        }

        @JavascriptInterface
        fun version(): String = runCatching { packageManager.getPackageInfo(packageName, 0).versionName ?: "" }.getOrDefault("")
    }
}

class MainActivity : WebHostActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The lock-screen card needs notification permission; ask on first launch (Android 13+).
        requestNotificationsIfNeeded()
    }
}

/** Shown over the system lock screen when the screen turns off, so waking the phone shows 碎碎清单. */
class LockActivity : WebHostActivity() {
    override val lockMode = true
    override val startPath = "index.html?mode=lock"

    override fun configureWindow() {
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        armed = savedInstanceState == null
        super.onCreate(savedInstanceState)
        LockLauncher.shown(this)
    }

    override fun onNewIntent(intent: Intent) {
        armed = true
        super.onNewIntent(intent)
        LockLauncher.shown(this)
        js("window.suisuiNativeChanged && window.suisuiNativeChanged(); window.suisuiLockShown && window.suisuiLockShown()")
    }
}
