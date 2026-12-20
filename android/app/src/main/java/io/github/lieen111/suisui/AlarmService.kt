package io.github.lieen111.suisui

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/**
 * 1.48 到点响铃: plays the phone's alarm sound on the ALARM stream (so it rings on silent / vibrate, like the clock
 * app) and vibrates, for at most a minute. It runs as a short foreground service started from the exact alarm
 * (Android allows that start); the heads-up notification it shows carries 完成 and 停止响铃. Opening the app, 完成,
 * 停止响铃 or swiping the notification away stops it. After it stops, the notification stays (dismissible).
 */
class AlarmService : Service() {
    companion object {
        const val STOP = "io.github.lieen111.suisui.ALARM_STOP"
        private const val RING_MS = 60_000L
        @Volatile var running = false; private set

        /** Starts ringing with [n] as the notification. False if the phone refused (the caller then posts a normal one). */
        fun start(ctx: Context, notifId: Int, n: Notification): Boolean = runCatching {
            val i = Intent(ctx, AlarmService::class.java).putExtra("id", notifId).putExtra("n", n)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
            true
        }.getOrDefault(false)

        fun stop(ctx: Context) {
            if (!running) return
            runCatching { ctx.startService(Intent(ctx, AlarmService::class.java).setAction(STOP)) }
        }
    }

    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private val handler = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) { quiet(); stopSelf(); return START_NOT_STICKY }
        val id = intent?.getIntExtra("id", 0) ?: 0
        val n: Notification? = if (Build.VERSION.SDK_INT >= 33) intent?.getParcelableExtra("n", Notification::class.java)
            else @Suppress("DEPRECATION") intent?.getParcelableExtra("n")
        if (n == null || id == 0) { stopSelf(); return START_NOT_STICKY }
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(id, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(id, n)
        } catch (e: Exception) {
            // not allowed to run in the foreground now: still show the reminder, with the notification sound
            runCatching { androidx.core.app.NotificationManagerCompat.from(this).notify(id, n) }
            stopSelf(); return START_NOT_STICKY
        }
        running = true
        play()
        handler.removeCallbacksAndMessages(null)
        handler.postDelayed({ quiet(); stopSelf() }, RING_MS)
        return START_NOT_STICKY
    }

    private fun play() {
        stopSound()
        val uri = RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        player = runCatching {
            MediaPlayer().apply {
                setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                setDataSource(this@AlarmService, uri)
                isLooping = true
                prepare(); start()
            }
        }.getOrNull()
        if (player == null) runCatching { // no usable alarm sound: the ringtone through a Ringtone object
            RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))?.apply {
                audioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(); play()
            }
        }
        vibrator = if (Build.VERSION.SDK_INT >= 31) getSystemService(VibratorManager::class.java)?.defaultVibrator
            else @Suppress("DEPRECATION") getSystemService(Vibrator::class.java)
        runCatching {
            val pattern = longArrayOf(0, 600, 500, 600, 1200)
            if (Build.VERSION.SDK_INT >= 26) vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
            else @Suppress("DEPRECATION") vibrator?.vibrate(pattern, 0)
        }
    }

    private fun stopSound() {
        runCatching { player?.stop() }; runCatching { player?.release() }; player = null
        runCatching { vibrator?.cancel() }
    }

    private fun quiet() {
        handler.removeCallbacksAndMessages(null)
        stopSound()
        running = false
        // keep the reminder on screen, but no longer tied to the service (dismissible)
        runCatching { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH) else @Suppress("DEPRECATION") stopForeground(false) }
    }

    override fun onDestroy() { quiet(); super.onDestroy() }
}
