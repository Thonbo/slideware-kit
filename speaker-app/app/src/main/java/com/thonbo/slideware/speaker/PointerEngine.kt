package com.thonbo.slideware.speaker

import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * The air pointer's behaviour, with no Android in it: sensor readings in, a dot
 * position (0..1 of the deck window) out. See docs/air-pointer.md for the why.
 *
 * A relative "clutch", like a TV air mouse: begin() (Point pressed) → the dot
 * appears at the centre; every bit of wrist turn nudges it; end() lets go. No
 * calibration and no neutral stance — only *changes* in direction count.
 *
 * The gyroscope drives the movement. Gravity only says which way is up, so a
 * left/right turn of the wrist reads as left/right however the phone is held
 * (flat like a remote, upright like a camera, either hand).
 */
class PointerEngine(var settings: Settings = Settings()) {

    data class Settings(
        /** Degrees of wrist turn to sweep the whole screen width, at slow speed. */
        val degPerWidth: Float = 25f,
        /** Extra gain for fast flicks: 0 = linear, 1 = up to twice as far. */
        val accel: Float = 1f,
        /** Turns slower than this (deg/s) count as holding still (tremor, drift). */
        val deadZone: Float = 1.5f,
        /** 0 = raw, 1 = very steady but laggy. */
        val smoothing: Float = 0.3f,
        /** How long the trail lingers on the deck, ms. */
        val trailMs: Int = 350,
        /** Each press starts in the middle (else: where the dot was). */
        val startAtCentre: Boolean = true,
        val invertX: Boolean = false,
        val invertY: Boolean = false,
        /**
         * Saber power, 0..1. Full: the lightsaber burns a wide molten rift with fire
         * and sparks. Turned down, the cut, flames, sparks and sound shrink; below
         * LASER_BELOW it is the classic red laser dot.
         */
        val power: Float = 0f,
        /** Saber: how long the burn takes to close again, ms. */
        val burnMs: Int = 2600,
        /** Saber: the hum and swing sounds from the phone. */
        val sound: Boolean = true,
        /** Saber sound volume, 0..1. */
        val volume: Float = 0.8f,
    ) {
        /** Lightsaber style (the tip burns into the slide), else the plain laser dot. */
        val saber: Boolean get() = power >= LASER_BELOW
        /** Saber sound loudness after power: silent at the bottom, the hum comes in from ~15% and is full by ~50%. */
        val saberVolume: Float get() {
            val x = ((power - 0.15f) / 0.35f).coerceIn(0f, 1f)
            return volume * x * x * (3 - 2 * x)
        }

        companion object {
            /** The bottom of the power slider snaps to the laser pointer. */
            const val LASER_BELOW = 0.06f
        }
    }

    /** Deck window width / height. A projector is 16:9. */
    var aspect = 16f / 9f

    var engaged = false; private set
    /** Smoothed output, 0..1. */
    var x = 0.5f; private set
    var y = 0.5f; private set
    /** Last turn rates (deg/s), for a tuning readout. */
    var yawRate = 0f; private set
    var pitchRate = 0f; private set

    private var rawX = 0.5f
    private var rawY = 0.5f
    private val up = floatArrayOf(0f, 0f, 1f)
    /** False until the first gravity reading after forgetGravity(): that one is taken as is. */
    private var haveUp = false
    private val right = floatArrayOf(1f, 0f, 0f)
    private val fx = OneEuro()
    private val fy = OneEuro()

    /** Gravity in m/s², device axes (Sensor.TYPE_GRAVITY or a low-passed accelerometer). */
    fun feedGravity(gx: Float, gy: Float, gz: Float) {
        val m = sqrt(gx * gx + gy * gy + gz * gz)
        if (m < 4f || m > 16f) return // shaking hard: not a clean reading
        // TYPE_GRAVITY is already filtered; a little more steadies "up". The first
        // reading after the sensors start is taken as is.
        val k = if (haveUp) 0.2f else 1f
        haveUp = true
        for ((i, g) in floatArrayOf(gx / m, gy / m, gz / m).withIndex()) up[i] += k * (g - up[i])
        normalize(up)
    }

    /** The sensors were off: take the next gravity reading as is instead of easing into it. */
    fun forgetGravity() { haveUp = false }

    fun begin(nowMs: Long) {
        if (settings.startAtCentre) { rawX = 0.5f; rawY = 0.5f }
        fx.reset(); fy.reset()
        x = fx.filter(rawX, nowMs, settings); y = fy.filter(rawY, nowMs, settings)
        engaged = true
    }

    fun end() { engaged = false }

    /**
     * Gyroscope rates in **rad/s** about the device x, y, z axes (Sensor.TYPE_GYROSCOPE),
     * dt in seconds, and the display rotation in degrees (0, 90, 180, 270).
     */
    fun feedGyro(wx: Float, wy: Float, wz: Float, dt: Float, rotationDeg: Int, nowMs: Long) {
        val d = (180.0 / Math.PI).toFloat()
        val w = floatArrayOf(wx * d, wy * d, wz * d)
        // Turn right = clockwise seen from above = negative about "up".
        val yaw = -dot(w, up)
        // "Right" = the phone's side-to-side axis for this screen rotation, levelled against gravity.
        val lat = when (((rotationDeg % 360) + 360) % 360) {
            90 -> floatArrayOf(0f, -1f, 0f)
            180 -> floatArrayOf(-1f, 0f, 0f)
            270 -> floatArrayOf(0f, 1f, 0f)
            else -> floatArrayOf(1f, 0f, 0f)
        }
        val lu = dot(lat, up)
        val r = floatArrayOf(lat[0] - lu * up[0], lat[1] - lu * up[1], lat[2] - lu * up[2])
        val rl = sqrt(dot(r, r))
        if (rl > 0.3f) for (i in 0..2) right[i] = r[i] / rl // else: side axis near vertical, keep the last one
        val pitch = dot(w, right) // nose up = positive
        step(yaw, pitch, dt, nowMs)
    }

    /** Core step in screen terms: yaw/pitch rates in deg/s. */
    fun step(yaw: Float, pitch: Float, dt: Float, nowMs: Long) {
        yawRate = yaw; pitchRate = pitch
        if (!engaged) return
        val s = settings
        val t = dt.coerceIn(0f, 0.1f)
        // Dead zone on turn speed, softened so leaving it does not jump.
        val speed = hypot(yaw, pitch)
        val k = if (speed > s.deadZone) (speed - s.deadZone) / speed else 0f
        // Gain with acceleration: slow = precise, fast = crosses the room.
        val fast = smoothstep(min(1f, max(0f, speed - s.deadZone) / ACCEL_SPEED))
        val gain = (1f / s.degPerWidth) * (1f + s.accel * fast) // screen widths per degree
        var dx = yaw * k * t * gain
        var dy = -pitch * k * t * gain * aspect // 1 width = `aspect` heights
        if (s.invertX) dx = -dx
        if (s.invertY) dy = -dy
        // Clamp the raw position: pushing past an edge is simply lost, so the dot
        // comes back the moment the hand does (no "debt" to pay off first).
        rawX = (rawX + dx).coerceIn(0f, 1f)
        rawY = (rawY + dy).coerceIn(0f, 1f)
        x = fx.filter(rawX, nowMs, s)
        y = fy.filter(rawY, nowMs, s)
    }

    /**
     * One Euro filter (Casiez et al. 2012): smooth when the hand is slow (kills
     * tremor), nearly unfiltered when it is fast (no lag on big sweeps).
     */
    private class OneEuro {
        private var x = Float.NaN
        private var dx = 0f
        private var t = 0L
        fun reset() { x = Float.NaN; dx = 0f }
        fun filter(v: Float, nowMs: Long, s: Settings): Float {
            if (x.isNaN()) { x = v; t = nowMs; return v }
            val dt = max(1e-3f, (nowMs - t) / 1000f)
            t = nowMs
            dx += alpha(dt, 1f) * ((v - x) / dt - dx)
            // smoothing 0..1 → minimum cutoff 6 Hz .. 0.3 Hz (exponential feels linear)
            val minCutoff = 6f * 0.05f.pow(s.smoothing.coerceIn(0f, 1f))
            x += alpha(dt, minCutoff + BETA * abs(dx)) * (v - x)
            return x
        }
        private fun alpha(dt: Float, cutoff: Float): Float {
            val tau = 1f / (2f * Math.PI.toFloat() * cutoff)
            return 1f / (1f + tau / dt)
        }
    }

    private companion object {
        /** Turn speed (deg/s) at which the acceleration is fully applied. */
        const val ACCEL_SPEED = 150f
        const val BETA = 5f
        fun dot(a: FloatArray, b: FloatArray) = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
        fun normalize(a: FloatArray) {
            val l = sqrt(dot(a, a)).takeIf { it > 0f } ?: return
            for (i in 0..2) a[i] /= l
        }
        fun smoothstep(t: Float) = t * t * (3 - 2 * t)
    }
}
