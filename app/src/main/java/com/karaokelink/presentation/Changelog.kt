package com.karaokelink.presentation

import java.util.Locale

/**
 * Plain-text reader for the repository CHANGELOG.md bundled as an asset at build time.
 * `## [Unreleased]` holds one `### [tag] Language` subsection per app language; older
 * releases are Thai-only with free `### heading` subsections and are shown as written.
 */
object Changelog {
    const val ASSET = "CHANGELOG.md"
    enum class Kind { HEADING, BULLET, TEXT }
    data class Line(val kind: Kind, val text: String)
    data class Release(val title: String, val lines: List<Line>)

    private val linkDefinition = Regex("""^\[[^\]]+]:\s+\S+.*$""")
    private val languageHeading = Regex("""^\[([A-Za-z]{2,3}(?:-[A-Za-z0-9]+)?)]\s*.*$""")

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
     */
    fun parse(markdown: String, language: String, latestTitle: String): List<Release> {
        val releases = mutableListOf<Release>()
        var title: String? = null
        var body = mutableListOf<String>()
        fun flush() {
            val name = title ?: return
            val unreleased = name.startsWith("[Unreleased]", ignoreCase = true)
            val lines = if (unreleased) localized(body, language) else body.mapNotNull(::line)
            if (lines.isNotEmpty()) releases += Release(if (unreleased) latestTitle else releaseTitle(name), lines)
        }
        markdown.lineSequence().forEach { raw ->
            val text = raw.trimEnd()
            if (text.startsWith("## ")) { flush(); title = text.removePrefix("## ").trim(); body = mutableListOf() }
            else if (title != null) body += text
        }
        flush()
        return releases
    }

    /** "[0.3.1]" -> "v0.3.1", "[0.1.0] — Preview" -> "v0.1.0 — Preview". */
    private fun releaseTitle(heading: String): String {
        val match = Regex("""^\[([^\]]+)](.*)$""").find(heading) ?: return plain(heading)
        val version = match.groupValues[1].trim()
        val prefix = if (version.firstOrNull()?.isDigit() == true) "v" else ""
        return plain(prefix + version + match.groupValues[2].trimEnd())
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
