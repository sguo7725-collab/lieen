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
    private const val TONE = "alert_tone"
    private const val ALARM = "alert_alarm"

    /**
     * 1.48: 「弹通知」 used to be completely silent and 「响铃」 played as a notification sound, so on silent / vibrate,
     * or on ROMs that mute app notification sounds, nothing rang (「到时间了不响铃」). Now:
     *  - 弹通知 (tone): the phone's normal notification sound + vibration.
     *  - 响铃 (alarm): a silent heads-up notification while [AlarmService] plays the alarm sound on the alarm stream
     *    (like the clock app, so it rings on silent / vibrate) for up to a minute, until 完成 / 停止 / opening the app.
     * Channels cannot change their sound after creation, so the old ones are deleted and new ids used.
     */
    fun alertChannel(ctx: Context, ring: Boolean): String {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        runCatching { for (old in listOf("reminders", "timer_done", "alert_quiet", "alert_ring")) nm.deleteNotificationChannel(old) }
        if (nm.getNotificationChannel(TONE) == null) nm.createNotificationChannel(
            NotificationChannel(TONE, Lang.t(ctx, "到点提醒", "Reminders"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Lang.t(ctx, "到点弹出通知，响一声提示音", "Pops up on time with the notification sound")
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                enableVibration(true); vibrationPattern = longArrayOf(0, 300, 200, 300)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            })
        if (nm.getNotificationChannel(ALARM) == null) nm.createNotificationChannel(
            NotificationChannel(ALARM, Lang.t(ctx, "到点响铃", "Reminders (alarm)"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Lang.t(ctx, "像闹钟一样响铃（静音模式也会响），点「停止」或打开 App 停下", "Rings like an alarm, also on silent; stop it from the notification")
                setSound(null, null); enableVibration(false) // AlarmService plays and vibrates
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                setBypassDnd(true)
            })
        return if (ring) ALARM else TONE
    }

    /** Kept for callers: no insistent flag any more (the alarm sound comes from AlarmService). */
    fun finish(builder: NotificationCompat.Builder, @Suppress("UNUSED_PARAMETER") ring: Boolean): android.app.Notification = builder.build()

    /**
     * Shows a reminder. With [ring] the alarm plays from AlarmService (a foreground service, allowed to start from an
     * exact alarm); if the phone refuses that, the same reminder falls back to the tone channel so it still makes a sound.
     */
    @SuppressLint("MissingPermission")
    fun post(ctx: Context, notifId: Int, ring: Boolean, build: (String) -> NotificationCompat.Builder) {
        if (ring) {
            val stop = PendingIntent.getService(ctx, notifId + 1, Intent(ctx, AlarmService::class.java).setAction(AlarmService.STOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = build(alertChannel(ctx, true)).addAction(0, Lang.t(ctx, "停止响铃", "Stop"), stop)
                .setDeleteIntent(stop).setCategory(NotificationCompat.CATEGORY_ALARM).build()
            if (AlarmService.start(ctx, notifId, n)) return
        }
        NotificationManagerCompat.from(ctx).notify(notifId, build(alertChannel(ctx, false)).build())
    }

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
        val notifId = 2000 + (id.hashCode() and 0xFFFF)
        val done = PendingIntent.getBroadcast(
            ctx, notifId, Intent(ctx, CompleteReceiver::class.java).setAction(LockCard.ACTION_COMPLETE).putExtra("id", id).putExtra("notification", notifId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val open2 = PendingIntent.getActivity(ctx, notifId, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        post(ctx, notifId, ringIt) { channel ->
            NotificationCompat.Builder(ctx, channel)
                .setSmallIcon(R.drawable.ic_stat_check)
                .setContentTitle(title)
                .setContentText(Lang.t(ctx, "$time 到了", "It's $time"))
                .setContentIntent(open2)
                .addAction(0, Lang.t(ctx, "完成", "Done"), done)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        }
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Reminders.ring(context, intent.getStringExtra("id") ?: return, intent.getStringExtra("title") ?: "", intent.getStringExtra("time") ?: "",
            intent.getBooleanExtra("ring", true))
    }
}
