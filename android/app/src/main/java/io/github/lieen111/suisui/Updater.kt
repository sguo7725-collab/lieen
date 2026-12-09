package io.github.lieen111.suisui

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * 1.40: in-app update. Downloads the new APK from our own site only, checks it is 碎碎清单 (same package; Android
 * itself refuses an APK not signed with our key), then hands it to the system installer. Data stays: it is an update.
 */
object Updater {
    private val HOSTS = setOf("app.suisuiqingdan.com", "suisuiqingdan.com")
    @Volatile private var busy = false
    @Volatile var pending: File? = null

    private fun file(a: Activity) = File(File(a.cacheDir, "update").apply { mkdirs() }, "suisui-update.apk")

    /** progress(0..100) while downloading; -1 failed, -2 not our app / bad link, 101 installer opened, 102 waiting for 「允许安装」. */
    fun start(a: Activity, link: String, progress: (Int) -> Unit) {
        val url = runCatching { URL(link) }.getOrNull()
        if (url == null || url.protocol != "https" || url.host !in HOSTS) { progress(-2); return }
        if (busy) return
        busy = true
        Thread {
            try {
                val out = file(a)
                val c = (url.openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000; useCaches = false }
                c.inputStream.use { input ->
                    val total = c.contentLengthLong
                    out.outputStream().use { o ->
                        val buf = ByteArray(64 * 1024); var done = 0L; var last = -1; var n: Int
                        while (input.read(buf).also { n = it } > 0) {
                            o.write(buf, 0, n); done += n
                            val p = if (total > 0) (done * 100 / total).toInt().coerceIn(0, 99) else 50
                            if (p != last) { last = p; progress(p) }
                        }
                    }
                }
                val info = a.packageManager.getPackageArchiveInfo(out.path, 0)
                if (info?.packageName != a.packageName) { out.delete(); progress(-2); return@Thread }
                a.runOnUiThread { progress(install(a, out)) }
            } catch (e: Exception) {
                progress(-1)
            } finally { busy = false }
        }.start()
    }

    /** Opens the installer, or first the 「允许安装应用」 page (Android 8+) — onResume carries on from there. */
    fun install(a: Activity, f: File): Int {
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            pending = f
            runCatching { a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName))) }
            return 102
        }
        pending = null
        val uri = FileProvider.getUriForFile(a, a.packageName + ".files", f)
        a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        return 101
    }

    /** Back from 「允许安装应用」: install if it is allowed now. */
    fun resume(a: Activity): Int? {
        val f = pending ?: return null
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) return null
        return runCatching { install(a, f) }.getOrNull()
    }
}
