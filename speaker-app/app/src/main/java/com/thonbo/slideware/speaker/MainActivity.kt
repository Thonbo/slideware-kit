package com.thonbo.slideware.speaker

import android.Manifest
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.KeyEvent
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.thonbo.slideware.speaker.ui.DirectAnswerOverlay
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.thonbo.slideware.speaker.ui.ClickerScreen
import com.thonbo.slideware.speaker.ui.ConnectScreen
import com.thonbo.slideware.speaker.ui.SpeakerScreen
import com.thonbo.slideware.speaker.ui.SpeakerTheme

/**
 * One activity, two screens: Connect → Speaker.
 *
 * Clicker: the volume keys drive the deck (down = next, up = back) while the
 * speaker screen is up — the phone in a pocket or a palm becomes the clicker.
 * A Bluetooth presenter remote or keyboard paired to the phone works too
 * (PageDown/PageUp, arrows, space, B / . for blank).
 *
 * Third screen: the Bluetooth clicker. No network at all — the phone pairs with
 * the laptop as a keyboard and sends Page Down / Page Up / B (BluetoothClicker).
 */
class MainActivity : ComponentActivity() {
    private val app by lazy { application as SpeakerApp }
    private val relay by lazy { app.relay }
    private val clicker by lazy { app.clicker }
    /** Bluetooth clicker mode instead of the relay; remembered across launches. */
    private val clickerMode = MutableStateFlow(false)
    private val bluetoothPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (granted.values.all { it }) clicker.start() else clickerMode.value = false
    }
    private val enableBluetooth = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { clicker.start() }
    private val makeVisible = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { }
    /** App in front: sound pairing only listens then (mic off in background, always). */
    private val resumedState = mutableStateOf(false)
    private val micAllowedState = mutableStateOf(false)
    private val cameraAllowedState = mutableStateOf(false)
    private val cameraOnState = mutableStateOf(true)
    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        cameraAllowedState.value = granted
        setCameraOn(granted)
    }
    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        micAllowedState.value = granted
    }
    private val notifyPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
    /** Screen off when the phone is in a pocket (proximity), like during a call — no stray taps. */
    private var pocketLock: PowerManager.WakeLock? = null
    private var clickerActive = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        getSharedPreferences("speaker", Context.MODE_PRIVATE).let { p ->
            p.getString("backendUrl", null)?.let { RelayClient.SUPABASE_WS = it }
            p.getString("backendKey", null)?.let { RelayClient.SUPABASE_KEY = it }
        }
        // The phone must not sleep in the presenter's hand.
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val prefs = getSharedPreferences("speaker", Context.MODE_PRIVATE)
        if (prefs.getBoolean("clickerMode", false)) enterClicker()

        setContent {
            SpeakerTheme {
                val status by relay.status.collectAsState()
                val error by relay.error.collectAsState()
                // The speaker screen shows whenever we are connected to something —
                // so a QR deep link (handled below) jumps straight to it.
                val current by relay.current.collectAsState()
                val linked by relay.linked.collectAsState()
                // Only into the speaker view once the link is confirmed both ways (deck state in,
                // our words acknowledged): never notes on a link that cannot click.
                val showSpeaker = current != null && linked
                val resumed by resumedState
                val micAllowed by micAllowedState
                val cameraAllowed by cameraAllowedState
                val cameraOn by cameraOnState
                val inClicker by clickerMode.collectAsState()
                clickerActive = showSpeaker || inClicker

                if (inClicker) {
                    ClickerScreen(
                        clicker = clicker,
                        phoneName = phoneName(),
                        onHaptic = ::tick,
                        onEnableBluetooth = { enableBluetooth.launch(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)) },
                        onMakeVisible = {
                            makeVisible.launch(
                                Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE)
                                    .putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 120)
                            )
                        },
                        onLeave = ::leaveClicker,
                    )
                } else if (!showSpeaker) {
                    ConnectScreen(
                        initialCode = "", // a code is single-use (new on every Q), so never prefill an old one
                        initialAddress = prefs.getString("address", "") ?: "",
                        initialPin = prefs.getString("pin", "") ?: "",
                        status = status,
                        error = error,
                        onPair = { code ->
                            prefs.edit().putString("code", code).apply()
                            relay.pair(code)
                            tick()
                        },
                        // Hands-free: listen whenever this screen is up and the app is in front.
                        listen = resumed,
                        micAllowed = micAllowed,
                        onEnableMic = { micPermission.launch(Manifest.permission.RECORD_AUDIO) },
                        onUseClicker = ::enterClicker,
                        onConnectLocal = { address, pin ->
                            prefs.edit().putString("address", address).putString("pin", pin).apply()
                            relay.connect(address, pin)
                        },
                        cameraOn = cameraOn,
                        cameraAllowed = cameraAllowed,
                        // Camera permission is asked for only when the camera is first switched on.
                        onCameraToggle = { on ->
                            if (on && !cameraAllowedState.value) cameraPermission.launch(Manifest.permission.CAMERA)
                            else setCameraOn(on)
                        },
                        onScan = { text -> handlePairUri(Uri.parse(text)) },
                        pairing = current != null,
                        onCancelPairing = { relay.disconnect() },
                    )
                } else {
                    SpeakerScreen(
                        relay = relay,
                        pointer = app.pointer.takeIf { it.available },
                        onHaptic = ::tick,
                        onLeave = { app.pointer.release(); relay.disconnect() },
                    )
                }
                // The direct link's answer, for the laptop's webcam to read. Over everything.
                val answer by app.direct.answer.collectAsState()
                answer?.let { DirectAnswerOverlay(text = it, onSkip = { app.direct.skip() }) }
            }
        }
        handlePairLink(intent)

        // Hands-free sound pairing needs the mic: ask once, on first launch.
        micAllowedState.value = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        cameraAllowedState.value = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        // Default on, once allowed; the switch remembers an "off".
        cameraOnState.value = cameraAllowedState.value && prefs.getBoolean("camera", true)
        if (!micAllowedState.value && !prefs.getBoolean("askedMic", false)) {
            prefs.edit().putBoolean("askedMic", true).apply()
            micPermission.launch(Manifest.permission.RECORD_AUDIO)
        }

        // Pocket mode follows the connection: service on while paired, off when not.
        lifecycleScope.launch {
            combine(relay.current, clickerMode) { target, bt -> target != null || bt }.collect { live ->
                val svc = Intent(this@MainActivity, PresentingService::class.java)
                if (live) {
                    if (Build.VERSION.SDK_INT >= 33 &&
                        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                    ) notifyPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                    startForegroundService(svc)
                    setPocketLock(true)
                } else {
                    stopService(svc)
                    setPocketLock(false)
                }
            }
        }
    }

    private fun enterClicker() {
        relay.disconnect()
        clickerMode.value = true
        getSharedPreferences("speaker", Context.MODE_PRIVATE).edit().putBoolean("clickerMode", true).apply()
        val needed = if (Build.VERSION.SDK_INT >= 31)
            arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE)
                .filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        else emptyList()
        if (needed.isEmpty()) clicker.start() else bluetoothPermission.launch(needed.toTypedArray())
    }

    private fun leaveClicker() {
        clicker.stop()
        clickerMode.value = false
        getSharedPreferences("speaker", Context.MODE_PRIVATE).edit().putBoolean("clickerMode", false).apply()
    }

    @android.annotation.SuppressLint("MissingPermission")
    private fun phoneName(): String? = runCatching {
        getSystemService(BluetoothManager::class.java)?.adapter?.name
    }.getOrNull()

    private fun setPocketLock(on: Boolean) {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        if (on) {
            if (pocketLock == null && pm.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
                pocketLock = pm.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "slideware:pocket")
                    .apply { setReferenceCounted(false) }
            }
            pocketLock?.takeIf { !it.isHeld }?.acquire(4 * 60 * 60 * 1000L)
        } else {
            pocketLock?.takeIf { it.isHeld }?.release()
        }
    }

    override fun onResume() {
        super.onResume()
        app.pointer.rotationDeg = displayRotationDeg()
        resumedState.value = true
        micAllowedState.value = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        cameraAllowedState.value = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (!cameraAllowedState.value) cameraOnState.value = false
        if (relay.current.value != null || clickerMode.value) setPocketLock(true)
        if (clickerMode.value) clicker.refreshComputers()
    }

    override fun onPause() {
        resumedState.value = false
        // Leaving the app must never strand a lit laser dot on the projector.
        app.pointer.release()
        // Only hold the proximity lock while the app is on screen.
        setPocketLock(false)
        super.onPause()
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        app.pointer.rotationDeg = displayRotationDeg()
    }

    /** The pointer's side-to-side axis follows the screen rotation. */
    @Suppress("DEPRECATION")
    private fun displayRotationDeg(): Int = when (windowManager.defaultDisplay.rotation) {
        android.view.Surface.ROTATION_90 -> 90
        android.view.Surface.ROTATION_180 -> 180
        android.view.Surface.ROTATION_270 -> 270
        else -> 0
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handlePairLink(intent)
    }

    /**
     * QR deep link from the deck's pairing card:
     *   slideware://pair?c=K7QM2P&u=<supabase url>&k=<publishable key>
     *   https://<PAIR_LINK_HOST>/pair/?c=…        (optional App Link, see pairing.properties)
     * u and k are the deck's own Supabase project; the app keeps them for sound pairing later.
     */
    private fun handlePairLink(intent: Intent?) {
        handlePairUri(intent?.data ?: return)
    }

    private fun setCameraOn(on: Boolean) {
        cameraOnState.value = on
        getSharedPreferences("speaker", Context.MODE_PRIVATE).edit().putBoolean("camera", on).apply()
    }

    /**
     * A pairing link, from a deep link or the in-app scanner:
     *   slideware://pair?c=K7QM2P&u=<supabase url>&k=<publishable key>&d=<webrtc offer>
     *   https://<PAIR_LINK_HOST>/pair/?c=…        (optional App Link, see pairing.properties)
     * u and k are the deck's own backend; the app keeps them for sound pairing later.
     * Anything else (another QR) is ignored.
     */
    private fun handlePairUri(data: Uri): Boolean {
        // Any deck's pairing page (https://<its domain>/pair/?c=…), from the in-app scanner or an App Link,
        // and the slideware:// deep link. The link only ever carries a room code, the room's public
        // backend and a direct-link offer, so accepting it from any domain is safe.
        val isPair = (data.scheme == "https" && data.path?.startsWith("/pair") == true && data.getQueryParameter("c") != null) ||
            (data.scheme == "slideware" && data.host == "pair")
        if (!isPair) return false
        val code = RelayClient.normalizeCode(data.getQueryParameter("c") ?: return false)
        if (code.length != 6) return false
        val prefs = getSharedPreferences("speaker", Context.MODE_PRIVATE).edit().putString("code", code)
        val u = data.getQueryParameter("u"); val k = data.getQueryParameter("k")
        if (u != null && k != null && u.startsWith("https://")) {
            RelayClient.SUPABASE_WS = u.replaceFirst("http", "ws"); RelayClient.SUPABASE_KEY = k
            prefs.putString("backendUrl", RelayClient.SUPABASE_WS).putString("backendKey", k)
        }
        prefs.apply()
        relay.pair(code)
        // The deck's QR may carry a WebRTC offer: answer it, and show the answer QR for
        // the laptop's webcam. The room joins regardless, so this only ever adds a path.
        data.getQueryParameter("d")?.takeIf { it.isNotBlank() }?.let { app.direct.answer(it) }
        tick()
        return true
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (!clickerActive) return super.onKeyDown(keyCode, event)
        if (event.repeatCount > 0) return true // a held key is one click, never a flood
        when (keyCode) {
            KeyEvent.KEYCODE_VOLUME_DOWN, KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_DPAD_RIGHT,
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_SPACE, KeyEvent.KEYCODE_MEDIA_NEXT,
            KeyEvent.KEYCODE_ENTER -> { app.next(); tick(); return true }
            KeyEvent.KEYCODE_VOLUME_UP, KeyEvent.KEYCODE_PAGE_UP, KeyEvent.KEYCODE_DPAD_LEFT,
            KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> { app.prev(); tick(); return true }
            KeyEvent.KEYCODE_B, KeyEvent.KEYCODE_PERIOD -> {
                if (clicker.active) clicker.blank() else relay.blank(!(relay.state.value?.blanked ?: false))
                tick(); return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    // Swallow the volume key-up too, so the system volume HUD never appears mid-talk.
    override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
        if (clickerActive && (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN || keyCode == KeyEvent.KEYCODE_VOLUME_UP)) return true
        return super.onKeyUp(keyCode, event)
    }

    private fun tick() {
        val v = if (Build.VERSION.SDK_INT >= 31) {
            (getSystemService(VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION") getSystemService(VIBRATOR_SERVICE) as Vibrator
        }
        v.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE))
    }
}
