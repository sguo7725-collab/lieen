package io.github.lieen111.suisui

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Bundle
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/**
 * Home-screen widget "碎碎清单 · 今天": today's open tasks with a tap-to-complete circle, the progress, and
 * a + that opens the app. Refreshed whenever the data changes (LockCard.update).
 */
class SuiSuiWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) = ids.forEach { draw(ctx, manager, it) }

    /** Resized on the home screen: redraw so the rounded background keeps its shape. */
    override fun onAppWidgetOptionsChanged(ctx: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle?) = draw(ctx, manager, id)

    companion object {
        /** Colours for the widget, from settings.widgetStyle: card (= the lock-screen card's colour, transparency
            and text colour), dark (墨黑), light (雾白) or clear (透明, white text over the wallpaper). */
        data class Look(val top: Int, val bottom: Int, val ink: Int, val sub: Int, val lightInk: Boolean)

        fun look(ctx: Context): Look {
            val st = TodoStore.state(ctx)?.optJSONObject("settings")
            val white = Color.parseColor("#F5F5F7"); val black = Color.parseColor("#1D1D1F")
            fun light(ink: Boolean) = if (ink) Look(0, 0, white, Color.argb(200, 245, 245, 247), true) else Look(0, 0, black, Color.argb(170, 29, 29, 31), false)
            return when (st?.optString("widgetStyle", "card")) {
                "dark" -> Look(Color.parseColor("#3A3A3D"), Color.parseColor("#0A0A0B"), white, Color.argb(204, 255, 255, 255), true)
                "light" -> Look(Color.argb(240, 255, 255, 255), Color.argb(240, 242, 242, 247), black, Color.parseColor("#8E8E93"), false)
                "clear" -> Look(Color.argb(56, 0, 0, 0), Color.argb(56, 0, 0, 0), white, Color.argb(220, 255, 255, 255), true)
                else -> {
                    val hex = st?.optString("cardColor").orEmpty()
                    val rgb = runCatching { Color.parseColor(if (Regex("^#[0-9a-fA-F]{6}$").matches(hex)) hex else "#1C1C1E") }.getOrDefault(Color.parseColor("#1C1C1E"))
                    val see = when (st?.optString("cardMaterial")) { "glass" -> .55; "flat" -> 1.0; else -> .8 }
                    // No blur on the home screen, so keep enough colour to stay readable.
                    val alpha = ((1 - (st?.optDouble("cardTransparency", 18.0) ?: 18.0) / 100) * see).coerceIn(.3, 1.0)
                    val a = (alpha * 255).toInt()
                    val r = Color.red(rgb); val g = Color.green(rgb); val b = Color.blue(rgb)
                    val lum = listOf(r, g, b).mapIndexed { i, v -> val c = v / 255.0; (if (c <= .04045) c / 12.92 else Math.pow((c + .055) / 1.055, 2.4)) * doubleArrayOf(.2126, .7152, .0722)[i] }.sum()
                    val lightInk = when (st?.optString("cardText")) { "light" -> true; "dark" -> false; else -> lum < .2 }
                    val shade = { f: Double -> Color.argb(a, (r * f).toInt().coerceIn(0, 255), (g * f).toInt().coerceIn(0, 255), (b * f).toInt().coerceIn(0, 255)) }
                    light(lightInk).copy(top = shade(1.12), bottom = shade(.82))
                }
            }
        }

        /** Rounded, gradient background as a bitmap at the widget's size (RemoteViews cannot recolour a shape). */
        private fun background(ctx: Context, manager: AppWidgetManager, id: Int, l: Look): Bitmap {
            val o = runCatching { manager.getAppWidgetOptions(id) }.getOrNull()
            val dpW = (o?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) ?: 0).takeIf { it > 0 } ?: 250
            val dpH = (o?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) ?: 0).takeIf { it > 0 } ?: 110
            val scale = (ctx.resources.displayMetrics.density).coerceAtMost(2.5f)
            val w = (dpW * scale).toInt().coerceIn(60, 1200); val h = (dpH * scale).toInt().coerceIn(60, 1200)
            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), l.top, l.bottom, Shader.TileMode.CLAMP) }
            val r = 24 * scale
            Canvas(bmp).drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), r, r, p)
            return bmp
        }

        private fun component(ctx: Context) = ComponentName(ctx, SuiSuiWidget::class.java)

        /** Is the card already on the home screen? */
        fun placed(ctx: Context): Boolean =
            runCatching { AppWidgetManager.getInstance(ctx)?.getAppWidgetIds(component(ctx))?.isNotEmpty() == true }.getOrDefault(false)

        fun pinSupported(ctx: Context): Boolean =
            android.os.Build.VERSION.SDK_INT >= 26 &&
                runCatching { AppWidgetManager.getInstance(ctx)?.isRequestPinAppWidgetSupported == true }.getOrDefault(false)

        /** Android 8+: the launcher's own "添加到主屏幕" dialog. Some launchers (older MIUI/EMUI) don't offer it. */
        fun requestPin(ctx: Context): Boolean {
            if (!pinSupported(ctx)) return false
            return runCatching { AppWidgetManager.getInstance(ctx).requestPinAppWidget(component(ctx), null, null) }.getOrDefault(false)
        }

        fun updateAll(ctx: Context) {
            val manager = AppWidgetManager.getInstance(ctx) ?: return
            val ids = manager.getAppWidgetIds(component(ctx))
            if (ids.isEmpty()) return
            ids.forEach { draw(ctx, manager, it) }
            @Suppress("DEPRECATION")
            manager.notifyAppWidgetViewDataChanged(ids, R.id.widget_list)
        }

        private fun draw(ctx: Context, manager: AppWidgetManager, id: Int) {
            val s = TodoStore.state(ctx)
            val open = s?.let { TodoStore.pending(it) } ?: emptyList()
            val done = s?.let { st -> TodoStore.done(st).count { TodoStore.dueToday(it) } } ?: 0
            val views = RemoteViews(ctx.packageName, R.layout.widget_suisui)
            val l = look(ctx)
            runCatching { views.setImageViewBitmap(R.id.widget_bg_img, background(ctx, manager, id, l)) }
            views.setTextColor(R.id.widget_title, l.ink)
            views.setTextColor(R.id.widget_count, l.sub)
            views.setTextColor(R.id.widget_empty, l.sub)
            views.setTextColor(R.id.widget_add, l.ink)
            views.setInt(R.id.widget_add, "setBackgroundResource", if (l.lightInk) R.drawable.widget_add_bg else R.drawable.widget_add_bg_dark)
            views.setTextViewText(R.id.widget_title, Lang.t(ctx, "今天的待办", "Today's to-dos"))
            views.setTextViewText(R.id.widget_empty, Lang.t(ctx, "今天的事都完成了 ✓", "All done for today ✓"))
            views.setTextViewText(R.id.widget_count, if (open.isEmpty() && done == 0) "" else "$done/${open.size + done}")
            val app = PendingIntent.getActivity(ctx, 10, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_header, app)
            views.setOnClickPendingIntent(R.id.widget_add, app)
            val service = Intent(ctx, WidgetService::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            service.data = Uri.parse(service.toUri(Intent.URI_INTENT_SCHEME))
            @Suppress("DEPRECATION")
            views.setRemoteAdapter(R.id.widget_list, service)
            views.setEmptyView(R.id.widget_list, R.id.widget_empty)
            // Rows fill in the task id; the template must be mutable for that.
            val complete = PendingIntent.getBroadcast(
                ctx, 11, Intent(ctx, CompleteReceiver::class.java).setAction(LockCard.ACTION_COMPLETE),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            )
            views.setPendingIntentTemplate(R.id.widget_list, complete)
            manager.updateAppWidget(id, views)
        }
    }
}

class WidgetService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = object : RemoteViewsFactory {
        private var rows: List<Pair<String, String>> = emptyList()
        private var look = SuiSuiWidget.look(applicationContext)
        override fun onCreate() {}
        override fun onDataSetChanged() {
            look = SuiSuiWidget.look(applicationContext)
            val s = TodoStore.state(applicationContext)
            rows = (s?.let { TodoStore.pending(it) } ?: emptyList()).take(20).map { val t = it.optString("time"); it.optString("id") to (it.optString("title") + (if (Regex("^\\d{2}:\\d{2}$").matches(t)) "  · $t" else "")) }
        }
        override fun onDestroy() {}
        override fun getCount() = rows.size
        override fun getViewAt(position: Int): RemoteViews {
            val (id, title) = rows.getOrNull(position) ?: ("" to "")
            return RemoteViews(packageName, R.layout.widget_row).apply {
                setTextViewText(R.id.widget_row_title, title)
                setTextColor(R.id.widget_row_title, look.ink)
                setInt(R.id.widget_row_circle, "setColorFilter", look.sub)
                setOnClickFillInIntent(R.id.widget_row_check, Intent().putExtra("id", id))
            }
        }
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 1
        override fun getItemId(position: Int) = rows.getOrNull(position)?.first?.hashCode()?.toLong() ?: position.toLong()
        override fun hasStableIds() = true
    }
}
