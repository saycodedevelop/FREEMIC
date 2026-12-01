package com.karaokelink.presentation

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import com.karaokelink.R

/** Version, links and the bundled CHANGELOG used by About, the manual and version history. */
object AppInfo {
    const val PROJECT_URL = "https://github.com/saycodedevelop/FREEMIC"
    const val RELEASES_URL = "https://github.com/saycodedevelop/FREEMIC/releases"
    const val WEB_MIC_URL = "https://saycodedevelop.github.io/FREEMIC/"
    const val SUPPORT_URL = "https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md"

    fun version(context: Context): String = runCatching {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName
    }.getOrNull().orEmpty().ifBlank { "?" }

    fun readChangelog(context: Context): String? = runCatching {
        context.assets.open(Changelog.ASSET).bufferedReader(Charsets.UTF_8).use { it.readText() }
    }.getOrNull()

    /** Releases for the app language, newest first; empty when the asset is missing. */
    fun releases(context: Context): List<Changelog.Release> = readChangelog(context)?.let {
        Changelog.parse(it, Changelog.tagFor(context.resources.configuration.locales[0]),
            context.getString(R.string.changelog_latest, version(context)))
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
