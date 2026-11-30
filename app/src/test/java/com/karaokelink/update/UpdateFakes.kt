package com.karaokelink.update

import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.json.JSONArray
import org.json.JSONObject

const val SIGNER = "aa11"
const val INSTALLED_CODE = 5_000L

fun hex(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

/** GitHub latest-release JSON with the APK and checksum assets. */
fun releaseJson(tag: String, body: String = "- First change\n- Second change", apkSize: Long = 0, draft: Boolean = false,
                prerelease: Boolean = false, withApk: Boolean = true, withSums: Boolean = true): String {
    val version = tag.removePrefix("v")
    val assets = JSONArray()
    if (withApk) assets.put(JSONObject().put("name", "KaraokeLink-$version.apk").put("size", apkSize)
        .put("browser_download_url", "https://github.com/saycodedevelop/FREEMIC/releases/download/$tag/KaraokeLink-$version.apk"))
    if (withSums) assets.put(JSONObject().put("name", "SHA256SUMS.txt").put("size", 100)
        .put("browser_download_url", "https://github.com/saycodedevelop/FREEMIC/releases/download/$tag/SHA256SUMS.txt"))
    return JSONObject().put("tag_name", tag).put("draft", draft).put("prerelease", prerelease)
        .put("html_url", "https://github.com/saycodedevelop/FREEMIC/releases/tag/$tag").put("body", body).put("assets", assets).toString()
}

/** Scripted GitHub: latest-release answers, checksum text and APK bytes; records requests. */
class FakeHttp(var latest: String? = null, var apk: ByteArray = "apk-bytes".toByteArray()) : UpdateHttp {
    val requests = mutableListOf<Pair<String, Map<String, String>>>()
    var latestCode = 200
    var rateLimited = false
    var etag: String? = null
    var sums: String? = null
    var failDownload = false
    /** Runs before the APK is streamed (e.g. to block until the test cancels). */
    var beforeDownload: () -> Unit = {}

    override fun get(url: String, headers: Map<String, String>): UpdateHttp.Response {
        requests += url to headers
        if (url == Updater.LATEST_URL) {
            if (rateLimited) throw HttpStatusException(403, true)
            val body = latest ?: throw IOException("offline")
            if (etag != null && headers["If-None-Match"] == etag) return UpdateHttp.Response(304, "", mapOf("etag" to etag!!))
            return UpdateHttp.Response(latestCode, body, etag?.let { mapOf("etag" to it) }.orEmpty())
        }
        if (url.endsWith("SHA256SUMS.txt")) {
            val name = url.substringAfterLast("/download/").substringBefore("/").removePrefix("v").let { "KaraokeLink-$it.apk" }
            return UpdateHttp.Response(200, sums ?: "${hex(apk)}  $name\n")
        }
        throw IOException("unexpected $url")
    }

    override fun download(url: String, target: File, maxBytes: Long, progress: (Long, Long) -> Unit): String {
        requests += url to emptyMap()
        beforeDownload()
        if (failDownload) throw IOException("connection reset")
        // Stream in small chunks so progress is reported several times.
        val chunked = object : java.io.InputStream() {
            val source = ByteArrayInputStream(apk)
            override fun read() = source.read()
            override fun read(b: ByteArray, off: Int, len: Int) = source.read(b, off, minOf(len, 3))
        }
        return copyHashing(chunked, target, apk.size.toLong(), maxBytes, progress)
    }
}

/** Identities the tests choose instead of PackageManager. */
class FakeVerifier(
    var installed: ApkIdentity? = ApkIdentity("com.karaokelink", INSTALLED_CODE, setOf(SIGNER)),
    var candidate: ApkIdentity? = ApkIdentity("com.karaokelink", INSTALLED_CODE + 1, setOf(SIGNER))
) : ApkVerifier {
    val inspected = mutableListOf<File>()
    override fun installed() = installed
    override fun inspect(apk: File): ApkIdentity? { inspected += apk; return candidate?.takeIf { apk.isFile } }
}

class MemoryStore : UpdateStore {
    override var lastCheck = 0L
    override var etag: String? = null
    override var releaseJson: String? = null
    override var readyDigest: String? = null
}

/** Updater whose work runs synchronously on the calling thread unless [io] says otherwise. */
fun testUpdater(
    http: FakeHttp, directory: File, verifier: FakeVerifier = FakeVerifier(), store: MemoryStore = MemoryStore(),
    current: String = "0.5.0", io: CoroutineDispatcher = Dispatchers.Unconfined, clock: () -> Long = { 1_000_000_000L }
) = Updater(AppVersion.parse(current), http, verifier, store, directory, CoroutineScope(Dispatchers.Unconfined), io, clock)
