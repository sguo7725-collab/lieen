package io.github.lieen111.suisui

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/** "✓ 完成" tapped on the lock-screen card. */
class CompleteReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id") ?: return
        AlarmService.stop(context) // 完成 on a ringing reminder stops the sound
        TodoStore.complete(context, id)
        val notification = intent.getIntExtra("notification", 0)
        if (notification != 0) androidx.core.app.NotificationManagerCompat.from(context).cancel(notification)
        LockCard.update(context)
        Handler(Looper.getMainLooper()).post { TodoStore.onChange?.invoke() }
    }
}

/** Just after midnight: apply the new-day rules and redraw the card. */
class MidnightReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        LockCard.update(context)
        Handler(Looper.getMainLooper()).post { TodoStore.onChange?.invoke() }
    }
}

/** After a reboot or an app update, put the card back. */
class SystemReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        LockCard.update(context)
    }
}
