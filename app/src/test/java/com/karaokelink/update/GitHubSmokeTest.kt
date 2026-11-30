package com.karaokelink.update

import java.io.File
import java.nio.file.Files
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Real GitHub request, skipped by default (CI and offline builds stay hermetic). Run with
 * `KARAOKELINK_NETWORK_TESTS=1 ./gradlew :app:testDebugUnitTest --tests "*GitHubSmokeTest"`.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class GitHubSmokeTest {
    @Test fun latestReleaseHasAVerifiableApk() {
        assumeTrue("set KARAOKELINK_NETWORK_TESTS=1", System.getenv("KARAOKELINK_NETWORK_TESTS") == "1")
        val http = GitHubHttp("KaraokeLink-Android")
        val response = http.get(Updater.LATEST_URL, mapOf("Accept" to "application/vnd.github+json"))
        assertEquals(200, response.code)
        val release = ReleaseParser.parse(response.body)
        assertNotNull("latest release must have KaraokeLink-<version>.apk and SHA256SUMS.txt", release)
        val sums = ReleaseParser.parseSums(http.get(release!!.sumsUrl).body)
        assertNotNull(sums)
        assertTrue(sums!!.containsKey(release.apkName))
        // Follow the redirect to the release CDN and check the first bytes hash the same way the updater does.
        if (System.getenv("KARAOKELINK_NETWORK_DOWNLOAD") == "1") {
            val file = File(Files.createTempDirectory("apk").toFile(), release.apkName)
            val digest = http.download(release.apkUrl, file, Updater.MAX_APK_BYTES) { _, _ -> }
            assertEquals(sums[release.apkName], digest)
            assertEquals(release.apkSize, file.length())
        }
    }
}
