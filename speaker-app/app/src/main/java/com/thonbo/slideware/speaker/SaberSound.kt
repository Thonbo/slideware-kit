package com.thonbo.slideware.speaker

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.SystemClock
import android.content.Context
import android.media.SoundPool
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/**
 * The saber's voice, synthesised live on the phone (no sound files, nothing
 * borrowed): the hum while the blade is lit, a "vwoom" that swells and bends
 * up in pitch as you swing, the snap-hiss of ignition when you press, and the
 * falling retract when you let go.
 *
 * Built the way the classic one was recorded, in spirit: a warm motor-like
 * hum (two detuned sawtooth waves, beating slowly against each other) plus a
 * thin electrical buzz (a narrow pulse an octave up), through a filter. The
 * original's swings came from waving a microphone past a speaker playing the
 * hum: as the mic rushed by, the sound got louder, brighter and bent in pitch
 * (Doppler). Here the gyroscope's turn speed drives exactly those three:
 * loudness, filter brightness and pitch, plus a breath of air noise.
 *
 * On top of that, every distinct flick of the wrist fires a recorded swing
 * (ElevenLabs sound effects in res/raw, saber_swing_<dir>_<n>): right, left,
 * up and down each have their own takes, one is picked at random per swing
 * and played at a slightly random pitch and a loudness that follows the flick,
 * so no two swings sound alike.
 *
 * Runs on its own thread only while the blade is out (and through the
 * retract), so it costs nothing otherwise.
 */
class SaberSound(context: Context) {
    /** Turn speed in deg/s, fed from the sensor thread. */
    @Volatile var speed = 0f
    @Volatile var volume = 0.8f
    /** Saber power 0..1 (the Point button's slide): a stronger blade hums brighter. Glided, never stepped. */
    @Volatile var power = 1f

    private val pool = SoundPool.Builder().setMaxStreams(3)
        .setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        .build()
    /** Swing takes per direction: right, left, up, down. */
    private val swings: List<List<Int>> = listOf("right", "left", "up", "down").map { d ->
        (1..4).mapNotNull { n ->
            val id = context.resources.getIdentifier("saber_swing_${d}_$n", "raw", context.packageName)
            if (id == 0) null else pool.load(context, id, 1)
        }
    }
    private var lastTake = -1
    private var armed = true
    private var lastFireMs = 0L
    private var lastDir = -1

    /**
     * Feed the gyroscope's yaw and pitch rates (deg/s) from the sensor thread.
     * Drives the continuous swell and fires a direction-flavoured swing on
     * each flick (and on a fast whip back the other way).
     */
    fun motion(yawRate: Float, pitchRate: Float) {
        val s = hypot(yawRate, pitchRate)
        speed = s
        if (phase != Phase.IGNITE && phase != Phase.HUM) { armed = true; return }
        val now = SystemClock.uptimeMillis()
        val dir = if (abs(yawRate) >= abs(pitchRate)) (if (yawRate > 0) 0 else 1) else (if (pitchRate > 0) 2 else 3)
        val whipBack = !armed && s > TRIGGER * 1.3f && dir != lastDir && now - lastFireMs > 140
        if ((armed && s > TRIGGER && now - lastFireMs > 110) || whipBack) {
            armed = false; lastFireMs = now; lastDir = dir
            playSwing(dir, min(1f, s / 700f))
        } else if (s < REARM) armed = true
    }

    private fun playSwing(dir: Int, strength: Float) {
        val takes = swings[dir].ifEmpty { return }
        // Random take, but not the same one twice in a row when there is a choice.
        var take = takes[Random.nextInt(takes.size)]
        if (take == lastTake && takes.size > 1) take = takes.first { it != lastTake }
        lastTake = take
        val v = volume * (0.55f + 0.45f * strength)
        pool.play(take, v, v, 1, 0, 0.92f + Random.nextFloat() * 0.16f)
    }

    private enum class Phase { OFF, IGNITE, HUM, RETRACT }
    @Volatile private var phase = Phase.OFF
    @Volatile private var phaseSince = 0L // in samples
    private var thread: Thread? = null
    private val lock = Any()

    /** Ignite the blade (press). */
    fun ignite() = synchronized(lock) {
        phase = Phase.IGNITE
        phaseSince = -1
        if (thread == null) {
            thread = Thread(::run, "saber-sound").apply { priority = Thread.MAX_PRIORITY; start() }
        }
    }

    /** Retract (release); the thread ends by itself when the retract has played. */
    fun retract() = synchronized(lock) {
        if (phase == Phase.IGNITE || phase == Phase.HUM) { phase = Phase.RETRACT; phaseSince = -1 }
    }

    private fun run() {
        val rate = 48_000
        val minBuf = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        val track = try {
            AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder()
                    .setSampleRate(rate)
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(maxOf(minBuf, 4 * 1024 * 4))
                .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
        } catch (e: Exception) {
            synchronized(lock) { phase = Phase.OFF; thread = null }
            return
        }
        track.play()

        val block = FloatArray(256)
        val dt = 1f / rate
        var t = 0L          // samples since start
        var p1 = 0.0; var p2 = 0.0; var p3 = 0.0
        var lp1 = 0f; var lp2 = 0f // two one-pole low-passes in series (12 dB/oct)
        var nlo = 0f; var nhi = 0f // noise band
        var swing = 0f      // smoothed 0..1
        var seed = 22222
        val noise = { seed = seed * 1103515245 + 12345; ((seed ushr 8) and 0xFFFF) / 32768f - 1f }
        val base = 92.0     // Hz: the hum's fundamental
        var vol = volume    // glides to `volume` over ~40 ms, so a live power slide never clicks
        var pw = power

        while (true) {
            // Decide to stop under the lock, so a press racing the end of a retract starts a fresh thread.
            val done = synchronized(lock) { if (phase == Phase.OFF) { thread = null; true } else false }
            if (done) break
            for (i in block.indices) {
                if (phaseSince < 0) phaseSince = t
                val since = (t - phaseSince).toFloat() / rate // seconds in this phase
                // Envelope and pitch per phase.
                var amp: Float
                var pitch: Float
                var hiss = 0f
                when (phase) {
                    Phase.IGNITE -> {
                        val k = min(1f, since / 0.42f)
                        pitch = 0.32f + 0.68f * (1f - exp(-5f * k)) / (1f - exp(-5f))
                        amp = min(1f, since / 0.03f) * (0.75f + 0.25f * k)
                        hiss = 0.55f * exp(-since / 0.12f)   // the snap-hiss
                        if (since >= 0.42f) { phase = Phase.HUM; phaseSince = t }
                    }
                    Phase.HUM -> { pitch = 1f; amp = 1f }
                    Phase.RETRACT -> {
                        val k = min(1f, since / 0.38f)
                        pitch = 1f - 0.68f * k * k
                        amp = (1f - k) * (1f - k)
                        hiss = 0.2f * (1f - k)
                        if (k >= 1f) { phase = Phase.OFF }
                    }
                    Phase.OFF -> { pitch = 0.3f; amp = 0f }
                }

                // Swing: fast attack, slower fall, like air rushing past.
                val target = smoothstep(min(1f, speed / 380f))
                swing += (target - swing) * (if (target > swing) 0.0016f else 0.00028f)
                val sw = swing

                // Doppler-ish bend up while swinging, a slow wobble and a faint flicker always.
                val wobble = 1f + 0.012f * sin(2f * PI.toFloat() * 0.6f * t * dt)
                val f = base * pitch * wobble * (1f + 0.13f * sw)
                p1 = (p1 + f / rate) % 1.0
                p2 = (p2 + f * 1.0061 / rate) % 1.0
                p3 = (p3 + f * 2.0 / rate) % 1.0
                val saw1 = (2 * p1 - 1).toFloat()
                val saw2 = (2 * p2 - 1).toFloat()
                val buzz = if (p3 < 0.08) 1f else -0.087f // narrow pulse: the picture-tube buzz
                var x = 0.5f * saw1 + 0.42f * saw2 + 0.22f * buzz

                // Brighter when swinging.
                vol += (volume - vol) * 0.0005f
                pw += (power - pw) * 0.0005f
                val cutoff = (850f + 3200f * sw + 300f * hiss) * (0.55f + 0.45f * pw) // open enough that a phone speaker (little below ~300 Hz) still carries the hum
                val a = 1f - exp(-2f * PI.toFloat() * cutoff * dt)
                lp1 += a * (x - lp1)
                lp2 += a * (lp1 - lp2)
                x = lp2

                // Air: band-limited noise that rises with the swing, plus the ignition hiss.
                val nz = noise()
                nlo += 0.25f * (nz - nlo)
                nhi += 0.02f * (nlo - nhi)
                val air = (nlo - nhi) * (0.55f * sw * sw + hiss)

                val flicker = 1f + 0.035f * sin(2f * PI.toFloat() * 13.5f * t * dt)
                val level = (0.45f + 0.55f * sw) * flicker
                block[i] = tanh(1.6f * (x * level + air) * amp) * 0.85f * vol
                t++
            }
            track.write(block, 0, block.size, AudioTrack.WRITE_BLOCKING)
        }
        track.stop()
        track.release()
    }

    private fun smoothstep(x: Float) = x * x * (3 - 2 * x)

    private companion object {
        /** Turn speed (deg/s) that counts as a swing, and the calm level that re-arms it. */
        const val TRIGGER = 230f
        const val REARM = 110f
    }
}
