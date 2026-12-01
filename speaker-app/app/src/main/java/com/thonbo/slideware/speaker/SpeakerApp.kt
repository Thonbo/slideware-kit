package com.thonbo.slideware.speaker

import android.app.Application

/** Holds the relay connection, the Bluetooth clicker and the air pointer, so they survive rotation and activity recreation. */
class SpeakerApp : Application() {
    val relay by lazy { RelayClient(deviceId()) }
    /** The direct (WebRTC) link; created on the main thread on first use. */
    val direct by lazy { DirectPeer(this).also { relay.attachDirect(it) } }
    val clicker by lazy { BluetoothClicker(this) }
    /** Hold "Point" to steer a laser dot on the deck with the gyroscope. */
    val pointer by lazy { AirPointer(this, relay) }

    /** Whichever link is live drives the deck: the Bluetooth clicker when it is on, else the relay. */
    fun next() = if (clicker.active) clicker.next() else relay.next()
    fun prev() = if (clicker.active) clicker.prev() else relay.prev()

    /** Random per install, never derived from the hardware: only lets a deck tell its own phone apart. */
    private fun deviceId(): String {
        val prefs = getSharedPreferences("speaker", MODE_PRIVATE)
        return prefs.getString("deviceId", null) ?: java.util.UUID.randomUUID().toString().also {
            prefs.edit().putString("deviceId", it).apply()
        }
    }
}
