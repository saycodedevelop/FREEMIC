package com.karaokelink.presentation

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import com.karaokelink.BuildConfig
import com.karaokelink.R

/** Version, links and the bundled CHANGELOG used by About, the manual and version history. */
object AppInfo {
    const val PROJECT_URL = "https://github.com/saycodedevelop/FREEMIC"
    const val RELEASES_URL = "https://github.com/saycodedevelop/FREEMIC/releases"
    const val WEB_MIC_URL = "https://saycodedevelop.github.io/FREEMIC/"
    const val SUPPORT_URL = "https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md"
    /** Privacy Policy and Terms of Use pages (built from docs/PRIVACY.md and docs/TERMS.md). */
    const val PRIVACY_URL = "https://saycodedevelop.github.io/FREEMIC/privacy.html"
    const val TERMS_URL = "https://saycodedevelop.github.io/FREEMIC/terms.html"
    /** The pages' language codes (`?lang=`); anything else falls back to English there. */
    private val LEGAL_LANGUAGES = listOf("th", "en", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi", "ar")

    /** [PRIVACY_URL] or [TERMS_URL] in the app language, e.g. `…/privacy.html?lang=pt-BR`. */
    fun legalUrl(page: String, locale: java.util.Locale): String {
        val tag = when (locale.language) {
            "in" -> "id"
            "zh" -> "zh-CN"
            "pt" -> "pt-BR"
            else -> locale.language
        }
        return if (tag in LEGAL_LANGUAGES) "$page?lang=$tag" else page
    }

    fun version(context: Context): String = runCatching {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName
    }.getOrNull().orEmpty().ifBlank { "?" }

    fun readChangelog(context: Context): String? = runCatching {
        context.assets.open(Changelog.ASSET).bufferedReader(Charsets.UTF_8).use { it.readText() }
    }.getOrNull()

    /** Build time of this APK (commit time from Gradle, see app/build.gradle.kts); null when unknown. */
    fun buildTime(): java.time.Instant? = Changelog.instant(BuildConfig.BUILD_TIME)

    /** Releases for the app [locale], in file order (newest first); empty when the asset is missing. */
    fun releases(context: Context, locale: java.util.Locale): List<Changelog.Release> = readChangelog(context)?.let {
        Changelog.parse(it, Changelog.tagFor(locale), context.getString(R.string.changelog_latest, version(context)), buildTime())
    }.orEmpty()

    /** Opens a link in the browser; without one, copies the link and says so instead of crashing. */
    fun open(activity: Activity, url: String) {
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            activity.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("KaraokeLink", url))
            Toast.makeText(activity, activity.getString(R.string.no_browser, url), Toast.LENGTH_LONG).show()
        }
    }
}
