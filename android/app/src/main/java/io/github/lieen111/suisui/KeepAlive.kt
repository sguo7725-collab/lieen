package io.github.lieen111.suisui

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock

/**
 * 1.25: keeps the lock view alive. Users reported the SuiSui lock screen stops appearing after a while (it comes
 * back as soon as they open the app): the phone killed the process, and with it the screen-off listener.
 * Three independent ways bring ScreenService back without the user opening the app:
 *  1. a periodic JobScheduler job (the system keeps it across process death and reboots),
 *  2. a self-renewing alarm every 5 minutes,
 *  3. a quick restart alarm when the app is swiped away from recents (ScreenService.onTaskRemoved).
 * Each only calls ScreenService.sync(), which does nothing when the lock view is off or already running.
 */
object KeepAlive {
    private const val JOB_ID = 4101
    private const val ALARM_RC = 4102
    private const val RESTART_RC = 4103
    private const val PERIOD = 15 * 60_000L       // JobScheduler's shortest period
    private const val ALARM_EVERY = 5 * 60_000L   // 1.28: the alarm checks more often, so a killed lock view is back sooner

    fun ensure(ctx: Context) {
        if (!ScreenService.enabled(ctx)) { cancel(ctx); return }
        runCatching {
            val js = ctx.getSystemService(JobScheduler::class.java) ?: return@runCatching
            if (js.getPendingJob(JOB_ID) == null) {
                js.schedule(JobInfo.Builder(JOB_ID, ComponentName(ctx, KeepAliveJob::class.java))
                    .setPeriodic(PERIOD).setPersisted(true).build())
            }
        }
        alarm(ctx, ALARM_EVERY, ALARM_RC)
    }

    /** Swiped away from recents: come back in a moment. */
    fun restartSoon(ctx: Context) { if (ScreenService.enabled(ctx)) alarm(ctx, 1_500, RESTART_RC) }

    private fun alarm(ctx: Context, delay: Long, rc: Int) {
        runCatching {
            val am = ctx.getSystemService(AlarmManager::class.java) ?: return
            val pi = PendingIntent.getBroadcast(ctx, rc, Intent(ctx, KeepAliveReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val at = SystemClock.elapsedRealtime() + delay
            // An exact alarm also lets us start the foreground service from the background (Android 12+ exemption).
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
            else am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
        }
    }

    private fun cancel(ctx: Context) {
        runCatching { ctx.getSystemService(JobScheduler::class.java)?.cancel(JOB_ID) }
        runCatching {
            val am = ctx.getSystemService(AlarmManager::class.java) ?: return
            listOf(ALARM_RC, RESTART_RC).forEach { rc ->
                PendingIntent.getBroadcast(ctx, rc, Intent(ctx, KeepAliveReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_NO_CREATE)?.let { am.cancel(it) }
            }
        }
    }

    fun tick(ctx: Context) {
        ScreenService.sync(ctx)
        ensure(ctx)
    }
}

class KeepAliveReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = KeepAlive.tick(context)
}

class KeepAliveJob : JobService() {
    override fun onStartJob(params: JobParameters?): Boolean { KeepAlive.tick(applicationContext); return false }
    override fun onStopJob(params: JobParameters?): Boolean = true
}
