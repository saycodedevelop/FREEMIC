package com.karaokelink.update

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

/** The only network the updater uses: HTTPS GETs to GitHub. Blocking; call off the main thread. */
interface UpdateHttp {
    /** [headers] keys are lowercase. */
    class Response(val code: Int, val body: String, val headers: Map<String, String> = emptyMap())

    /** Small text response (release JSON, checksum list). */
    fun get(url: String, headers: Map<String, String> = emptyMap()): Response

    /**
     * Streams [url] into [target] and returns the SHA-256 (lowercase hex) of the bytes written.
     * [progress] receives (bytes so far, total or -1) after each chunk and may throw to cancel.
     */
    fun download(url: String, target: File, maxBytes: Long, progress: (Long, Long) -> Unit): String
}

/** HTTP status that is not a success; [rateLimited] marks GitHub's unauthenticated limit. */
class HttpStatusException(val code: Int, val rateLimited: Boolean) : IOException("HTTP $code")

/** [HttpURLConnection] client: HTTPS only (every redirect hop too), GitHub hosts only, timeouts and size caps. */
class GitHubHttp(private val userAgent: String) : UpdateHttp {
    companion object {
        private const val MAX_TEXT = 1L shl 20
        private const val MAX_REDIRECTS = 5

        /** api.github.com, github.com and the release CDN hosts (objects./release-assets.githubusercontent.com). */
        fun allowed(url: URL) = url.protocol == "https" && url.host.lowercase().let {
            it == "github.com" || it.endsWith(".github.com") || it.endsWith(".githubusercontent.com")
        }
    }

    private fun open(start: String, headers: Map<String, String>): HttpURLConnection {
        var url = URL(start)
        repeat(MAX_REDIRECTS + 1) {
            if (!allowed(url)) throw IOException("Refusing non-GitHub or non-HTTPS URL")
            val connection = url.openConnection() as HttpsURLConnection
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.setRequestProperty("User-Agent", userAgent)
            headers.forEach { (k, v) -> connection.setRequestProperty(k, v) }
            val code = connection.responseCode
            if (code in 300..399 && code != 304) {
                val location = connection.getHeaderField("Location") ?: throw IOException("Redirect without location")
                connection.disconnect()
                url = URL(url, location)
                return@repeat
            }
            return connection
        }
        throw IOException("Too many redirects")
    }

    private fun HttpURLConnection.failure(): HttpStatusException {
        val limited = (responseCode == 403 || responseCode == 429) &&
            (getHeaderField("X-RateLimit-Remaining") == "0" || getHeaderField("Retry-After") != null)
        disconnect()
        return HttpStatusException(responseCode, limited)
    }

    override fun get(url: String, headers: Map<String, String>): UpdateHttp.Response {
        val connection = open(url, headers)
        try {
            val code = connection.responseCode
            val wanted = mapOf("etag" to connection.getHeaderField("ETag")).filterValues { it != null }.mapValues { it.value!! }
            if (code == 304) return UpdateHttp.Response(code, "", wanted)
            if (code != 200) throw connection.failure()
            val bytes = connection.inputStream.use { it.readCapped(MAX_TEXT) }
            return UpdateHttp.Response(code, bytes.toString(Charsets.UTF_8), wanted)
        } finally {
            connection.disconnect()
        }
    }

    override fun download(url: String, target: File, maxBytes: Long, progress: (Long, Long) -> Unit): String {
        val connection = open(url, mapOf("Accept" to "application/octet-stream"))
        try {
            if (connection.responseCode != 200) throw connection.failure()
            val total = connection.contentLengthLong
            if (total > maxBytes) throw IOException("Download too large")
            return connection.inputStream.use { input -> copyHashing(input, target, total, maxBytes, progress) }
        } finally {
            connection.disconnect()
        }
    }
}

private fun InputStream.readCapped(max: Long): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(8192)
    while (true) {
        val n = read(buffer)
        if (n < 0) break
        out.write(buffer, 0, n)
        if (out.size() > max) throw IOException("Response too large")
    }
    return out.toByteArray()
}

/** Copies [input] to [target] while hashing; shared by the real client and test fakes. */
internal fun copyHashing(input: InputStream, target: File, total: Long, maxBytes: Long, progress: (Long, Long) -> Unit): String {
    val digest = MessageDigest.getInstance("SHA-256")
    var written = 0L
    FileOutputStream(target).use { out ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            written += n
            if (written > maxBytes) throw IOException("Download too large")
            digest.update(buffer, 0, n)
            out.write(buffer, 0, n)
            progress(written, total)
        }
        out.fd.sync()
    }
    return digest.digest().toHex()
}

internal fun ByteArray.toHex() = joinToString("") { "%02x".format(it) }

internal fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) }
    }
    return digest.digest().toHex()
}
