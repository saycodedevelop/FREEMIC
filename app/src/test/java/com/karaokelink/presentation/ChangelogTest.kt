package com.karaokelink.presentation

import com.karaokelink.presentation.Changelog.Kind
import com.karaokelink.presentation.Changelog.Line
import java.util.Locale
import org.junit.Assert.*
import org.junit.Test

class ChangelogTest {
    private val sample = """
        # Changelog

        ## [Unreleased]

        ### [th] ไทย

        - รองรับไมค์ 8 เครื่อง ดู [README](README.md)

        - เพิ่ม `CHANGELOG.md` ในแอป

        ### [en] English

        - Support up to **8** microphones, see [README](README.md)
        - Bundle `CHANGELOG.md` in the app

        ### [zh-CN] 简体中文

        - 最多 8 个麦克风

        ### [vi] Tiếng Việt

        - Tối đa 8 micrô

        ### [id] Bahasa Indonesia

        - Hingga 8 mikrofon
        ## [0.3.1]

        ### เก็บรายละเอียดหน้าตา

        - ปรับโทนสี
        ข้อความอธิบาย

        ## [0.1.0] — Preview

        - เปิดเพลงในแอป

        [0.3.1]: https://example.com/compare
    """.trimIndent()

    @Test fun unreleasedShowsOnlyTheAppLanguageLabelledAsLatest() {
        val releases = Changelog.parse(sample, "en", "v0.4.9 (latest)")
        assertEquals(listOf("v0.4.9 (latest)", "v0.3.1", "v0.1.0 — Preview"), releases.map { it.title })
        assertEquals(listOf(Line(Kind.BULLET, "Support up to 8 microphones, see README"), Line(Kind.BULLET, "Bundle CHANGELOG.md in the app")), releases[0].lines)
    }
    @Test fun everyLanguageSelectsItsSubsectionWithEnglishFallback() {
        val expected = mapOf("th" to "รองรับไมค์ 8 เครื่อง ดู README", "zh-CN" to "最多 8 个麦克风", "vi" to "Tối đa 8 micrô", "id" to "Hingga 8 mikrofon", "fr" to "Support up to 8 microphones, see README")
        for ((tag, first) in expected) assertEquals(tag, first, Changelog.parse(sample, tag, "latest")[0].lines.first().text)
        assertEquals(2, Changelog.parse(sample, "th", "latest")[0].lines.size)
    }
    @Test fun taggedVersionSectionsShowOnlyTheAppLanguage() {
        val markdown = "## [Unreleased]\n\n### [th] ไทย\n\n- ใหม่\n\n### [en] English\n\n- New\n\n" +
            "## [0.6.0]\n\n### [th] ไทย\n\n- ตั้งค่าช่อง\n\n### [en] English\n\n- Channel settings\n\n## [0.3.1]\n\n- เก่า\n"
        val en = Changelog.parse(markdown, "en", "latest")
        assertEquals(listOf("latest", "v0.6.0", "v0.3.1"), en.map { it.title })
        assertEquals(listOf(Line(Kind.BULLET, "Channel settings")), en[1].lines)
        assertEquals(listOf(Line(Kind.BULLET, "ตั้งค่าช่อง")), Changelog.parse(markdown, "th", "latest")[1].lines)
        assertEquals(listOf(Line(Kind.BULLET, "Channel settings")), Changelog.parse(markdown, "ja", "latest")[1].lines)
        assertEquals(listOf(Line(Kind.BULLET, "เก่า")), en[2].lines)
    }
    @Test fun appLocalesMapToChangelogTags() {
        assertEquals("th", Changelog.tagFor(Locale.forLanguageTag("th-TH")))
        assertEquals("zh-CN", Changelog.tagFor(Locale.SIMPLIFIED_CHINESE))
        assertEquals("vi", Changelog.tagFor(Locale.forLanguageTag("vi")))
        assertEquals("id", Changelog.tagFor(Locale("in")))
        assertEquals("id", Changelog.tagFor(Locale.forLanguageTag("id-ID")))
        assertEquals("en", Changelog.tagFor(Locale.FRENCH))
        // Languages added to the UI in 0.6 have no changelog section yet: they read English.
        for (tag in listOf("ru", "ja", "ko", "es", "pt-BR", "pt", "pt-PT", "fr", "de", "hi"))
            assertEquals(tag, "en", Changelog.tagFor(Locale.forLanguageTag(tag)))
        assertEquals("Support up to 8 microphones, see README", Changelog.parse(sample, Changelog.tagFor(Locale.forLanguageTag("pt-BR")), "latest")[0].lines.first().text)
    }
    @Test fun olderReleasesKeepFreeHeadingsBulletsAndTextButNotLinkDefinitions() {
        val releases = Changelog.parse(sample, "en", "latest")
        assertEquals(listOf(Line(Kind.HEADING, "เก็บรายละเอียดหน้าตา"), Line(Kind.BULLET, "ปรับโทนสี"), Line(Kind.TEXT, "ข้อความอธิบาย")), releases[1].lines)
        assertEquals(listOf(Line(Kind.BULLET, "เปิดเพลงในแอป")), releases[2].lines)
    }
    @Test fun untaggedUnreleasedSectionAndEmptyInputStillWork() {
        val releases = Changelog.parse("## [Unreleased]\n\n- Fix\n\n## [1.0.0]\n", "en", "latest")
        assertEquals(1, releases.size)
        assertEquals(listOf(Line(Kind.BULLET, "Fix")), releases[0].lines)
        assertTrue(Changelog.parse("", "en", "latest").isEmpty())
    }
    @Test fun plainTextStripsInlineMarkdown() {
        assertEquals("Read docs and run gradlew now", Changelog.plain("Read [docs](https://x.y/z) and run `gradlew` **now**"))
    }
}
