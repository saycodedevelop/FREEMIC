package com.karaokelink.presentation

import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.chrono.IsoChronology
import java.time.chrono.ThaiBuddhistChronology
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/**
 * Plain-text reader for the repository CHANGELOG.md bundled as an asset at build time.
 * `## [Unreleased]` and newer releases hold one `### [tag] Language` subsection per changelog
 * language; older releases are Thai-only with free `### heading` subsections and are shown as written.
 * Release headings carry their publish time, e.g. `## [0.7.8] - 2026-12-02 02:02:20 +07:00`, a range
 * `## [0.5.x] - <start> – <end>` for aggregated sections, and may end with a suffix (`— Preview`).
 */
object Changelog {
    const val ASSET = "CHANGELOG.md"
    enum class Kind { HEADING, BULLET, TEXT }
    data class Line(val kind: Kind, val text: String)
    /** [times]: the release time, or the start and end of a range; for the latest entry the build time. */
    data class Release(val title: String, val lines: List<Line>, val times: List<Instant> = emptyList())

    private val linkDefinition = Regex("""^\[[^\]]+]:\s+\S+.*$""")
    private val languageHeading = Regex("""^\[([A-Za-z]{2,3}(?:-[A-Za-z0-9]+)?)]\s*.*$""")
    private const val TIMESTAMP = """(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})"""
    /** After `[version]`: `- <time>`, optionally `– <end time>`, then an optional suffix. */
    private val dated = Regex("""^\s*[-–—:]?\s*$TIMESTAMP(?:\s*[–—-]\s*$TIMESTAMP)?(.*)$""")

    /** `2026-12-02 02:02:20 +07:00` (also ISO `T`, `Z` or `+0700`) as an instant; null if not a timestamp. */
    fun instant(text: String): Instant? {
        val match = Regex("""^\s*$TIMESTAMP\s*$""").find(text) ?: return null
        val (date, time, zone) = match.destructured
        return instant(date, time, zone)
    }

    private fun instant(date: String, time: String, zone: String): Instant? = runCatching {
        val offset = if (zone.length == 5 && zone[0] != 'Z') zone.substring(0, 3) + ":" + zone.substring(3) else zone
        OffsetDateTime.parse("${date}T$time$offset").toInstant()
    }.getOrNull()

    /**
     * Release time(s) as date and time in the app [locale] and the viewer's [zone]; a range reads
     * "start – end". Thai uses the Buddhist year, like Intl.DateTimeFormat in the PC app and web microphone.
     */
    fun formatTimes(times: List<Instant>, locale: Locale, zone: ZoneId = ZoneId.systemDefault()): String {
        val chronology = if (locale.language == "th") ThaiBuddhistChronology.INSTANCE else IsoChronology.INSTANCE
        val formatter = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM).withLocale(locale).withChronology(chronology).withZone(zone)
        return times.joinToString(" – ") { formatter.format(it) }
    }

    /** Changelog tag (th, en, zh-CN, vi, id) for an app locale; unknown languages read English. */
    fun tagFor(locale: Locale): String = when (locale.language) {
        "th" -> "th"
        "zh" -> "zh-CN"
        "vi" -> "vi"
        "in", "id" -> "id"
        else -> "en"
    }

    /** Inline markdown to plain text: links keep their label, code/emphasis markers are removed. */
    fun plain(text: String): String = text
        .replace(Regex("""!?\[([^\]]*)]\([^)]*\)"""), "$1")
        .replace(Regex("""<(https?://[^>]+)>"""), "$1")
        .replace("`", "")
        .replace("**", "").replace("__", "")
        .trim()

    /**
     * @param language changelog tag from [tagFor]
     * @param latestTitle label for the unreleased section, e.g. "v0.4.9 (latest)"
     * @param latestTime build time of the running version, shown with the unreleased section
     */
    fun parse(markdown: String, language: String, latestTitle: String, latestTime: Instant? = null): List<Release> {
        val releases = mutableListOf<Release>()
        var title: String? = null
        var body = mutableListOf<String>()
        fun flush() {
            val name = title ?: return
            val unreleased = name.startsWith("[Unreleased]", ignoreCase = true)
            val lines = localized(body, language)
            if (lines.isEmpty()) return
            releases += if (unreleased) Release(latestTitle, lines, listOfNotNull(latestTime))
            else releaseHeading(name).let { (title, times) -> Release(title, lines, times) }
        }
        markdown.lineSequence().forEach { raw ->
            val text = raw.trimEnd()
            if (text.startsWith("## ")) { flush(); title = text.removePrefix("## ").trim(); body = mutableListOf() }
            else if (title != null) body += text
        }
        flush()
        return releases
    }

    /**
     * "[0.3.1] - 2026-11-22 01:20:32 +07:00" -> "v0.3.1" with its time, "[0.1.0] - <time> — Preview" ->
     * "v0.1.0 — Preview"; headings without a timestamp keep their text after the version.
     */
    private fun releaseHeading(heading: String): Pair<String, List<Instant>> {
        val match = Regex("""^\[([^\]]+)](.*)$""").find(heading) ?: return plain(heading) to emptyList()
        val version = match.groupValues[1].trim()
        val prefix = if (version.firstOrNull()?.isDigit() == true) "v" else ""
        var rest = match.groupValues[2].trim()
        var times = emptyList<Instant>()
        dated.find(rest)?.let { time ->
            val g = time.groupValues
            val start = instant(g[1], g[2], g[3])
            val end = if (g[4].isEmpty()) null else instant(g[4], g[5], g[6])
            if (start != null && (g[4].isEmpty() || end != null)) { times = listOfNotNull(start, end); rest = g[7].trim() }
        }
        return plain(prefix + version + if (rest.isEmpty()) "" else " $rest") to times
    }

    private fun localized(body: List<String>, language: String): List<Line> {
        val sections = linkedMapOf<String, MutableList<String>>()
        var current: MutableList<String>? = null
        val untagged = mutableListOf<String>()
        for (text in body) {
            val tag = if (text.startsWith("### ")) languageHeading.find(text.removePrefix("### ").trim())?.groupValues?.get(1) else null
            if (tag != null) current = sections.getOrPut(tag.lowercase(Locale.ROOT)) { mutableListOf() }
            else (current ?: untagged) += text
        }
        if (sections.isEmpty()) return untagged.mapNotNull(::line)
        val chosen = sections[language.lowercase(Locale.ROOT)] ?: sections["en"] ?: sections.values.first()
        return chosen.mapNotNull(::line)
    }

    private fun line(text: String): Line? {
        val trimmed = text.trim()
        return when {
            trimmed.isEmpty() || trimmed.startsWith("# ") || linkDefinition.matches(trimmed) -> null
            trimmed.startsWith("#") -> Line(Kind.HEADING, plain(trimmed.trimStart('#')))
            trimmed.startsWith("- ") || trimmed.startsWith("* ") -> Line(Kind.BULLET, plain(trimmed.substring(2)))
            else -> Line(Kind.TEXT, plain(trimmed))
        }?.takeIf { it.text.isNotEmpty() }
    }
}
