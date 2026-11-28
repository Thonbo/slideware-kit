package com.thonbo.slideware.speaker

import android.annotation.SuppressLint
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHidDevice
import android.bluetooth.BluetoothHidDeviceAppSdpSettings
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.util.concurrent.Executors

/**
 * Bluetooth clicker: the phone becomes a Bluetooth keyboard for the laptop.
 *
 * No network, no relay, no deck code — it works with any deck, Keynote and
 * PowerPoint included. It carries no notes; it only presses keys:
 *   Next  = Page Down    Back = Page Up    Blank = B
 * (the keys every presenter remote sends, and the keys Slideware, Keynote,
 * PowerPoint and Google Slides all understand).
 *
 * Android's HID Device profile (API 28+) does the work. Pair once from the
 * laptop's Bluetooth settings while the phone is discoverable; after that the
 * phone reconnects to the remembered computer by itself.
 *
 * All Bluetooth calls need BLUETOOTH_CONNECT (granted by the activity first).
 */
@SuppressLint("MissingPermission")
class BluetoothClicker(private val context: Context) {
    sealed class State {
        object Off : State()
        object Unsupported : State()
        object BluetoothOff : State()
        object Starting : State()
        /** Registered as a keyboard, no computer connected. */
        object Ready : State()
        data class Connecting(val name: String) : State()
        data class Connected(val name: String) : State()
        data class Failed(val reason: String) : State()
    }

    data class Computer(val address: String, val name: String)

    private val _state = MutableStateFlow<State>(State.Off)
    val state: StateFlow<State> = _state
    /** Computers this phone is paired with — the ones it can be a keyboard for. */
    val computers = MutableStateFlow<List<Computer>>(emptyList())

    private val main = Handler(Looper.getMainLooper())
    private val executor = Executors.newSingleThreadExecutor()
    private val adapter get() = context.getSystemService(BluetoothManager::class.java)?.adapter
    private val prefs = context.getSharedPreferences("speaker", Context.MODE_PRIVATE)
    private var hid: BluetoothHidDevice? = null
    private var host: BluetoothDevice? = null
    private var wanted = false

    val active get() = wanted

    fun start() {
        wanted = true
        val a = adapter
        if (a == null) { _state.value = State.Unsupported; return }
        if (!a.isEnabled) { _state.value = State.BluetoothOff; return }
        refreshComputers()
        if (hid != null) { _state.value = currentState(); return }
        _state.value = State.Starting
        val ok = a.getProfileProxy(context, object : BluetoothProfile.ServiceListener {
            override fun onServiceConnected(profile: Int, proxy: BluetoothProfile) {
                hid = proxy as BluetoothHidDevice
                if (!wanted) { release(); return }
                val registered = hid?.registerApp(SDP, null, null, executor, callback) ?: false
                if (!registered) post(State.Failed("This phone would not register as a keyboard"))
            }
            override fun onServiceDisconnected(profile: Int) {
                hid = null
                if (wanted) post(State.Failed("Bluetooth stopped"))
            }
        }, BluetoothProfile.HID_DEVICE)
        if (!ok) _state.value = State.Unsupported
    }

    fun stop() {
        wanted = false
        release()
        _state.value = State.Off
    }

    private fun release() {
        hid?.let { h ->
            host?.let { runCatching { h.disconnect(it) } }
            runCatching { h.unregisterApp() }
            adapter?.closeProfileProxy(BluetoothProfile.HID_DEVICE, h)
        }
        hid = null
        host = null
    }

    /** Connect to a computer the phone is already paired with. */
    fun connect(address: String) {
        val h = hid ?: return
        val device = adapter?.getRemoteDevice(address) ?: return
        prefs.edit().putString("btHost", address).apply()
        _state.value = State.Connecting(device.name ?: "computer")
        if (!h.connect(device)) _state.value = State.Failed("Could not reach ${device.name ?: "the computer"}")
    }

    fun disconnect() {
        prefs.edit().remove("btHost").apply()
        host?.let { hid?.disconnect(it) }
    }

    fun refreshComputers() {
        computers.value = adapter?.bondedDevices.orEmpty()
            .filter(::isComputer)
            .map { Computer(it.address, it.name ?: it.address) }
            .sortedBy { it.name.lowercase() }
    }

    fun next() = press(KEY_PAGE_DOWN)
    fun prev() = press(KEY_PAGE_UP)
    fun blank() = press(KEY_B)

    /** Key down then key up, so a press is exactly one click on the laptop. */
    private fun press(key: Byte) {
        val h = hid ?: return
        val d = host ?: return
        executor.execute {
            h.sendReport(d, REPORT_ID, byteArrayOf(0, 0, key, 0, 0, 0, 0, 0))
            h.sendReport(d, REPORT_ID, ByteArray(8))
        }
    }

    private val callback = object : BluetoothHidDevice.Callback() {
        override fun onAppStatusChanged(pluggedDevice: BluetoothDevice?, registered: Boolean) {
            log("app registered=$registered plugged=${pluggedDevice?.name}")
            if (!registered) { if (wanted) post(State.Failed("Keyboard mode was switched off")); return }
            post(State.Ready)
            // Reconnect to the last computer. pluggedDevice is no guide: Android reports
            // whatever HID device it saw last (earbuds included), so always try the host.
            val remembered = prefs.getString("btHost", null)
            if (remembered != null && host == null &&
                adapter?.bondedDevices.orEmpty().any { it.address == remembered }
            ) main.post { connect(remembered) }
        }

        override fun onConnectionStateChanged(device: BluetoothDevice, state: Int) {
            log("connection ${device.name} → $state")
            // Only a computer may use the phone as its keyboard. Android also lets other
            // HID-capable gear in (earbuds reconnect on their own) — send those away.
            if (!isComputer(device)) {
                if (state == BluetoothProfile.STATE_CONNECTED || state == BluetoothProfile.STATE_CONNECTING) {
                    log("not a computer, disconnecting ${device.name}")
                    hid?.disconnect(device)
                }
                return
            }
            when (state) {
                BluetoothProfile.STATE_CONNECTED -> {
                    host = device
                    prefs.edit().putString("btHost", device.address).apply()
                    main.post { refreshComputers() }
                    post(State.Connected(device.name ?: "computer"))
                }
                BluetoothProfile.STATE_CONNECTING -> post(State.Connecting(device.name ?: "computer"))
                BluetoothProfile.STATE_DISCONNECTED -> {
                    if (host?.address == device.address) host = null
                    if (hid != null && wanted) post(State.Ready)
                }
            }
        }

        // The laptop may ask for the current report; answer with "no keys down".
        override fun onGetReport(device: BluetoothDevice, type: Byte, id: Byte, bufferSize: Int) {
            hid?.replyReport(device, type, id, ByteArray(8))
        }
    }

    private fun isComputer(d: BluetoothDevice) =
        d.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.COMPUTER

        private fun currentState(): State =
        host?.let { State.Connected(it.name ?: "computer") } ?: State.Ready

    private fun post(s: State) = main.post { if (wanted || s is State.Off) _state.value = s }

    private fun log(m: String) { Log.i("SlidewareClicker", m) }

    companion object {
        private const val REPORT_ID = 1
        private const val KEY_PAGE_UP: Byte = 0x4B
        private const val KEY_PAGE_DOWN: Byte = 0x4E
        private const val KEY_B: Byte = 0x05

        /** A plain boot keyboard: modifiers byte, reserved byte, six key slots. */
        private val DESCRIPTOR = byteArrayOf(
            0x05, 0x01,                   // Usage Page (Generic Desktop)
            0x09, 0x06,                   // Usage (Keyboard)
            0xA1.toByte(), 0x01,          // Collection (Application)
            0x85.toByte(), REPORT_ID.toByte(), //   Report ID
            0x05, 0x07,                   //   Usage Page (Key Codes)
            0x19, 0xE0.toByte(),          //   Usage Minimum (Left Control)
            0x29, 0xE7.toByte(),          //   Usage Maximum (Right GUI)
            0x15, 0x00,                   //   Logical Minimum (0)
            0x25, 0x01,                   //   Logical Maximum (1)
            0x75, 0x01,                   //   Report Size (1)
            0x95.toByte(), 0x08,          //   Report Count (8)
            0x81.toByte(), 0x02,          //   Input (Data, Variable, Absolute) — modifiers
            0x95.toByte(), 0x01,          //   Report Count (1)
            0x75, 0x08,                   //   Report Size (8)
            0x81.toByte(), 0x01,          //   Input (Constant) — reserved
            0x95.toByte(), 0x06,          //   Report Count (6)
            0x75, 0x08,                   //   Report Size (8)
            0x15, 0x00,                   //   Logical Minimum (0)
            0x25, 0x65,                   //   Logical Maximum (101)
            0x05, 0x07,                   //   Usage Page (Key Codes)
            0x19, 0x00,                   //   Usage Minimum (0)
            0x29, 0x65,                   //   Usage Maximum (101)
            0x81.toByte(), 0x00,          //   Input (Data, Array) — keys
            0xC0.toByte(),                // End Collection
        )

        private val SDP = BluetoothHidDeviceAppSdpSettings(
            "Slideware Clicker",
            "Presenter remote: Page Down, Page Up, B",
            "Slideware",
            BluetoothHidDevice.SUBCLASS1_KEYBOARD,
            DESCRIPTOR,
        )
    }
}
