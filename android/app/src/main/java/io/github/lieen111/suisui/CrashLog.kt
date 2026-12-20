package io.github.lieen111.suisui

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/**
 * 1.49 问题上报 (native half). Two sources, both handed to the page through the bridge (`problems()`), which sends
 * them to our server with the version and phone model:
 *  - a crash in our own Kotlin code: caught by an uncaught-exception handler, saved, then the app dies as usual;
 *  - Android's own record of how the app's process ended (Android 11+): crashes, native crashes and 「应用无响应」
 *    (ANR = the freezes users describe), with the first lines of the ANR trace.
 * Each item is handed out once. Nothing about the user's to-dos is included.
 */
object CrashLog {
    private const val PREFS = "crashlog"

    fun install(ctx: Context) {
        val app = ctx.applicationContext
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        if (prev is Handler) return
        Thread.setDefaultUncaughtExceptionHandler(Handler(app, prev))
    }

    private class Handler(val ctx: Context, val prev: Thread.UncaughtExceptionHandler?) : Thread.UncaughtExceptionHandler {
        override fun uncaughtException(t: Thread, e: Throwable) {
            runCatching {
                val trace = e.stackTraceToString().take(3000)
                ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString("crash", JSONObject().put("kind", "crash").put("msg", "${e.javaClass.simpleName}: ${e.message ?: ""}".take(300))
                        .put("stack", trace).put("thread", t.name).put("at", System.currentTimeMillis()).toString())
                    .commit()
            }
            prev?.uncaughtException(t, e)
        }
    }

    /** New problems since the last call, as a JSON array (empty: "[]"). */
    fun take(ctx: Context): String {
        val out = JSONArray()
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString("crash", null)?.let { runCatching { out.put(JSONObject(it)) } }
        val edit = prefs.edit().remove("crash")
        if (Build.VERSION.SDK_INT >= 30) runCatching {
            val am = ctx.getSystemService(ActivityManager::class.java)
            val seen = prefs.getLong("exitSeen", 0L)
            var newest = seen
            for (x in am.getHistoricalProcessExitReasons(ctx.packageName, 0, 8)) {
                if (x.timestamp <= seen) continue
                newest = maxOf(newest, x.timestamp)
                val kind = when (x.reason) {
                    ApplicationExitInfo.REASON_ANR -> "anr"
                    ApplicationExitInfo.REASON_CRASH -> "crash"
                    ApplicationExitInfo.REASON_CRASH_NATIVE -> "native"
                    ApplicationExitInfo.REASON_LOW_MEMORY -> "lowmem"
                    else -> continue
                }
                val trace = if (kind == "anr") runCatching { x.traceInputStream?.bufferedReader()?.use { r -> r.readText().take(4000) } }.getOrNull() ?: "" else ""
                out.put(JSONObject().put("kind", kind).put("msg", (x.description ?: kind).take(300)).put("stack", trace)
                    .put("at", x.timestamp).put("process", x.processName ?: "").put("importance", x.importance))
            }
            if (newest > seen) edit.putLong("exitSeen", newest)
        }
        edit.apply()
        return out.toString()
    }
}
