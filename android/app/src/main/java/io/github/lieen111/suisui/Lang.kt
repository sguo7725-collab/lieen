package io.github.lieen111.suisui

import android.content.Context

/** The app's language setting (settings.lang, written by the page): "en" switches native text to English. */
object Lang {
    fun en(ctx: Context): Boolean = runCatching {
        TodoStore.view(ctx)?.optJSONObject("settings")?.optString("lang") == "en"
    }.getOrDefault(false)

    fun t(ctx: Context, zh: String, en: String): String = if (en(ctx)) en else zh
}
