package com.karaokelink.presentation

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.Toast
import com.karaokelink.R
import com.karaokelink.core.network.HostSessions

/** About, user manual and bundled version history, all rendered with the shared sheet style. */
object AppInfo {
    const val PROJECT_URL = "https://github.com/saycodedevelop/FREEMIC"
    const val RELEASES_URL = "https://github.com/saycodedevelop/FREEMIC/releases"
    const val WEB_MIC_URL = "https://saycodedevelop.github.io/FREEMIC/"

    fun version(context: Context): String = runCatching {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName
    }.getOrNull().orEmpty().ifBlank { "?" }

    fun readChangelog(context: Context): String? = runCatching {
        context.assets.open(Changelog.ASSET).bufferedReader(Charsets.UTF_8).use { it.readText() }
    }.getOrNull()

    /** Opens a link in the browser; without one, copies the link and says so instead of crashing. */
    fun open(activity: Activity, url: String) {
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            activity.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("KaraokeLink", url))
            Toast.makeText(activity, activity.getString(R.string.no_browser, url), Toast.LENGTH_LONG).show()
        }
    }

    fun about(activity: Activity): View {
        val content = column(activity)
        content.addView(AppUi.label(activity, "KaraokeLink", 24f, bold = true))
        content.addView(AppUi.label(activity, activity.getString(R.string.about_version, version(activity)), 14f, AppUi.mint, true).apply {
            tag = "about-version"; setPadding(0, dp(activity, 6), 0, dp(activity, 2))
        })
        content.addView(AppUi.label(activity, activity.getString(R.string.about_developer), 14f, AppUi.muted).apply {
            tag = "about-developer"; setPadding(0, 0, 0, dp(activity, 12))
        })
        paragraph(activity, content, activity.getString(R.string.about_description, HostSessions.MAX_MICROPHONES))
        paragraph(activity, content, activity.getString(R.string.about_privacy), AppUi.muted)
        for ((label, url) in listOf(R.string.about_project to PROJECT_URL, R.string.about_downloads to RELEASES_URL, R.string.about_web_mic to WEB_MIC_URL)) {
            val link = AppUi.action(activity, activity.getString(label), false).apply {
                tag = url; contentDescription = "${activity.getString(label)}, $url"
                setOnClickListener { open(activity, url) }
            }
            content.addView(link, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(activity, 8) })
            content.addView(AppUi.label(activity, url, 12f, AppUi.muted).apply {
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                setPadding(dp(activity, 4), dp(activity, 4), 0, 0)
            })
        }
        return content
    }

    fun manual(activity: Activity, quickGuide: () -> Unit): View {
        val content = column(activity)
        val max = HostSessions.MAX_MICROPHONES
        val sections = listOf(
            R.string.manual_before_title to activity.getString(R.string.manual_before),
            R.string.manual_player_title to activity.getString(R.string.manual_player),
            R.string.manual_mic_title to activity.getString(R.string.manual_mic, max),
            R.string.manual_tips_title to activity.getString(R.string.manual_tips),
            R.string.manual_more_title to activity.getString(R.string.manual_more))
        sections.forEachIndexed { index, (title, body) ->
            val tint = if (index == 2) AppUi.violet else AppUi.mint
            content.addView(AppUi.label(activity, activity.getString(title), 17f, tint, true).apply {
                isAccessibilityHeading = true
                setPadding(0, dp(activity, if (index == 0) 0 else 16), 0, dp(activity, 6))
            })
            paragraph(activity, content, body)
        }
        content.addView(AppUi.action(activity, activity.getString(R.string.guide_open), false).apply {
            tag = "manual-quick-guide"; setOnClickListener { quickGuide() }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(activity, 16) })
        return content
    }

    fun changelog(activity: Activity): View {
        val content = column(activity)
        val markdown = readChangelog(activity)
        val releases = markdown?.let {
            Changelog.parse(it, Changelog.tagFor(activity.resources.configuration.locales[0]),
                activity.getString(R.string.changelog_latest, version(activity)))
        }.orEmpty()
        if (releases.isEmpty()) {
            paragraph(activity, content, activity.getString(R.string.changelog_unavailable), AppUi.muted)
            return content
        }
        releases.forEachIndexed { index, release ->
            content.addView(AppUi.label(activity, release.title, 19f, if (index == 0) AppUi.mint else AppUi.text, true).apply {
                isAccessibilityHeading = true; tag = "changelog-release"
                setPadding(0, dp(activity, if (index == 0) 0 else 20), 0, dp(activity, 6))
            })
            for (line in release.lines) when (line.kind) {
                Changelog.Kind.HEADING -> content.addView(AppUi.label(activity, line.text, 15f, bold = true).apply {
                    setPadding(0, dp(activity, 10), 0, dp(activity, 4))
                })
                Changelog.Kind.BULLET -> {
                    val row = LinearLayout(activity).apply { gravity = Gravity.TOP; setPadding(0, dp(activity, 4), 0, dp(activity, 4)) }
                    row.addView(AppUi.label(activity, "•", 14f, AppUi.mint, true).apply {
                        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    }, LinearLayout.LayoutParams(dp(activity, 18), -2))
                    row.addView(AppUi.label(activity, line.text, 14f, AppUi.muted), LinearLayout.LayoutParams(0, -2, 1f))
                    content.addView(row)
                }
                Changelog.Kind.TEXT -> paragraph(activity, content, line.text, AppUi.muted)
            }
        }
        return content
    }

    private fun column(context: Context) = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL; setPadding(0, 0, 0, AppUi.dp(context, 8))
    }
    private fun paragraph(context: Context, parent: LinearLayout, text: String, color: Int = AppUi.text) {
        parent.addView(AppUi.label(context, text, 14f, color).apply { setPadding(0, dp(context, 4), 0, dp(context, 8)) })
    }
    private fun dp(context: Context, value: Int) = AppUi.dp(context, value)
}
