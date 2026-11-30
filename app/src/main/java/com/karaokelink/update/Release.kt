package com.karaokelink.update

import org.json.JSONObject

/** Canonical release version `X.Y.Z` (tags carry a leading `v`), ordered like scripts/release_version.py. */
data class AppVersion(val major: Int, val minor: Int, val patch: Int) : Comparable<AppVersion> {
    override fun compareTo(other: AppVersion) = compareValuesBy(this, other, { it.major }, { it.minor }, { it.patch })
    override fun toString() = "$major.$minor.$patch"

    companion object {
        private val pattern = Regex("""v?(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})""")

        /** Null for anything that is not a plain semantic version (previews, suffixes, blanks). */
        fun parse(value: String?): AppVersion? {
            val match = pattern.matchEntire(value?.trim() ?: return null) ?: return null
            val (major, minor, patch) = match.destructured
            return AppVersion(major.toInt(), minor.toInt(), patch.toInt())
        }
    }
}

/** The parts of a GitHub release the updater needs. */
data class Release(
    val version: AppVersion,
    val apkName: String,
    val apkUrl: String,
    val apkSize: Long,
    val sumsUrl: String,
    val pageUrl: String,
    val body: String
)

object ReleaseParser {
    const val SUMS = "SHA256SUMS.txt"
    fun apkName(version: AppVersion) = "KaraokeLink-$version.apk"

    /**
     * Parses `GET /repos/{owner}/{repo}/releases/latest`. Null when the release is a draft or
     * prerelease, the tag is not `vX.Y.Z`, or the APK or [SUMS] asset is missing.
     */
    fun parse(json: String): Release? = runCatching {
        val root = JSONObject(json)
        if (root.optBoolean("draft") || root.optBoolean("prerelease")) return null
        val tag = root.optString("tag_name")
        if (!tag.startsWith("v")) return null
        val version = AppVersion.parse(tag) ?: return null
        val assets = root.optJSONArray("assets") ?: return null
        var apk: JSONObject? = null
        var sums: JSONObject? = null
        for (i in 0 until assets.length()) {
            val asset = assets.optJSONObject(i) ?: continue
            when (asset.optString("name")) {
                apkName(version) -> apk = asset
                SUMS -> sums = asset
            }
        }
        val apkUrl = apk?.optString("browser_download_url").orEmpty()
        val sumsUrl = sums?.optString("browser_download_url").orEmpty()
        if (!apkUrl.startsWith("https://") || !sumsUrl.startsWith("https://")) return null
        Release(version, apkName(version), apkUrl, apk!!.optLong("size", 0), sumsUrl,
            root.optString("html_url"), root.optString("body"))
    }.getOrNull()

    private val sumLine = Regex("""([0-9a-fA-F]{64}) [ *]([^/\\]+)""")

    /** `<sha256>  <filename>` lines (sha256sum format) to filename → lowercase digest; null if malformed or duplicated. */
    fun parseSums(text: String): Map<String, String>? {
        val result = linkedMapOf<String, String>()
        for (raw in text.removePrefix("\uFEFF").lineSequence()) {
            val line = raw.trimEnd('\r')
            if (line.isBlank()) continue
            val match = sumLine.matchEntire(line) ?: return null
            val (digest, name) = match.destructured
            if (result.put(name, digest.lowercase()) != null) return null
        }
        return result
    }

    private val summaryNames = mapOf("th" to "ไทย", "en" to "English", "zh-CN" to "简体中文", "vi" to "Tiếng Việt", "id" to "Bahasa Indonesia")

    /**
     * Up to [max] "what changed" bullets for a changelog language tag (th, en, zh-CN, vi, id).
     * Release notes hold one `<details><summary><b>Language</b></summary>` block per language;
     * English, then the first bullets of the body, are the fallbacks.
     */
    fun notes(body: String, language: String, max: Int = 3): List<String> {
        val lines = body.lineSequence().map { it.trim() }.toList()
        fun bulletsAfter(start: Int): List<String> = lines.drop(start).asSequence()
            .takeWhile { !it.startsWith("<details") && !it.startsWith("</details") }
            .filter { it.startsWith("- ") }.map { plain(it.removePrefix("- ")) }.filter { it.isNotEmpty() }.take(max).toList()
        for (tag in listOf(language, "en")) {
            val name = summaryNames[tag] ?: continue
            val index = lines.indexOfFirst { it.startsWith("<summary") && plain(it) == name }
            if (index >= 0) bulletsAfter(index + 1).takeIf { it.isNotEmpty() }?.let { return it }
        }
        return lines.filter { it.startsWith("- ") }.map { plain(it.removePrefix("- ")) }.filter { it.isNotEmpty() }.take(max)
    }

    private fun plain(text: String) = text
        .replace(Regex("""<[^>]+>"""), "")
        .replace(Regex("""!?\[([^\]]*)]\([^)]*\)"""), "$1")
        .replace("`", "").replace("**", "").replace("__", "")
        .trim()
}
