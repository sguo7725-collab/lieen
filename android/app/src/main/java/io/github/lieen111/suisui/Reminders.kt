package io.github.lieen111.suisui

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar

/**
 * 到点提醒 (1.47): every task with a time (HH:MM) reminds on the days it is due — a pop-up that vibrates (弹通知,
 * the default), or the phone's ringtone when the user chose 响铃 (`ring: true`). Before 1.47 a time without 响铃 did
 * nothing, which users read as 「到设置时间不提醒」. From the stored data, so it works with the app closed. Re-planned on every save, on resume, after a reboot and at midnight
 * (all of which go through LockCard.update). Covers today and tomorrow.
 */
object Reminders {
    private const val PREFS = "reminders"
    private const val QUIET = "alert_quiet"
    private const val RING = "alert_ring"

    /** The channel for a ringing task (ringtone) or the end of a timer (silent). Channels cannot change their sound, so there are two. */
    fun alertChannel(ctx: Context, ring: Boolean): String {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        runCatching { nm.deleteNotificationChannel("reminders"); nm.deleteNotificationChannel("timer_done") } // the old ones with the default sound
        if (nm.getNotificationChannel(QUIET) == null) nm.createNotificationChannel(
            NotificationChannel(QUIET, Lang.t(ctx, "到点提醒（静音）", "Reminders (silent)"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Lang.t(ctx, "到点只弹出通知，不出声", "Pops up on time, no sound"); setSound(null, null); enableVibration(true)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            })
        if (nm.getNotificationChannel(RING) == null) nm.createNotificationChannel(
            NotificationChannel(RING, Lang.t(ctx, "到点响铃", "Reminders (ringtone)"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Lang.t(ctx, "用手机铃声响铃，直到点开", "Rings with your ringtone until opened")
                val tone = RingtoneManager.getActualDefaultRingtoneUri(ctx, RingtoneManager.TYPE_RINGTONE) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                setSound(tone, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                enableVibration(true); vibrationPattern = longArrayOf(0, 500, 400, 500)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            })
        return if (ring) RING else QUIET
    }

    /** Ringing reminders repeat their sound (like a call) until the notification is opened, finished or dismissed. */
    fun finish(builder: NotificationCompat.Builder, ring: Boolean): android.app.Notification =
        builder.build().apply { if (ring) flags = flags or android.app.Notification.FLAG_INSISTENT }

    private fun intent(ctx: Context) = Intent(ctx, ReminderReceiver::class.java)

    fun schedule(ctx: Context) {
        val s = TodoStore.view(ctx) ?: return
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val old = prefs.getStringSet("codes", emptySet()) ?: emptySet()
        val now = System.currentTimeMillis()
        val codes = mutableSetOf<String>()
        val tasks = s.optJSONArray("tasks")
        for (offset in 0..1) {
            val day = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, offset) }
            for (i in 0 until (tasks?.length() ?: 0)) {
                val t = tasks!!.optJSONObject(i) ?: continue
                val time = t.optString("time", "")
                if (!Regex("^([01]\\d|2[0-3]):[0-5]\\d$").matches(time)) continue
                val ringIt = t.optBoolean("ring", false)
                val repeating = t.optString("repeat", "none") != "none"
                if (t.optBoolean("done") && (offset == 0 || !repeating)) continue
                if (!TodoStore.dueToday(t, day)) continue
                // shown early (提前显示) is not its day yet: remind on the date itself
                val dated = t.optString("date", "")
                if (dated.isNotEmpty() && dated > TodoStore.dayKey(day)) continue
                val at = (day.clone() as Calendar).apply {
                    set(Calendar.HOUR_OF_DAY, time.substring(0, 2).toInt()); set(Calendar.MINUTE, time.substring(3, 5).toInt())
                    set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
                }.timeInMillis
                if (at <= now) continue
                val id = t.optString("id")
                val code = (id + TodoStore.dayKey(day)).hashCode()
                codes += code.toString()
                val pi = PendingIntent.getBroadcast(
                    ctx, code, intent(ctx).putExtra("id", id).putExtra("title", t.optString("title")).putExtra("time", time).putExtra("ring", ringIt),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                runCatching {
                    val exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
                    when {
                        // 响铃: an alarm-clock alarm — on time even in deep sleep and on phones that hold back other alarms
                        exact && ringIt -> am.setAlarmClock(AlarmManager.AlarmClockInfo(at, null), pi)
                        exact -> am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                        // no exact alarms allowed: still wakes a sleeping phone (a few minutes late at most), unlike setWindow
                        else -> am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                    }
                }
            }
        }
        for (c in old - codes) {
            runCatching { am.cancel(PendingIntent.getBroadcast(ctx, c.toInt(), intent(ctx), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE) ?: return@runCatching) }
        }
        prefs.edit().putStringSet("codes", codes).apply()
    }

    @SuppressLint("MissingPermission")
    fun ring(ctx: Context, id: String, title: String, time: String, ringIt: Boolean = true) {
        // Still open? (It may have been finished or deleted since the alarm was set.)
        val s = TodoStore.view(ctx) ?: return
        val tasks = s.optJSONArray("tasks") ?: return
        val open = (0 until tasks.length()).mapNotNull { tasks.optJSONObject(it) }.any { it.optString("id") == id && !it.optBoolean("done") }
        if (!open || !LockCard.notificationsAllowed(ctx)) return
        val channel = alertChannel(ctx, ringIt)
        val notifId = 2000 + (id.hashCode() and 0xFFFF)
        val done = PendingIntent.getBroadcast(
            ctx, notifId, Intent(ctx, CompleteReceiver::class.java).setAction(LockCard.ACTION_COMPLETE).putExtra("id", id).putExtra("notification", notifId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val open2 = PendingIntent.getActivity(ctx, notifId, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        NotificationManagerCompat.from(ctx).notify(notifId, finish(NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_stat_check)
            .setContentTitle(title)
            .setContentText(Lang.t(ctx, "$time 到了", "It's $time"))
            .setContentIntent(open2)
            .addAction(0, Lang.t(ctx, "完成", "Done"), done)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC), ringIt))
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Reminders.ring(context, intent.getStringExtra("id") ?: return, intent.getStringExtra("title") ?: "", intent.getStringExtra("time") ?: "",
            intent.getBooleanExtra("ring", true))
    }
}
