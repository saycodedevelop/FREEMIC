package com.karaokelink.presentation

import android.app.Activity
import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.LocaleList
import java.util.Locale

/** Native app locales on Android 13+, persisted context override on Android 9–12. */
object AppLanguage {
    val tags = listOf("", "th", "en", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi")
    private const val PREFERENCES = "karaokelink-language"
    fun selected(context: Context): String = if (Build.VERSION.SDK_INT >= 33)
        context.getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags()
    else context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getString("tag", "") ?: ""

    fun wrap(context: Context): Context {
        if (Build.VERSION.SDK_INT >= 33) return context
        val tag = selected(context)
        if (tag.isEmpty()) return context
        val configuration = Configuration(context.resources.configuration)
        configuration.setLocales(LocaleList(Locale.forLanguageTag(tag)))
        return context.createConfigurationContext(configuration)
    }

    fun select(activity: Activity, tag: String) {
        require(tag in tags)
        if (selected(activity) == tag) return
        if (Build.VERSION.SDK_INT >= 33) {
            activity.getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags(tag)
        } else {
            activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().putString("tag", tag).commit()
            activity.recreate()
        }
    }

    /** Native names shown in the picker, index-aligned with [tags]; [tags][0] is the system default. */
    val names = listOf("ไทย", "English", "简体中文", "Tiếng Việt", "Bahasa Indonesia",
        "Русский", "日本語", "한국어", "Español", "Português (Brasil)", "Français", "Deutsch", "हिन्दी")
}
