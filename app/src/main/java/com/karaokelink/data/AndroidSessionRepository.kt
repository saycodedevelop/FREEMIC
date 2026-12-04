package com.karaokelink.data

import android.content.Context
import com.karaokelink.service.MicrophoneService
import com.karaokelink.service.MusicCaptureService
import com.karaokelink.service.PlayerService
import android.net.wifi.WifiManager
import android.os.SystemClock
import com.karaokelink.core.audio.NativeAudio
import com.karaokelink.core.network.LanTransport
import com.karaokelink.core.network.HostSessions
import com.karaokelink.core.network.MeasureMessage
import com.karaokelink.core.network.MeasureSignal
import com.karaokelink.core.network.SenderMeasure
import com.karaokelink.core.network.ChannelSync
import com.karaokelink.core.network.SenderSync
import com.karaokelink.core.network.SenderCodec
import com.karaokelink.core.network.HostCodec
import com.karaokelink.core.network.TransportMode
import com.karaokelink.core.network.MusicQuality
import com.karaokelink.core.network.SharedChanges
import com.karaokelink.core.network.SharedState
import com.karaokelink.core.network.SyncMessage
import com.karaokelink.core.network.SenderHandshake
import com.karaokelink.core.network.Cooldowns
import com.karaokelink.core.network.SenderRejoin
import com.karaokelink.core.network.SenderReconnect
import com.karaokelink.core.network.WifiSignal
import com.karaokelink.core.network.HealthMessage
import com.karaokelink.core.network.SenderHello
import com.karaokelink.core.network.SenderIdentity
import com.karaokelink.core.network.SenderKey
import com.karaokelink.data.recording.AndroidRecordingTarget
import com.karaokelink.data.recording.MixRecorder
import com.karaokelink.data.recording.MixSource
import com.karaokelink.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import java.net.Inet4Address
import java.net.InetAddress
import java.security.SecureRandom

/** Session transitions, transport events and JNI lifecycle all run on Main. */
class AndroidSessionRepository(context: Context) : SessionRepository {
    private val appContext = context.applicationContext
    private var backgroundRequested = false
    private var playerBackgroundRequested = false
    override val continuesInBackground: Boolean get() = backgroundRequested || playerBackgroundRequested
    private fun stopBackgroundMicrophone() {
        if (backgroundRequested) {
            backgroundRequested = false
            MicrophoneService.stop(appContext); MusicCaptureService.stop(appContext)
        }
    }
    /** The foreground service that owns this sender's audio source (mic or playback capture). */
    private fun senderServiceRunning(kind: ChannelKind) =
        if (kind == ChannelKind.MUSIC) MusicCaptureService.running else MicrophoneService.running
    private fun startSenderService(ip: String, kind: ChannelKind) =
        if (kind == ChannelKind.MUSIC) MusicCaptureService.start(appContext, ip) else MicrophoneService.start(appContext, ip, kind)
    private val mutable = MutableStateFlow(SessionState())
    override val state = mutable.asStateFlow()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val native = NativeAudio()
    private val lan = LanTransport(appContext)
    private val wifi = context.applicationContext.getSystemService(WifiManager::class.java)
    private var lock: WifiManager.MulticastLock? = null
    private var timer: Job? = null
    @Volatile private var generation = 0
    private var input = 0
    private var output = 0
    private var target: InetAddress? = null
    private var session = 0
    /** Sender role: CONNECT/ACCEPT state of the current connection (stereo negotiation). */
    private var handshake: SenderHandshake? = null
    /** Sender role: what this phone sends; chosen by [connect]. */
    private var kind = ChannelKind.MIC
    private var lastReply = 0L
    private var lastConnect = 0L
    private var pendingPing = ""
    /** Sender (0.8.5): when the last `KL1 HEALTH` went out. */
    private var lastHealth = 0L
    /** Main device: devices refused for a while after "Disconnect ▸ Block" (in memory only; kept
     *  across host restarts such as an output change, cleared when the app process ends). */
    private val cooldowns = Cooldowns(::now)
    private val random = SecureRandom()
    private val peers = HostSessions(::now, native::allowPeer, native::removePeer, cooldowns, agree = ::agreeKey) { message, ip, port -> lan.command(message, ip, port) }
    /** Sender (0.9.1): this session's key pair and its `KL1 KEY` offer (encrypted audio). */
    private val senderKey = SenderKey(random::nextBytes)
    /** Sender: the main device disconnected this phone (KL1 KICK / FULL … BLOCKED): count down, then rejoin. */
    private val rejoin = SenderRejoin()
    /** Sender (0.8.4): the live session stopped answering; asking the same main device again. */
    private val reconnect = SenderReconnect()
    /** Sender (0.8.4): this phone's Wi-Fi signal, for the "weak Wi-Fi" warning. */
    private val wifiSignal = WifiSignal()
    /** Main device: KL1 MEASURE ON/OFF to the sender of the channel being measured. */
    private val measureSignal = MeasureSignal { id, on -> peers.sendTo(id, MeasureMessage.of(id, on)) }
    /** Sender: the main device asked for the raw microphone (KL1 MEASURE). */
    private val senderMeasure = SenderMeasure { on ->
        native.setMicMeasure(on)
        if (state.value.measuring != on) mutable.update { it.copy(measuring = on) }
    }
    /** Sender: the shared mute (KL1 MUTE from the main device, KL1 MUTED reports). */
    private val senderSync = SenderSync()
    /** Sender (0.8.3): announces Opus until the main device answers. */
    private val senderCodec = SenderCodec()
    /** Main device (0.8.3): the transport of each live session that announced Opus. */
    private val hostCodecs = mutableMapOf<Int, HostCodec>()
    @Volatile private var transportMode = TransportMode.AUTO
    @Volatile private var musicQuality = MusicQuality.STANDARD
    /** A held-back STATE (host) or SET (sender) goes out when the 100 ms limit has passed. */
    private var syncLater: Job? = null
    /** Main device: settings remembered per sender device (SharedPreferences, debounced). */
    private val devicePreferences = appContext.getSharedPreferences("karaokelink.devices", Context.MODE_PRIVATE)
    private val channels = HostChannels(object : ChannelMixer {
        override fun gain(id: Int, gain: Float) = native.setPeerGain(id, gain)
        override fun muted(id: Int, muted: Boolean) = native.setPeerMuted(id, muted)
        override fun eq(id: Int, bass: Float, treble: Float) = native.setPeerEq(id, bass, treble)
        override fun reverb(id: Int, send: Float) = native.setPeerReverb(id, send)
        override fun echo(id: Int, send: Float) = native.setPeerEcho(id, send)
        override fun duck(id: Int, role: Int) = native.setPeerDuck(id, role)
        override fun vocalRemoval(id: Int, enabled: Boolean) = native.setPeerVocalRemoval(id, enabled)
        override fun pitch(id: Int, semitones: Int) = native.setPeerPitch(id, semitones)
        override fun bufferMode(id: Int, request: Int) = native.setPeerBufferMode(id, request)
        override fun popFilter(id: Int, enabled: Boolean) = native.setPeerPopFilter(id, enabled)
        override fun feedback(id: Int, enabled: Boolean) = native.setPeerFeedback(id, enabled)
        override fun autoLevel(id: Int, mode: Int) = native.setPeerAutoLevel(id, mode)
    }, DeviceMemory({ devicePreferences.getString("devices", null) },
        { devicePreferences.edit().putString("devices", it).apply() }))
    /** Main device: recording of the final mix (encoder thread per take, see MixRecorder). */
    private val recorder = MixRecorder(object : MixSource {
        override fun start() = native.recordStart()
        override fun read(token: Int, pcm: java.nio.ByteBuffer, maxFrames: Int) = native.recordRead(token, pcm, maxFrames)
        override fun stop(token: Int) = native.recordStop(token)
    }, AndroidRecordingTarget(appContext))
    /** Sender: stable random device id + display name announced with HELLO after ACCEPT. */
    private val identity = SenderIdentity.create(appContext)
    private val hello by lazy { SenderHello(identity.deviceId) { senderName } }
    private var senderName = ""
        get() { if (field.isEmpty()) field = identity.name; return field }

    init {
        lan.onHost = { ip, name ->
            val epoch = generation
            scope.launch {
                if (epoch == generation && state.value.mode != Mode.HOST) mutable.update { old ->
                    old.copy(hosts = (old.hosts.filterNot { it.ip == ip } + Host(ip, name, now())).sortedBy { it.name })
                }
            }
        }
        lan.onControl = { message, ip, port ->
            val epoch = generation
            scope.launch { if (epoch == generation) control(message, ip, port) }
        }
        lan.onError = { error -> scope.launch { mutable.update { it.copy(status = "เครือข่าย: $error") } } }
    }
    private fun now() = SystemClock.elapsedRealtime()
    override suspend fun select(mode: Mode) {
        reset(keepPlayer = mode == Mode.HOST)
        mutable.value = SessionState(mode = mode, status = if (mode == Mode.HOST) "กำลังเปิด Host" else "กำลังค้นหา Host ใน Wi-Fi")
        if (mode == Mode.HOME) { mutable.value = SessionState(); return }
        if (mode == Mode.MIC) mutable.update { it.copy(senderName = senderName) }
        try {
            lock = wifi.createMulticastLock("KaraokeLink.discovery").apply { setReferenceCounted(false); acquire() }
            if (mode == Mode.HOST) check(native.startHost(output)) { "เปิด audio output ไม่สำเร็จ" }
            lan.start(mode == Mode.HOST)
            mutable.update { it.copy(status = if (mode == Mode.HOST) "Host พร้อมรับไมค์ ${HostSessions.MAX_MICROPHONES} เครื่อง • UDP 40102" else "เลือก Host หรือกรอก IPv4") }
            timer = scope.launch {
                while (isActive) { tick(); delay(500) }
            }
            if (mode == Mode.HOST) {
                playerBackgroundRequested = true
                PlayerService.start(appContext)
            }
        } catch (e: Exception) {
            reset()
            mutable.value = SessionState(mode = mode, status = e.message ?: "เริ่มโหมดไม่สำเร็จ")
        }
    }
    override suspend fun connect(ip: String) = connect(ip, ChannelKind.MIC)
    override suspend fun connect(ip: String, kind: ChannelKind) {
        if (state.value.mode != Mode.MIC) return
        // Numeric IPv4 only: no blocking DNS lookup on the UI thread.
        val parts = ip.trim().split('.')
        if (parts.size != 4 || parts.any { part -> part.isEmpty() || part.any { !it.isDigit() } || part.toIntOrNull() !in 0..255 }) {
            mutable.update { it.copy(status = "กรุณากรอก IPv4 เช่น 192.168.1.10") }; return
        }
        // A failed/ended microphone session closes transport. Reopen it before retrying.
        if (timer == null) select(Mode.MIC)
        if (timer == null) return
        mutable.update { it.copy(kind = kind, captureIssue = null) }
        if (!backgroundRequested || !senderServiceRunning(kind)) {
            // Switching source (mic <-> music) hands over to the other service.
            if (backgroundRequested) stopBackgroundMicrophone()
            backgroundRequested = true
            try { startSenderService(ip.trim(), kind) }
            catch (_: RuntimeException) {
                backgroundRequested = false
                mutable.update { it.copy(status = "เปิดไมค์ปิดจอไม่ได้ กรุณาเปิดแอปและอนุญาตไมโครโฟนแล้วลองใหม่") }
            }
            return
        }
        disconnectMic(false)
        this.kind = kind
        target = InetAddress.getByAddress(parts.map { it.toInt().toByte() }.toByteArray()) as Inet4Address
        newHandshake(now())
        lastConnect = now(); lastReply = now()
        mutable.update { it.copy(status = "กำลังเชื่อมต่อ ${target!!.hostAddress}", rttMs = null, stereo = false) }
        sendConnect(now())
    }
    override suspend fun probeHosts(ips: List<String>) {
        if (state.value.mode != Mode.MIC) return
        // A failed/ended session closed the transport; reopen it like connect() does.
        if (timer == null) select(Mode.MIC)
        lan.probe(ips.mapNotNull { ip ->
            val parts = ip.split('.').mapNotNull { it.toIntOrNull()?.takeIf { value -> value in 0..255 } }
            if (parts.size == 4) InetAddress.getByAddress(parts.map { it.toByte() }.toByteArray()) else null
        })
    }
    private fun sendConnect(time: Long) {
        val current = handshake ?: return
        val target = target ?: return
        val stereoPhase = !current.fellBack
        lan.command(current.message(time), target)
        // A 0.5.0 host ignored the stereo request: the mono fallback gets the full reply timeout.
        if (stereoPhase && current.fellBack) lastReply = time
    }
    private fun control(message: String, ip: InetAddress, port: Int) {
        val p = message.split(' ')
        if (p.size < 3 || p[0] != "KL1") return
        if (state.value.mode == Mode.HOST) {
            peers.receive(p, ip, port)
            channels.update(peers.sessions, null)
            for (set in peers.takeSetRequests()) channels.request(set)
            mutable.update { it.copy(peers = peers.size, channels = channels.channels) }
            pushSync()
        } else if (state.value.mode == Mode.MIC && ip == target && port == LanTransport.CONTROL) {
            when (p[1]) {
                "ACCEPT" -> {
                    val accepted = handshake?.accept(p) ?: return
                    if (session != 0) {
                        // A late answer to the other request (stereo vs mono fallback): free that slot.
                        if (accepted.id != session) lan.command("KL1 BYE ${accepted.id}", ip)
                        return
                    }
                    val id = accepted.id
                    native.setMicNetwork(lan.networkHandle)
                    val started = if (kind == ChannelKind.MUSIC) native.startSender(ip.hostAddress!!, id, accepted.stereo)
                        else native.startMic(ip.hostAddress!!, id, input)
                    if (started) {
                        session = id; lastReply = now()
                        // Back after a dropped session (0.8.4): free the old one if the main device still holds it.
                        if (reconnect.active) reconnect.accepted(id).takeIf { it != 0 }?.let { lan.command("KL1 BYE $it", ip) }
                        if (rejoin.waiting || state.value.rejoinIn != null) { rejoin.reset(); mutable.update { it.copy(rejoinIn = null) } }
                        // Who this sender is (0.6+ main devices name the channel and restore its
                        // settings; older ones ignore it). Repeated on the next ticks.
                        lan.command(hello.accepted(id), ip)
                        // Encrypted audio (0.9.1): offer this session's public key; the native sender
                        // holds its audio back for a moment, then encrypts once the main device answers.
                        senderKey.start(id, native::securePublicKey)?.let { lan.command(it, ip) }
                        mutable.update { it.copy(encrypted = senderKey.encrypted) }
                        // Opus (0.8.3): this phone can send it; the main device decides (KL1 CODEC).
                        senderCodec.reset()
                        native.setSenderCodec(0, 5, false)
                        senderCodec.tick(id, now())?.let { lan.command(it, ip) }
                        // Shared mute: the main device shows this phone's mute (and can change it).
                        // Shared channel settings: announce (KL1 SET), with this phone's mute.
                        senderSync.reset()
                        if (kind == ChannelKind.MIC) {
                            if (state.value.micMuted) senderSync.request(SharedChanges(muted = true))
                            sendSync()
                        }
                        // A player change keeps the current mute choice (native restores it on start).
                        mutable.update { it.copy(status = "ส่งเสียงไปยัง ${ip.hostAddress}", peers = 1, stereo = accepted.stereo, reconnecting = false) }
                    } else {
                        lan.command("KL1 BYE $id", ip)
                        target = null; reconnect.reset(); stopBackgroundMicrophone()
                        mutable.update { it.copy(status = "เปิดไมค์ไม่ได้ ตรวจสิทธิ์หรืออุปกรณ์เสียง", reconnecting = false) }
                    }
                }
                "FULL" -> if (session == 0 && handshake?.owns(p[2]) == true) {
                    // 0.8: refused during a cooldown (5 parts); a plain FULL: all slots are taken.
                    val blocked = SenderRejoin.parseBlocked(p) { handshake?.owns(it) == true }
                    if (blocked != null) waitToRejoin(blocked)
                    // Reconnecting: another phone may hold the slot for now; keep asking.
                    else if (!reconnect.active) { disconnectMic(); mutable.update { it.copy(peers = 0, rttMs = null, status = "Host มีไมค์ครบ ${HostSessions.MAX_MICROPHONES} เครื่องแล้ว") } }
                }
                "KICK" -> SenderRejoin.parseKick(p, session)?.let(::waitToRejoin)
                "MEASURE" -> if (kind == ChannelKind.MIC) senderMeasure.receive(p, session, now())
                "STATE" -> if (kind == ChannelKind.MIC) SyncMessage.parseState(p, session)?.let(::applyHostState)
                "CODEC" -> senderCodec.receive(p, session)?.let { native.setSenderCodec(it.kbps, it.ms, it.red) }
                "KEY" -> if (senderKey.receive(p, native::setSenderKey)) mutable.update { it.copy(encrypted = senderKey.encrypted) }
                "PONG" -> if (p.size == 4 && p[2].toIntOrNull() == session && p[3] == pendingPing) {
                    lastReply = now()
                    mutable.update { it.copy(rttMs = now() - (p[3].toLongOrNull() ?: now())) }
                }
            }
        }
    }
    private fun tick() {
        val time = now()
        peers.expire()
        if (target != null && rejoin.waiting) {
            when (rejoin.tick(time)) {
                // "Allow back now" on the main device: a probe's ACCEPT connects at once.
                SenderRejoin.Step.PROBE -> { newHandshake(time); sendConnect(time) }
                SenderRejoin.Step.REJOIN -> rejoinNow(time)
                SenderRejoin.Step.WAIT -> {}
            }
            if (rejoin.waiting && state.value.rejoinIn != rejoin.secondsLeft(time)) mutable.update { it.copy(rejoinIn = rejoin.secondsLeft(time)) }
        } else if (target != null) {
            if (reconnect.active) {
                if (reconnect.expired(time)) {
                    disconnectMic(); mutable.update { it.copy(status = "Host ไม่ตอบกลับ กรุณาเชื่อมต่อใหม่", peers = 0, rttMs = null) }
                } else {
                    // Keeps asking until the limit (the 4 s answer timeout does not apply).
                    lastReply = time
                    if (time - lastConnect > 500) { lastConnect = time; sendConnect(time) }
                }
            } else if (time - lastReply > 4000) {
                // A live session that stops answering is asked again (0.8.4); a first connect gives up.
                if (session != 0 && backgroundRequested) startReconnect(time)
                else { disconnectMic(); mutable.update { it.copy(status = "Host ไม่ตอบกลับ กรุณาเชื่อมต่อใหม่", peers = 0, rttMs = null) } }
            } else if (session != 0) {
                senderMeasure.tick(time)
                pendingPing = time.toString(); lan.command("KL1 PING $session $pendingPing", target!!)
                // Unconfirmed requests (or the announcement) again; nothing once confirmed.
                if (kind == ChannelKind.MIC) senderSync.outgoing(session, time, repeat = true)?.let { lan.command(it, target!!) }
                hello.tick()?.let { lan.command(it, target!!) }
                senderCodec.tick(session, time)?.let { lan.command(it, target!!) }
                senderKey.tick()?.let { lan.command(it, target!!) }
                if (state.value.encrypted != senderKey.encrypted) mutable.update { it.copy(encrypted = senderKey.encrypted) }
                // 0.8.5: pauses in what this phone sent and its Wi-Fi signal, for the main device's signal light.
                if (time - lastHealth >= HealthMessage.EVERY_MS) {
                    lastHealth = time
                    lan.command(HealthMessage.of(session, native.senderPaused(), lan.wifiRssi()), target!!)
                }
            } else if (time - lastConnect > 500) { lastConnect = time; sendConnect(time) }
        }
        val m = native.metrics()
        val host = state.value.mode == Mode.HOST
        val stats = if (host) native.peers() else emptyList()
        val hostChannels = if (host) channels.update(peers.sessions, stats) else emptyList()
        if (host) chooseCodecs(stats, time)
        if (host) { pushSync(); channels.flush() }
        val latency = if (host) native.latency() ?: state.value.latency?.takeIf { it.state == LatencyState.DONE || it.state == LatencyState.FAILED } else null
        if (host) measureSignal.tick(latency != null && latency.state != LatencyState.DONE && latency.state != LatencyState.FAILED)
        val recording = if (host) recorder.snapshot else state.value.recording
        if (backgroundRequested && m[3] != 0f) {
            disconnectMic()
            mutable.update { it.copy(peers = 0, engineError = true, status = "อุปกรณ์ไมค์หยุดทำงาน กรุณาเปิดแอปแล้วเชื่อมต่อใหม่") }
            return
        }
        val blocked = if (host) cooldowns.list() else emptyList()
        val ducking = host && native.ducking()
        val talkingOver = host && native.talkingOver()
        // Sender (0.8.4): warn while this phone's own Wi-Fi signal is weak (connected or reconnecting).
        val weakWifi = if (!host && target != null) lan.wifiRssi()?.let(wifiSignal::update) ?: wifiSignal.weak
            else { wifiSignal.reset(); false }
        mutable.update { it.copy(hosts = it.hosts.filter { h -> time - h.seenAt < 5000 }, cooldowns = blocked, ducking = ducking, talkingOver = talkingOver, weakWifi = weakWifi,
            vu = m[0], underruns = m[1].toInt(), queuedMs = m[2].toInt(),
            peers = if (it.mode == Mode.HOST) peers.size else if (session != 0) 1 else 0,
            engineError = m[3] != 0f, channels = hostChannels, latency = latency, recording = recording) }
    }
    /** Sender: a fresh CONNECT/ACCEPT state (new nonce) for the same main device. */
    private fun newHandshake(time: Long, stereoOnly: Boolean = false) {
        handshake = SenderHandshake(kind, time, stereoOnly) { java.lang.Long.toUnsignedString(random.nextLong(), 16) }
    }
    /**
     * Sender (0.8.4): the live session stopped answering (Wi-Fi dropped, out of range). Stops sending
     * but keeps the service, main device and mute, and asks the same main device again (one nonce,
     * CONNECT every 500 ms) for up to [SenderReconnect.LIMIT_MS]; the main device restores the
     * channel's settings from the HELLO after ACCEPT.
     */
    private fun startReconnect(time: Long) {
        val address = target ?: return
        // In case only the answers were lost: free the slot now (again after the new ACCEPT).
        lan.command("KL1 BYE $session", address)
        native.stop()
        senderMeasure.reset(); senderSync.reset(); hello.reset(); senderKey.reset()
        val stereo = kind == ChannelKind.MUSIC && state.value.stereo
        reconnect.start(time, session, stereo)
        session = 0
        newHandshake(time, stereoOnly = stereo)
        lastConnect = time; lastReply = time
        mutable.update { it.copy(peers = 0, rttMs = null, measuring = false, micMutedByHost = false, ownChannel = null, encrypted = null,
            reconnecting = true, status = "กำลังเชื่อมต่อใหม่ ${address.hostAddress}") }
        sendConnect(time)
    }
    /**
     * Sender: the main device removed this phone (KL1 KICK) or refused it for a while (FULL …
     * BLOCKED). Stops sending at once but keeps the service, transport and target, counts down and
     * reconnects by itself ([tick]); 0 reconnects now.
     */
    private fun waitToRejoin(seconds: Int) {
        if (target == null) return
        // The main device already dropped the session: no BYE.
        if (session != 0) native.stop()
        senderMeasure.reset(); senderSync.reset(); hello.reset(); reconnect.reset(); senderKey.reset()
        session = 0; handshake = null
        val time = now()
        if (seconds <= 0) { rejoin.reset(); rejoinNow(time); return }
        rejoin.start(time, seconds)
        mutable.update { it.copy(peers = 0, rttMs = null, measuring = false, micMutedByHost = false, ownChannel = null, encrypted = null,
            rejoinIn = rejoin.secondsLeft(time), reconnecting = false, status = "เครื่องหลักตัดการเชื่อมต่อ รอเชื่อมต่อใหม่") }
    }
    /** Sender: the countdown ended (or was 0): connect again like a new connect to the same main device. */
    private fun rejoinNow(time: Long) {
        val address = target ?: return
        newHandshake(time)
        lastConnect = time; lastReply = time
        mutable.update { it.copy(peers = 0, rttMs = null, stereo = false, rejoinIn = null, reconnecting = false, measuring = false,
            micMutedByHost = false, ownChannel = null, status = "กำลังเชื่อมต่อ ${address.hostAddress}") }
        sendConnect(time)
    }
    private fun disconnectMic(stopService: Boolean = true) {
        if (session != 0) target?.let { lan.command("KL1 BYE $session", it) }
        senderMeasure.reset(); senderSync.reset(); rejoin.reset(); reconnect.reset()
        if (state.value.rejoinIn != null || state.value.reconnecting) mutable.update { it.copy(rejoinIn = null, reconnecting = false) }
        // The mute itself carries over to the next main device; "by the main device" does not.
        if (state.value.micMutedByHost || state.value.ownChannel != null) mutable.update { it.copy(micMutedByHost = false, ownChannel = null) }
        native.stop(); target = null; session = 0; handshake = null; hello.reset(); senderKey.reset()
        if (state.value.encrypted != null) mutable.update { it.copy(encrypted = null) }
        if (stopService) {
            clearMute()
            stopBackgroundMicrophone()
            timer?.cancel(); timer = null
            lan.stop()
            lock?.let { if (it.isHeld) it.release() }; lock = null
        }
    }
    private fun reset(keepPlayer: Boolean = false) {
        if (!keepPlayer) {
            playerBackgroundRequested = false
            PlayerService.stop(appContext)
            SessionRuntime.stopHotspot()
        }
        stopBackgroundMicrophone()
        // A take ends with the host: its thread drains what is left and finalizes the file (the
        // native tap reports the end once the engine below is gone).
        recorder.stop()
        generation++; timer?.cancel(); timer = null
        if (session != 0) target?.let { lan.command("KL1 BYE $session", it) }
        senderMeasure.reset(); senderSync.reset(); measureSignal.clear(); syncLater?.cancel(); rejoin.reset(); reconnect.reset(); wifiSignal.reset()
        lan.stop(); native.stop(); peers.clear(); channels.clear(); target = null; session = 0; handshake = null
        hello.reset(); senderKey.reset()
        kind = ChannelKind.MIC
        clearMute()
        lock?.let { if (it.isHeld) it.release() }; lock = null
    }
    private fun clearMute() {
        native.setMicMuted(false)
        if (state.value.micMuted || state.value.micMutedByHost) mutable.update { it.copy(micMuted = false, micMutedByHost = false) }
    }
    /** The phone's own mute button: silent here at once (privacy, and less traffic), and a
     *  request to the main device, which mutes the channel and confirms with STATE. */
    override fun setMicMuted(muted: Boolean) {
        if (state.value.mode != Mode.MIC) return
        native.setMicMuted(muted)
        mutable.update { it.copy(micMuted = muted, micMutedByHost = false, vu = if (muted) 0f else it.vu) }
        if (session != 0 && kind == ChannelKind.MIC) { senderSync.request(SharedChanges(muted = muted)); sendSync() }
    }
    /** Sender: the volume/bass/treble/reverb/echo sliders for this phone's channel on the main device
     *  (the echo only when the main device has it). */
    override fun setOwnChannel(gain: Float?, bass: Float?, treble: Float?, reverb: Float?, echo: Float?) {
        if (state.value.mode != Mode.MIC || session == 0 || kind != ChannelKind.MIC || !senderSync.supported) return
        val current = senderSync.state
        val wanted = SharedState(current.muted, gain ?: current.gain, bass ?: current.bass, treble ?: current.treble, reverb ?: current.reverb,
            if (current.echo != null) echo ?: current.echo else null)
        senderSync.request(SharedChanges.between(current, wanted))
        mutable.update { it.copy(ownChannel = senderSync.state.mix()) }
        sendSync()
    }
    private fun SharedState.mix() = ChannelMix(gain, bass, treble, reverb, echo)
    /** Sender: sends the SET now, or once the 100 ms limit has passed (a slider drag sends at
     *  most 10 per second, and always its final value). */
    private fun sendSync() {
        val address = target ?: return
        if (session == 0) return
        senderSync.outgoing(session, now())?.let { lan.command(it, address) }
        if (senderSync.waiting && syncLater?.isActive != true) syncLater = scope.launch { delay(SenderSync.MIN_GAP_MS); syncLater = null; sendSync() }
    }
    /** Host: STATE messages due now; a held-back change follows after the 100 ms limit. */
    private fun pushSync() {
        if (state.value.mode != Mode.HOST) return
        for ((id, message) in channels.syncMessages(now())) peers.sendTo(id, message)
        if (channels.syncWaiting() && syncLater?.isActive != true) syncLater = scope.launch { delay(ChannelSync.MIN_GAP_MS); syncLater = null; pushSync() }
    }
    /** KL1 STATE from the chosen main device: what it applies to this phone's channel. */
    private fun applyHostState(message: SyncMessage.State) {
        senderSync.receive(message)
        val shown = senderSync.state
        val old = state.value
        // A mute the main device changed: follow it here (stop or resume sending sound).
        if (shown.muted != old.micMuted) native.setMicMuted(shown.muted)
        val byHost = if (shown.muted != old.micMuted) shown.muted else old.micMutedByHost && shown.muted
        mutable.update { it.copy(micMuted = shown.muted, micMutedByHost = byHost, ownChannel = shown.mix(),
            vu = if (shown.muted) 0f else it.vu) }
    }
    override suspend fun captureEnded(issue: CaptureIssue) {
        if (state.value.mode != Mode.MIC) return
        reset()
        mutable.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, captureIssue = issue,
            status = "การจับเสียงเพลงหยุดแล้ว")
    }
    override fun reportSpeaker(value: SpeakerSilence) {
        if (state.value.speaker != value) mutable.update { it.copy(speaker = value) }
    }
    override fun setChannelGain(id: Int, gain: Float) = channelChange { setGain(id, gain) }
    override fun setChannelMuted(id: Int, muted: Boolean) = channelChange { setMuted(id, muted) }
    /** Host role: runs a HostChannels change, publishes the list when it applied and tells a
     *  sharing sender (KL1 STATE). */
    private fun channelChange(action: HostChannels.() -> Boolean) {
        if (state.value.mode != Mode.HOST || !channels.action()) return
        mutable.update { it.copy(channels = channels.channels) }
        pushSync()
    }
    override fun setChannelEq(id: Int, bass: Float, treble: Float) = channelChange { setEq(id, bass, treble) }
    override fun setChannelReverb(id: Int, send: Float) = channelChange { setReverb(id, send) }
    override fun setChannelEcho(id: Int, send: Float) = channelChange { setEcho(id, send) }
    override fun setChannelDuck(id: Int, enabled: Boolean) = channelChange { setDuck(id, enabled) }
    override fun setChannelTalkover(id: Int, enabled: Boolean) = channelChange { setTalkover(id, enabled) }
    override fun setTransport(mode: TransportMode, quality: MusicQuality) { transportMode = mode; musicQuality = quality }
    /** Main device (0.8.3): answers Opus announcements and tells each such sender its format
     *  (PCM / Opus 10 ms, with the previous packet from 0.8.7 senders) until its packets follow
     *  (docs/PROTOCOL.md "CODECS / CODEC"). */
    private fun chooseCodecs(stats: List<com.karaokelink.core.audio.PeerStats>, time: Long) {
        val live = peers.sessions
        hostCodecs.keys.retainAll(live.map { it.id }.toSet())
        for (announcement in peers.takeCodecAnnouncements()) {
            hostCodecs.getOrPut(announcement.id) { HostCodec() }.announce(announcement.red)
            // 0.8.5: senders that resend missing PCM packets are asked for them (0.8.7, RED: Opus
            // packets too, and music waits a little for them; native, per session).
            if (announcement.resend && live.any { it.id == announcement.id })
                native.setPeerResend(announcement.id, true, announcement.red)
        }
        val byId = stats.associateBy { it.id }
        for (session in live) {
            val codec = hostCodecs[session.id] ?: continue
            val stat = byId[session.id]
            stat?.let { codec.observe(it.missing, time) }
            val wanted = codec.wanted(transportMode, musicQuality, session.kind == ChannelKind.MUSIC, session.stereo)
            codec.outgoing(session.id, wanted, stat?.format ?: 0, time)?.let { peers.sendTo(session.id, it) }
        }
    }
    /** Main device (0.9.1): `KL1 KEY` of session [id]: a fresh secret of this side, the audio key installed
     *  natively; this side's public key for the answer, or null (unknown session, bad key). */
    private fun agreeKey(id: Int, senderKey: ByteArray): ByteArray? {
        val secret = ByteArray(32).also(random::nextBytes)
        return try { native.setPeerKey(id, secret, senderKey) } finally { secret.fill(0) }
    }
    override fun setChannelVocalRemoval(id: Int, enabled: Boolean) = channelChange { setVocalRemoval(id, enabled) }
    override fun setChannelPitch(id: Int, semitones: Int) = channelChange { setPitch(id, semitones) }
    override fun setChannelBufferMode(id: Int, mode: BufferMode) = channelChange { setBufferMode(id, mode) }
    override fun setChannelPopFilter(id: Int, enabled: Boolean) = channelChange { setPopFilter(id, enabled) }
    override fun setChannelFeedback(id: Int, enabled: Boolean) = channelChange { setFeedback(id, enabled) }
    override fun setChannelAutoLevel(id: Int, mode: AutoLevel) = channelChange { setAutoLevel(id, mode) }
    override fun setChannelName(id: Int, name: String?) = channelChange { setName(id, name) }
    override fun resetChannel(id: Int) = channelChange { reset(id) }
    override fun forgetDevice(deviceId: String) {
        channels.forget(deviceId); channels.flush()
        // Forgetting a banned device lifts the ban on a live channel too.
        if (state.value.mode == Mode.HOST) { mutable.update { it.copy(channels = channels.channels) }; pushSync() }
    }
    override fun rememberedDevices() = channels.remembered
    override fun disconnectChannel(id: Int, seconds: Int) {
        if (state.value.mode != Mode.HOST) return
        val channel = channels.channels.find { it.id == id } ?: return
        if (!peers.kick(id, seconds, channel.name)) return
        channels.update(peers.sessions, null)
        mutable.update { it.copy(peers = peers.size, channels = channels.channels, cooldowns = cooldowns.list()) }
    }
    override fun allowBack(cooldownId: Int) {
        if (cooldowns.allow(cooldownId)) mutable.update { it.copy(cooldowns = cooldowns.list()) }
    }
    override fun setDeviceBanned(deviceId: String, banned: Boolean) {
        if (!channels.setBanned(deviceId, banned)) return
        channels.flush()
        if (state.value.mode == Mode.HOST) { mutable.update { it.copy(channels = channels.channels) }; pushSync() }
    }
    override fun measureLatency(id: Int) {
        if (state.value.mode != Mode.HOST) return
        val channel = state.value.channels.find { it.id == id }
        val measurement = when {
            channel == null -> LatencyMeasurement(id, LatencyState.FAILED, failure = LatencyFailure.CHANNEL_GONE)
            channel.kind != ChannelKind.MIC -> return // music captures app audio, not the room
            native.measureLatency(id) -> {
                // The sender bypasses its gain, gate and effects until OFF (or its 20 s timeout).
                measureSignal.start(id)
                LatencyMeasurement(id, LatencyState.PREPARING, countdown = 5)
            }
            else -> return // one is running
        }
        mutable.update { it.copy(latency = measurement) }
    }
    override fun cancelLatency() {
        if (state.value.mode != Mode.HOST) return
        native.cancelLatency()
        measureSignal.stop()
        mutable.update { it.copy(latency = null) }
    }
    override fun startRecording() {
        if (state.value.mode != Mode.HOST || !recorder.start()) return
        mutable.update { it.copy(recording = recorder.snapshot) }
    }
    override fun stopRecording() {
        recorder.stop() // the next tick shows the saved file (or an error)
    }
    override fun setSenderName(name: String?) {
        senderName = identity.rename(name)
        mutable.update { it.copy(senderName = senderName) }
        if (state.value.mode == Mode.MIC) target?.let { address -> hello.renamed()?.let { lan.command(it, address) } }
    }

    override fun effects(value: MicEffects) = native.effects(value)
    override fun lowLatency(enabled: Boolean) = native.setLowLatency(enabled)
    override fun hostMix(gain: Float, delayMs: Int) = native.setHostMix(gain, delayMs)
    override fun inputDevice(id: Int) { input = id }
    override suspend fun outputDevice(id: Int) {
        output = id
        // Restart host deliberately: removes old sessions and recreates AAudio on the route.
        if (state.value.mode == Mode.HOST) select(Mode.HOST)
    }
    override suspend fun close() { reset(); mutable.value = SessionState() }
    override suspend fun pause() {
        val mode = state.value.mode
        reset()
        mutable.value = SessionState(mode = mode, status = if (mode == Mode.MIC) "หยุดส่งเสียงไมค์แล้ว เลือกเครื่องเล่นเพื่อเชื่อมต่อใหม่" else "พักการเชื่อมต่อเมื่อออกจากแอป")
    }
    override fun destroy() { reset(); scope.cancel() }
}