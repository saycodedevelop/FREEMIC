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
    val tags = listOf("", "en", "th", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi", "ar")
    private const val PREFERENCES = "karaokelink-language"

    /**
     * App locale for a picker [tag]. Arabic gets the "nu-latn" keyword ("ar-u-nu-latn"): numbers read
     * 0-9 like the PC app and the web microphone, not ٠-٩. It still resolves values-ar and lays out right to left.
     */
    fun locale(tag: String): Locale = withLatinDigits(Locale.forLanguageTag(tag))

    /** [locale] with digits 0-9 when it is Arabic and names no numbering system; any other locale as is. */
    fun withLatinDigits(locale: Locale): Locale =
        if (locale.language != "ar" || locale.getUnicodeLocaleType("nu") != null) locale
        else runCatching { Locale.Builder().setLocale(locale).setUnicodeLocaleKeyword("nu", "latn").build() }.getOrDefault(locale)

    /** Picker tag of the chosen app language ("" = system default); "ar-u-nu-latn" reads "ar". */
    fun selected(context: Context): String = (if (Build.VERSION.SDK_INT >= 33)
        context.getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags()
    else context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getString("tag", "") ?: "").substringBefore("-u-")

    /**
     * Context in the chosen app language (Android 9–12; Android 13+ applies it natively). An Arabic
     * locale that still has Arabic-Indic digits (Arabic as the system language) gets digits 0-9 here.
     */
    fun wrap(context: Context): Context {
        val current = context.resources.configuration.locales
        val tag = if (Build.VERSION.SDK_INT >= 33) "" else selected(context)
        val locales = if (tag.isNotEmpty()) LocaleList(locale(tag))
            else LocaleList(*Array(current.size()) { withLatinDigits(current[it]) })
        if (locales == current) return context
        val configuration = Configuration(context.resources.configuration)
        configuration.setLocales(locales)
        return context.createConfigurationContext(configuration)
    }

    fun select(activity: Activity, tag: String) {
        require(tag in tags)
        if (selected(activity) == tag) return
        if (Build.VERSION.SDK_INT >= 33) {
            activity.getSystemService(LocaleManager::class.java).applicationLocales =
                if (tag.isEmpty()) LocaleList.getEmptyLocaleList() else LocaleList(locale(tag))
        } else {
            activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().putString("tag", tag).commit()
            activity.recreate()
        }
    }

    /** Native names shown in the picker, index-aligned with [tags]; [tags][0] is the system default. */
    val names = listOf("English", "ไทย", "简体中文", "Tiếng Việt", "Bahasa Indonesia",
        "Русский", "日本語", "한국어", "Español", "Português (Brasil)", "Français", "Deutsch", "हिन्दी", "العربية")
}
