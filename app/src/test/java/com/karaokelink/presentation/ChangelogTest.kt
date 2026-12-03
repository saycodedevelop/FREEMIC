package com.karaokelink.presentation

import com.karaokelink.presentation.Changelog.Kind
import com.karaokelink.presentation.Changelog.Line
import java.time.Instant
import java.time.ZoneId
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
        for (tag in listOf("ru", "ja", "ko", "es", "pt-BR", "pt", "pt-PT", "fr", "de", "hi", "ar", "ar-u-nu-latn"))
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
    @Test fun datedHeadingsGiveTheTitleAndReleaseTimesInFileOrder() {
        val markdown = "## [Unreleased]\n\n### [en] English\n\n- Next\n\n" +
            "## [0.7.8] - 2026-12-02 02:02:20 +07:00\n\n### [en] English\n\n- Feedback\n\n" +
            "## [0.5.x] - 2026-11-30 20:24:55 +07:00 – 2026-11-30 23:41:15 +07:00\n\n- Range\n\n" +
            "## [0.1.0] - 2026-11-21 23:14:42 +07:00 — Preview\n\n- First\n\n" +
            "## [0.0.9] — Preview\n\n- Undated\n"
        val built = Instant.parse("2026-12-03T10:00:00Z")
        val releases = Changelog.parse(markdown, "en", "v0.7.9 (latest)", built)
        assertEquals(listOf("v0.7.9 (latest)", "v0.7.8", "v0.5.x", "v0.1.0 — Preview", "v0.0.9 — Preview"), releases.map { it.title })
        assertEquals(listOf(built), releases[0].times)
        assertEquals(listOf(Instant.parse("2026-12-01T19:02:20Z")), releases[1].times)
        assertEquals(listOf(Instant.parse("2026-11-30T13:24:55Z"), Instant.parse("2026-11-30T16:41:15Z")), releases[2].times)
        assertEquals(listOf(Instant.parse("2026-11-21T16:14:42Z")), releases[3].times)
        assertEquals(emptyList<Instant>(), releases[4].times)
        assertEquals(emptyList<Instant>(), Changelog.parse(markdown, "en", "latest")[0].times)
    }
    @Test fun releaseTimesAreLocalizedAndConvertedToTheViewersTimeZone() {
        val time = listOf(Instant.parse("2026-12-01T19:02:20Z"))
        // JDK 20+ puts a narrow no-break space before AM/PM.
        val english = { zone: String -> Changelog.formatTimes(time, Locale.US, ZoneId.of(zone)).replace('\u202F', ' ') }
        assertEquals("Dec 2, 2026, 2:02:20 AM", english("Asia/Bangkok"))
        assertEquals("Dec 1, 2026, 7:02:20 PM", english("UTC"))
        // Thai reads the Buddhist year, like Intl.DateTimeFormat("th") in the PC app and web microphone.
        assertEquals("2 ธ.ค. 2569 02:02:20", Changelog.formatTimes(time, Locale.forLanguageTag("th"), ZoneId.of("Asia/Bangkok")))
        val range = listOf(Instant.parse("2026-11-30T13:24:55Z"), Instant.parse("2026-11-30T16:41:15Z"))
        assertEquals("30 พ.ย. 2569 20:24:55 – 30 พ.ย. 2569 23:41:15", Changelog.formatTimes(range, Locale.forLanguageTag("th"), ZoneId.of("Asia/Bangkok")))
        // Arabic: Gregorian dates with digits 0-9, like the rest of the app.
        val arabic = Changelog.formatTimes(time, AppLanguage.locale("ar"), ZoneId.of("Asia/Bangkok"))
        assertTrue(arabic, arabic.contains("2026") && arabic.contains("2:02:20") && arabic.none { it in '\u0660'..'\u0669' })
        assertEquals(Instant.parse("2026-12-01T19:02:20Z"), Changelog.instant("2026-12-02T02:02:20+07:00"))
        assertEquals(Instant.parse("2026-12-01T19:02:20Z"), Changelog.instant("2026-12-02 02:02:20 +0700"))
        assertNull(Changelog.instant(""))
        assertNull(Changelog.instant("yesterday"))
    }
    @Test fun plainTextStripsInlineMarkdown() {
        assertEquals("Read docs and run gradlew now", Changelog.plain("Read [docs](https://x.y/z) and run `gradlew` **now**"))
    }
}
