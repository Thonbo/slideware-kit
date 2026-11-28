package com.thonbo.slideware.speaker

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * The air pointer: hold "Point" and the phone's gyroscope steers a laser dot on
 * the deck (LaserOverlay in the engine), or in saber style a lightsaber tip
 * burning into the slide (SaberOverlay), humming and swooshing from the phone
 * (SaberSound). The behaviour lives in PointerEngine; this class wires it to
 * the sensors, the sound and the link.
 *
 * Sensors run only while the button is held, so it costs no battery otherwise.
 *
 * Over the link it is a stream, not a command (see PointerMessage in
 * presenter-sync.ts): positions are sampled at ~60 Hz and sent one per
 * message on the local relay, two per message (~30/s) through the room, never
 * acknowledged or resent. Release is
 * sent twice; the deck also hides the dot by itself if the stream goes quiet.
 */
class AirPointer(context: Context, private val relay: RelayClient) : SensorEventListener {
    private val sensors = context.getSystemService(SensorManager::class.java)
    private val gyro = sensors?.getDefaultSensor(Sensor.TYPE_GYROSCOPE)
    private val gravity = sensors?.getDefaultSensor(Sensor.TYPE_GRAVITY)
        ?: sensors?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    private val prefs = context.getSharedPreferences("pointer", Context.MODE_PRIVATE)

    /** False on a phone without a gyroscope: the Point button is not shown. */
    val available = gyro != null && gravity != null

    private val engine = PointerEngine(load())
    private val saberSound = SaberSound(context)
    private val _settings = MutableStateFlow(engine.settings)
    val settings: StateFlow<PointerEngine.Settings> = _settings
    private val _pointing = MutableStateFlow(false)
    val pointing: StateFlow<Boolean> = _pointing

    /** Display rotation in degrees, set by the activity (the side-to-side axis follows it). */
    @Volatile var rotationDeg: Int = 0

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val lock = Any()
    private var sender: Job? = null
    private var lastGyroNs = 0L

    fun press() {
        if (!available || _pointing.value) return
        synchronized(lock) {
            engine.forgetGravity()
            lastGyroNs = 0L
            engine.begin(SystemClock.uptimeMillis())
        }
        sensors?.registerListener(this, gravity, SAMPLE_US)
        sensors?.registerListener(this, gyro, SAMPLE_US)
        _pointing.value = true
        val s = _settings.value
        if (s.saber && s.sound) { saberSound.volume = s.saberVolume; saberSound.power = s.power; saberSound.ignite() }
        sender = scope.launch {
            val batch = ArrayList<Double>(4)
            while (isActive) {
                delay(SAMPLE_MS)
                synchronized(lock) {
                    batch.add(round4(engine.x))
                    batch.add(round4(engine.y))
                }
                // Sent even when the dot is still: the stream is also the deck's "still held".
                if (batch.size >= relay.pointerBatch() * 2) {
                    val s = _settings.value
                    relay.pointer(JSONObject().put("kind", "pointer").put("down", true)
                        .put("p", JSONArray(batch))
                        .put("style", if (s.saber) "saber" else "laser")
                        .put("trail", if (s.saber) s.burnMs else s.trailMs)
                        .put("power", round4(s.power)))
                    batch.clear()
                }
            }
        }
    }

    fun release() {
        if (!_pointing.value) return
        _pointing.value = false
        sender?.cancel()
        sender = null
        sensors?.unregisterListener(this)
        synchronized(lock) { engine.end() }
        saberSound.retract()
        saberSound.speed = 0f
        val style = if (_settings.value.saber) "saber" else "laser"
        val up = { relay.pointer(JSONObject().put("kind", "pointer").put("down", false).put("style", style)) }
        up()
        scope.launch { delay(150); up() } // a lost release must not leave the dot lit
    }

    /**
     * Change the saber's power live, from the Point button's slide (0..1; below
     * LASER_BELOW it is the laser). Never saved: every press starts at zero. While pointing, the next message carries it, and the phone's hum
     * swells or fades with it, igniting or retracting as it crosses the laser end.
     */
    fun setPower(p: Float) {
        val power = p.coerceIn(0f, 1f).let { if (it < PointerEngine.Settings.LASER_BELOW) 0f else it }
        val was = _settings.value
        if (power == was.power) return
        val s = was.copy(power = power)
        synchronized(lock) { engine.settings = s }
        _settings.value = s
        saberSound.volume = s.saberVolume; saberSound.power = s.power
        if (_pointing.value && s.sound) {
            if (s.saber && !was.saber) saberSound.ignite()
            if (!s.saber && was.saber) {
                saberSound.retract()
                // Put the burn's blade away now; the laser dot takes over from the next message.
                relay.pointer(JSONObject().put("kind", "pointer").put("down", false).put("style", "saber"))
            }
        }
    }

    fun update(s: PointerEngine.Settings) {
        synchronized(lock) { engine.settings = s }
        _settings.value = s
        saberSound.volume = s.saberVolume; saberSound.power = s.power
        if (_pointing.value && !(s.saber && s.sound)) saberSound.retract()
        prefs.edit()
            .putFloat("degPerWidth", s.degPerWidth).putFloat("accel", s.accel)
            .putFloat("deadZone", s.deadZone).putFloat("smoothing", s.smoothing)
            .putInt("trailMs", s.trailMs).putBoolean("startAtCentre", s.startAtCentre)
            .putBoolean("invertX", s.invertX).putBoolean("invertY", s.invertY)
            .putFloat("power", s.power).putInt("burnMs", s.burnMs)
            .putBoolean("sound", s.sound).putFloat("volume", s.volume)
            .apply()
    }

    fun reset() = update(PointerEngine.Settings())

    private fun load(): PointerEngine.Settings {
        val d = PointerEngine.Settings()
        return PointerEngine.Settings(
            degPerWidth = prefs.getFloat("degPerWidth", d.degPerWidth),
            accel = prefs.getFloat("accel", d.accel),
            deadZone = prefs.getFloat("deadZone", d.deadZone),
            smoothing = prefs.getFloat("smoothing", d.smoothing),
            trailMs = prefs.getInt("trailMs", d.trailMs),
            startAtCentre = prefs.getBoolean("startAtCentre", d.startAtCentre),
            invertX = prefs.getBoolean("invertX", d.invertX),
            invertY = prefs.getBoolean("invertY", d.invertY),
            // Older installs stored an on/off switch: off meant the laser.
            power = if (prefs.contains("power")) prefs.getFloat("power", d.power)
                else if (prefs.getBoolean("saber", true)) d.power else 0f,
            burnMs = prefs.getInt("burnMs", d.burnMs),
            sound = prefs.getBoolean("sound", d.sound),
            volume = prefs.getFloat("volume", d.volume),
        )
    }

    override fun onSensorChanged(e: SensorEvent) {
        synchronized(lock) {
            when (e.sensor.type) {
                Sensor.TYPE_GYROSCOPE -> {
                    val dt = if (lastGyroNs == 0L) 0f else (e.timestamp - lastGyroNs) / 1e9f
                    lastGyroNs = e.timestamp
                    engine.feedGyro(e.values[0], e.values[1], e.values[2], dt, rotationDeg, SystemClock.uptimeMillis())
                    saberSound.motion(engine.yawRate, engine.pitchRate)
                }
                else -> engine.feedGravity(e.values[0], e.values[1], e.values[2])
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private companion object {
        /** Ask the sensors for ~100 Hz. */
        const val SAMPLE_US = 10_000
        /** Sample the dot at ~60 Hz; how many go per message is RelayClient.pointerBatch. */
        const val SAMPLE_MS = 16L
        fun round4(v: Float) = Math.round(v * 10_000.0) / 10_000.0
    }
}
