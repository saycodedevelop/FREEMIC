package com.karaokelink.update

import java.io.File
import java.io.IOException
import java.net.URL
import java.nio.file.Files
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Robolectric only for org.json; everything else is plain JVM. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class UpdaterTest {
    private lateinit var dir: File
    @Before fun setUp() { dir = Files.createTempDirectory("updates").toFile() }

    private fun fixture() = javaClass.classLoader!!.getResource("update/latest-release.json")!!.readText()

    // ---- versions ----
    @Test fun versionsCompareSemantically() {
        fun v(s: String) = AppVersion.parse(s)!!
        assertTrue(v("v0.5.1") > v("0.5.0"))
        assertTrue(v("0.10.0") > v("0.9.999"))
        assertTrue(v("1.0.0") > v("0.999.999"))
        assertEquals(v("v2.3.4"), v("2.3.4"))
        assertEquals("2.3.4", v("v2.3.4").toString())
        for (bad in listOf(null, "", "0.5", "0.5.1-preview", "v01.2.3", "1.2.3.4", "x1.2.3", "0.5.1 beta"))
            assertNull(bad, AppVersion.parse(bad))
    }

    // ---- release JSON ----
    @Test fun parsesTheRealReleaseFixture() {
        val release = ReleaseParser.parse(fixture())!!
        assertEquals(AppVersion(0, 5, 1), release.version)
        assertEquals("KaraokeLink-0.5.1.apk", release.apkName)
        assertEquals("https://github.com/saycodedevelop/FREEMIC/releases/download/v0.5.1/KaraokeLink-0.5.1.apk", release.apkUrl)
        assertEquals("https://github.com/saycodedevelop/FREEMIC/releases/download/v0.5.1/SHA256SUMS.txt", release.sumsUrl)
        assertEquals(24_640_622L, release.apkSize)
        val thai = ReleaseParser.notes(release.body, "th")
        assertEquals(3, thai.size)
        assertTrue(thai[0], thai[0].startsWith("เพลง/เครื่องดนตรี"))
        val english = ReleaseParser.notes(release.body, "en")
        assertTrue(english[0], english[0].startsWith("Music & instruments is now sent in stereo"))
        // Languages missing from the fixture fall back to English; markup is removed.
        assertEquals(english, ReleaseParser.notes(release.body, "vi"))
        for (locale in listOf("pt-BR", "ru", "ja", "hi", "de", "ar"))
            assertEquals(locale, english, ReleaseParser.notes(release.body, com.karaokelink.presentation.Changelog.tagFor(java.util.Locale.forLanguageTag(locale))))
        assertTrue((thai + english).none { it.contains("**") || it.contains("`") || it.contains("<") })
        assertEquals(listOf("Plain", "List"), ReleaseParser.notes("Intro\n- Plain\n- **List**", "th"))
    }

    @Test fun rejectsDraftsPrereleasesOddTagsAndMissingAssets() {
        assertNotNull(ReleaseParser.parse(releaseJson("v1.2.3")))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3", draft = true)))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3", prerelease = true)))
        assertNull(ReleaseParser.parse(releaseJson("1.2.3")))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3-preview")))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3", withApk = false)))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3", withSums = false)))
        assertNull(ReleaseParser.parse("not json"))
        assertNull(ReleaseParser.parse(releaseJson("v1.2.3").replace("https:", "http:")))
    }

    // ---- checksums ----
    @Test fun parsesSha256SumsLikeTheReleaseScript() {
        val a = "A".repeat(64); val b = "b".repeat(64)
        assertEquals(mapOf("KaraokeLink-1.0.0.apk" to "a".repeat(64), "KaraokeLink-1.0.0-windows-x64.exe" to b),
            ReleaseParser.parseSums("\uFEFF$a  KaraokeLink-1.0.0.apk\r\n$b *KaraokeLink-1.0.0-windows-x64.exe\n\n"))
        assertNull(ReleaseParser.parseSums("$a  one\n$b  one\n"))
        assertNull(ReleaseParser.parseSums("abc  file.apk\n"))
        assertNull(ReleaseParser.parseSums("$a  ../file.apk\n"))
        assertEquals(emptyMap<String, String>(), ReleaseParser.parseSums(""))
    }

    @Test fun hashesFilesWithSha256() {
        val file = File(dir, "abc").apply { writeText("abc") }
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", sha256(file))
    }

    // ---- signature and version ----
    @Test fun acceptsOnlyHigherVersionsSignedByTheInstalledCertificate() {
        val installed = ApkIdentity("com.karaokelink", 5000, setOf("aa"))
        fun candidate(code: Long = 5001, signers: Set<String> = setOf("aa"), history: Set<String> = signers, pkg: String = "com.karaokelink") =
            ApkIdentity(pkg, code, signers, history)
        assertNull(ApkChecks.check(candidate(), installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(code = 5000), installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(code = 4999), installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(signers = setOf("bb")), installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(pkg = "com.evil"), installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(null, installed))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(), null))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(signers = emptySet()), installed))
        // Key rotation: the new key proves it rotated from the installed one.
        assertNull(ApkChecks.check(candidate(signers = setOf("cc"), history = setOf("aa", "cc")), installed))
        // Multiple signers must match exactly.
        val multi = ApkIdentity("com.karaokelink", 5000, setOf("aa", "bb"))
        assertEquals(UpdateError.SIGNATURE, ApkChecks.check(candidate(signers = setOf("aa")), multi))
        assertNull(ApkChecks.check(candidate(signers = setOf("aa", "bb")), multi))
    }

    @Test fun onlyGithubHttpsUrlsAreFetched() {
        assertTrue(GitHubHttp.allowed(URL(Updater.LATEST_URL)))
        assertTrue(GitHubHttp.allowed(URL("https://github.com/saycodedevelop/FREEMIC/releases/download/v1.0.0/x.apk")))
        assertTrue(GitHubHttp.allowed(URL("https://objects.githubusercontent.com/x")))
        assertTrue(GitHubHttp.allowed(URL("https://release-assets.githubusercontent.com/x")))
        assertFalse(GitHubHttp.allowed(URL("http://github.com/x")))
        assertFalse(GitHubHttp.allowed(URL("https://github.com.evil.example/x")))
        assertFalse(GitHubHttp.allowed(URL("https://evilgithub.com/x")))
    }

    // ---- rate limit ----
    @Test fun automaticChecksRunAtMostEveryTwelveHours() {
        val hour = 3_600_000L
        assertTrue(Updater.due(now = 100 * hour, lastCheck = 0))
        assertFalse(Updater.due(now = 100 * hour, lastCheck = 89 * hour))
        assertTrue(Updater.due(now = 100 * hour, lastCheck = 88 * hour))
        assertTrue("clock moved backwards", Updater.due(now = 10 * hour, lastCheck = 88 * hour))

        var now = 1_000 * hour
        val http = FakeHttp(releaseJson("v0.5.0"))
        val store = MemoryStore()
        val updater = testUpdater(http, dir, store = store, clock = { now })
        assertTrue(updater.autoCheck())
        assertFalse(updater.autoCheck())
        now += 11 * hour
        assertFalse(updater.autoCheck())
        assertEquals(1, http.requests.size)
        now += 1 * hour
        assertTrue(updater.autoCheck())
        assertEquals(2, http.requests.size)
        assertEquals(now, store.lastCheck)
        // Up to date found silently by an automatic check: nothing to show.
        assertEquals(UpdateState.Idle, updater.state.value)
    }

    @Test fun usesEtagSoRepeatedChecksAreCheap() {
        val http = FakeHttp(releaseJson("v0.6.0")).apply { etag = "\"abc\"" }
        val store = MemoryStore()
        val updater = testUpdater(http, dir, store = store)
        updater.check()
        assertTrue(updater.state.value is UpdateState.Available)
        updater.check()
        assertEquals("\"abc\"", http.requests.last().second["If-None-Match"])
        assertEquals(AppVersion(0, 6, 0), (updater.state.value as UpdateState.Available).release.version)
        assertEquals("application/vnd.github+json", http.requests.first().second["Accept"])
    }

    // ---- state machine ----
    @Test fun checkDownloadVerifyAndReady() {
        val http = FakeHttp(releaseJson("v0.6.0", apkSize = "apk-bytes".length.toLong()))
        val verifier = FakeVerifier()
        val store = MemoryStore()
        val updater = testUpdater(http, dir, verifier, store)
        val seen = mutableListOf<UpdateState>()
        http.beforeDownload = { seen += updater.state.value }
        updater.check()
        val available = updater.state.value as UpdateState.Available
        assertEquals(AppVersion(0, 6, 0), available.release.version)
        updater.download()
        val ready = updater.state.value as UpdateState.Ready
        assertEquals(File(dir, "KaraokeLink-0.6.0.apk"), ready.file)
        assertEquals("apk-bytes", ready.file.readText())
        assertEquals(ready.file, updater.readyFile())
        assertFalse(File(dir, "KaraokeLink-0.6.0.apk.part").exists())
        assertEquals(hex("apk-bytes".toByteArray()), store.readyDigest)
        assertEquals(UpdateState.Downloading(available.release, 0), seen.single())
        assertEquals(1, verifier.inspected.size)
        // Checking again keeps the verified download.
        updater.check()
        assertSame(ready, updater.state.value)
        updater.download()
        assertSame(ready, updater.state.value)
    }

    @Test fun upToDateWhenTheLatestReleaseIsNotNewer() {
        for (tag in listOf("v0.5.0", "v0.4.9")) {
            val updater = testUpdater(FakeHttp(releaseJson(tag)), dir)
            updater.check()
            assertEquals(UpdateState.UpToDate, updater.state.value)
        }
    }

    @Test fun checksumMismatchDeletesTheDownload() {
        val http = FakeHttp(releaseJson("v0.6.0")).apply { sums = "${"0".repeat(64)}  KaraokeLink-0.6.0.apk\n" }
        val updater = testUpdater(http, dir)
        updater.check(); updater.download()
        assertEquals(UpdateError.CHECKSUM, (updater.state.value as UpdateState.Failed).error)
        assertEquals(0, dir.listFiles()!!.size)
        // The APK must be listed in SHA256SUMS.txt.
        http.sums = "${hex(http.apk)}  KaraokeLink-9.9.9.apk\n"
        updater.retry()
        assertEquals(UpdateError.CHECKSUM, (updater.state.value as UpdateState.Failed).error)
    }

    @Test fun sizeMismatchIsRejected() {
        val updater = testUpdater(FakeHttp(releaseJson("v0.6.0", apkSize = 999)), dir)
        updater.check(); updater.download()
        assertEquals(UpdateError.CHECKSUM, (updater.state.value as UpdateState.Failed).error)
    }

    @Test fun foreignSignatureOrOlderVersionCodeIsRejected() {
        val verifier = FakeVerifier()
        val updater = testUpdater(FakeHttp(releaseJson("v0.6.0")), dir, verifier)
        updater.check()
        verifier.candidate = ApkIdentity("com.karaokelink", INSTALLED_CODE + 1, setOf("other"))
        updater.download()
        val failed = updater.state.value as UpdateState.Failed
        assertEquals(UpdateError.SIGNATURE, failed.error)
        assertNotNull("a failure after finding an update keeps the release for retry", failed.release)
        assertEquals(0, dir.listFiles()!!.size)
        assertNull(updater.readyFile())
        verifier.candidate = ApkIdentity("com.karaokelink", INSTALLED_CODE, setOf(SIGNER))
        updater.retry()
        assertEquals(UpdateError.SIGNATURE, (updater.state.value as UpdateState.Failed).error)
        verifier.candidate = null
        updater.retry()
        assertEquals(UpdateError.SIGNATURE, (updater.state.value as UpdateState.Failed).error)
        verifier.candidate = ApkIdentity("com.karaokelink", INSTALLED_CODE + 1, setOf(SIGNER))
        updater.retry()
        assertTrue(updater.state.value is UpdateState.Ready)
    }

    @Test fun networkAndRateLimitErrors() {
        val http = FakeHttp(null)
        val updater = testUpdater(http, dir)
        updater.autoCheck()
        assertEquals("automatic checks fail silently", UpdateState.Idle, updater.state.value)
        updater.check()
        assertEquals(UpdateState.Failed(UpdateError.NETWORK), updater.state.value)
        http.rateLimited = true
        updater.retry()
        assertEquals(UpdateState.Failed(UpdateError.RATE_LIMITED), updater.state.value)
        http.rateLimited = false
        http.latest = releaseJson("v0.6.0")
        updater.retry()
        assertTrue(updater.state.value is UpdateState.Available)
        http.failDownload = true
        updater.download()
        assertEquals(UpdateError.NETWORK, (updater.state.value as UpdateState.Failed).error)
    }

    @Test fun cancellingADownloadReturnsToAvailable() {
        val started = CountDownLatch(1)
        val release = CountDownLatch(1)
        val http = FakeHttp(releaseJson("v0.6.0"))
        val updater = testUpdater(http, dir, io = Dispatchers.IO)
        updater.check(); runBlocking { updater.join() }
        http.beforeDownload = { started.countDown(); release.await(5, TimeUnit.SECONDS) }
        updater.download()
        assertTrue(started.await(5, TimeUnit.SECONDS))
        assertTrue(updater.state.value is UpdateState.Downloading)
        updater.cancel()
        release.countDown()
        runBlocking { updater.join() }
        assertTrue(updater.state.value.toString(), updater.state.value is UpdateState.Available)
        assertEquals(0, dir.listFiles()!!.size)
    }

    @Test fun restoresAVerifiedDownloadAfterRestartAndDropsTamperedOnes() {
        val store = MemoryStore()
        val http = FakeHttp(releaseJson("v0.6.0"))
        testUpdater(http, dir, store = store).apply { check(); download() }
        val apk = File(dir, "KaraokeLink-0.6.0.apk")
        assertTrue(apk.isFile)
        File(dir, "stale.apk.part").writeText("x")

        val again = testUpdater(http, dir, store = store).apply { restore() }
        assertEquals(apk, (again.state.value as UpdateState.Ready).file)
        assertFalse(File(dir, "stale.apk.part").exists())

        apk.writeText("tampered")
        val tampered = testUpdater(http, dir, store = store).apply { restore() }
        assertTrue(tampered.state.value is UpdateState.Available)
        assertFalse(apk.exists())

        // Once that version is installed, the cache is cleaned and nothing is shown.
        val updated = testUpdater(http, dir, store = store, current = "0.6.0").apply { restore() }
        assertEquals(UpdateState.Idle, updated.state.value)
        assertEquals(0, dir.listFiles()!!.size)
    }

    @Test fun permissionNeededOnlyMarksAReadyUpdate() {
        val updater = testUpdater(FakeHttp(releaseJson("v0.6.0")), dir)
        updater.permissionNeeded()
        assertEquals(UpdateState.Idle, updater.state.value)
        updater.check(); updater.download(); updater.permissionNeeded()
        assertTrue((updater.state.value as UpdateState.Ready).needsPermission)
    }

    @Test(expected = IOException::class) fun downloadsAreCapped() {
        copyHashing("123456".byteInputStream(), File(dir, "x"), -1, 5) { _, _ -> }
    }
}
