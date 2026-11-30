package com.karaokelink.update

import android.content.Context
import android.content.SharedPreferences
import java.io.File
import java.io.IOException
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** What the About section and the start-screen banner show. */
sealed interface UpdateState {
    data object Idle : UpdateState
    data object Checking : UpdateState
    data object UpToDate : UpdateState
    data class Available(val release: Release) : UpdateState
    /** [percent] is -1 while the size is unknown. */
    data class Downloading(val release: Release, val percent: Int) : UpdateState
    data class Verifying(val release: Release) : UpdateState
    /** Verified APK in app cache; [needsPermission] after the user was sent to "Install unknown apps". */
    data class Ready(val release: Release, val file: File, val needsPermission: Boolean = false) : UpdateState
    /** [release] is set when the failure happened after an update was found (retry downloads again). */
    data class Failed(val error: UpdateError, val release: Release? = null) : UpdateState
}

/** The release an update state is about, for the banner. */
val UpdateState.release: Release? get() = when (this) {
    is UpdateState.Available -> release
    is UpdateState.Downloading -> release
    is UpdateState.Verifying -> release
    is UpdateState.Ready -> release
    is UpdateState.Failed -> release
    else -> null
}

/** Small persisted state: when GitHub was last asked, its ETag and answer, and the verified APK's digest. */
interface UpdateStore {
    var lastCheck: Long
    var etag: String?
    var releaseJson: String?
    var readyDigest: String?
}

class PrefsUpdateStore(private val prefs: SharedPreferences) : UpdateStore {
    override var lastCheck: Long
        get() = prefs.getLong("lastCheck", 0)
        set(value) = prefs.edit().putLong("lastCheck", value).apply()
    override var etag: String?
        get() = prefs.getString("etag", null)
        set(value) = prefs.edit().putString("etag", value).apply()
    override var releaseJson: String?
        get() = prefs.getString("release", null)
        set(value) = prefs.edit().putString("release", value).apply()
    override var readyDigest: String?
        get() = prefs.getString("readyDigest", null)
        set(value) = prefs.edit().putString("readyDigest", value).apply()
}

/**
 * Checks GitHub for a newer release, downloads its APK into [directory] and accepts it only
 * when the SHA-256 matches the release's SHA256SUMS.txt and [ApkChecks] passes (same package,
 * same signing certificate, higher versionCode). Installation itself is started by the Activity.
 */
class Updater(
    private val current: AppVersion?,
    private val http: UpdateHttp,
    private val verifier: ApkVerifier,
    private val store: UpdateStore,
    private val directory: File,
    private val scope: CoroutineScope,
    private val io: CoroutineDispatcher = Dispatchers.IO,
    private val clock: () -> Long = System::currentTimeMillis
) {
    companion object {
        const val LATEST_URL = "https://api.github.com/repos/saycodedevelop/FREEMIC/releases/latest"
        const val CHECK_INTERVAL_MS = 12L * 60 * 60 * 1000
        const val MAX_APK_BYTES = 200L shl 20

        /** Automatic checks run at most every [CHECK_INTERVAL_MS]; a clock set backwards also allows one. */
        fun due(now: Long, lastCheck: Long, interval: Long = CHECK_INTERVAL_MS) =
            lastCheck <= 0 || now - lastCheck >= interval || now < lastCheck
    }

    private class Unsafe(val error: UpdateError) : Exception()

    private val mutable = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state: StateFlow<UpdateState> = mutable
    private var job: Job? = null
    val busy: Boolean get() = job?.isActive == true

    private fun newer(release: Release?) = release != null && current != null && release.version > current

    /** Restores an update found earlier (and a verified download) so the banner survives restarts. */
    fun restore() {
        scope.launch {
            val restored = withContext(io) {
                val release = store.releaseJson?.let(ReleaseParser::parse)?.takeIf(::newer)
                directory.listFiles()?.filter { release == null || it.name != release.apkName }?.forEach { it.delete() }
                if (release == null) { store.readyDigest = null; return@withContext null }
                val apk = File(directory, release.apkName)
                val digest = store.readyDigest
                if (apk.isFile && digest != null && sha256(apk) == digest && ApkChecks.check(verifier.inspect(apk), verifier.installed()) == null)
                    UpdateState.Ready(release, apk)
                else { apk.delete(); UpdateState.Available(release) }
            }
            if (restored != null && mutable.value == UpdateState.Idle) mutable.value = restored
        }
    }

    /** Checks if the last check is old enough and nothing else is running; returns whether it started. */
    fun autoCheck(): Boolean {
        if (busy || !due(clock(), store.lastCheck)) return false
        if (mutable.value.let { it is UpdateState.Ready || it is UpdateState.Downloading || it is UpdateState.Verifying }) return false
        check(manual = false)
        return true
    }

    /** Asks GitHub for the latest release. Automatic checks fail silently. */
    fun check(manual: Boolean = true) {
        if (busy) return
        val before = mutable.value
        if (manual) mutable.value = UpdateState.Checking
        job = scope.launch {
            try {
                val release = withContext(io) { fetchLatest() }
                mutable.value = when {
                    !newer(release) -> if (manual || before is UpdateState.Available) UpdateState.UpToDate else before
                    before is UpdateState.Ready && before.release == release -> before
                    else -> UpdateState.Available(release!!)
                }
            } catch (cancelled: CancellationException) {
                mutable.value = before; throw cancelled
            } catch (e: Exception) {
                mutable.value = if (manual) UpdateState.Failed(errorOf(e)) else before
            }
        }
    }

    private fun fetchLatest(): Release? {
        val headers = mutableMapOf("Accept" to "application/vnd.github+json", "X-GitHub-Api-Version" to "2022-11-28")
        val cached = store.releaseJson
        val etag = store.etag
        if (cached != null && etag != null) headers["If-None-Match"] = etag
        // Counted before the request so an offline phone does not retry on every start.
        store.lastCheck = clock()
        val response = http.get(LATEST_URL, headers)
        val json = if (response.code == 304 && cached != null) cached else response.body
        if (response.code != 304) {
            store.releaseJson = json
            store.etag = response.headers["etag"]
        }
        return ReleaseParser.parse(json)
    }

    /** Downloads and verifies the APK of the available (or failed) release. */
    fun download() {
        val release = mutable.value.release ?: return
        if (busy || mutable.value is UpdateState.Ready) return
        mutable.value = UpdateState.Downloading(release, 0)
        job = scope.launch {
            val part = File(directory, release.apkName + ".part")
            try {
                mutable.value = withContext(io) {
                    val running = coroutineContext[Job]!!
                    directory.mkdirs()
                    directory.listFiles()?.forEach { it.delete() }
                    store.readyDigest = null
                    if (release.apkSize > 0 && directory.usableSpace in 0 until release.apkSize * 2) throw Unsafe(UpdateError.STORAGE)
                    val sums = ReleaseParser.parseSums(http.get(release.sumsUrl).also {
                        if (it.code != 200) throw HttpStatusException(it.code, false)
                    }.body) ?: throw Unsafe(UpdateError.CHECKSUM)
                    val expected = sums[release.apkName] ?: throw Unsafe(UpdateError.CHECKSUM)
                    var shown = 0
                    val digest = http.download(release.apkUrl, part, MAX_APK_BYTES) { done, total ->
                        running.ensureActive()
                        val size = if (total > 0) total else release.apkSize
                        val percent = if (size > 0) (done * 100 / size).toInt().coerceIn(0, 100) else -1
                        if (percent != shown) { shown = percent; mutable.value = UpdateState.Downloading(release, percent) }
                    }
                    running.ensureActive()
                    mutable.value = UpdateState.Verifying(release)
                    if (release.apkSize > 0 && part.length() != release.apkSize) throw Unsafe(UpdateError.CHECKSUM)
                    if (!digest.equals(expected, ignoreCase = true)) throw Unsafe(UpdateError.CHECKSUM)
                    ApkChecks.check(verifier.inspect(part), verifier.installed())?.let { throw Unsafe(it) }
                    val apk = File(directory, release.apkName)
                    apk.delete()
                    if (!part.renameTo(apk)) throw IOException("rename failed")
                    store.readyDigest = digest
                    UpdateState.Ready(release, apk)
                }
            } catch (cancelled: CancellationException) {
                part.delete(); mutable.value = UpdateState.Available(release); throw cancelled
            } catch (e: Exception) {
                part.delete(); mutable.value = UpdateState.Failed(errorOf(e), release)
            }
        }
    }

    /** Waits for the running check or download (tests). */
    suspend fun join() { job?.join() }

    /** Stops a check or download; a cancelled download goes back to "available". */
    fun cancel() { job?.cancel() }

    /** Retry from a failure: download again when an update was found, otherwise check again. */
    fun retry() { if (mutable.value.release != null) download() else check() }

    fun readyFile(): File? = (mutable.value as? UpdateState.Ready)?.file?.takeIf { it.isFile }

    /** The Activity sent the user to allow installs from this app. */
    fun permissionNeeded() {
        (mutable.value as? UpdateState.Ready)?.let { mutable.value = it.copy(needsPermission = true) }
    }

    private fun errorOf(e: Exception) = when (e) {
        is Unsafe -> e.error
        is HttpStatusException -> if (e.rateLimited) UpdateError.RATE_LIMITED else UpdateError.NETWORK
        else -> UpdateError.NETWORK
    }
}

/** Process-wide updater so a download keeps going across rotation and Activity recreation. */
object UpdateRuntime {
    @Volatile private var instance: Updater? = null

    fun get(context: Context): Updater = instance ?: synchronized(this) {
        instance ?: create(context.applicationContext).also { instance = it; it.restore() }
    }

    private fun create(context: Context): Updater {
        val name = runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull()
        return Updater(
            current = AppVersion.parse(name),
            http = GitHubHttp("KaraokeLink-Android"),
            verifier = AndroidApkVerifier(context),
            store = PrefsUpdateStore(context.getSharedPreferences("karaokelink-update", Context.MODE_PRIVATE)),
            directory = File(context.cacheDir, "updates"),
            scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        )
    }
}
