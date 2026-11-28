package com.thonbo.slideware.speaker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.net.wifi.WifiManager
import android.os.IBinder
import android.os.PowerManager
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.VolumeProviderCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * Pocket mode: keeps the presenter link alive while the phone is in a pocket,
 * behind your back, or the screen has gone off.
 *
 *  - Foreground service + partial wake lock + Wi-Fi lock → Android does not
 *    freeze the app or drop the connection when the screen turns off.
 *  - MediaSession with a *remote* volume provider → the volume keys keep
 *    working with the screen off: down = next, up = back (the same mapping as
 *    in the app). With the screen off Android hands volume keys to the active
 *    media session instead of the system volume.
 *  - A persistent notification shows the slide and has Back / Next buttons.
 *
 * Runs exactly while the app is connected to a deck or the Bluetooth clicker
 * is on (started/stopped from MainActivity). Keys go to whichever is live.
 */
class PresentingService : Service() {
    private val app by lazy { application as SpeakerApp }
    private val relay by lazy { app.relay }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var wake: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private var session: MediaSessionCompat? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, "Presenting", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Keeps the deck link alive while you present"
                setShowBadge(false)
            }
        )
        startForeground(NOTIFICATION_ID, build("Connecting…", null))

        wake = (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "slideware:presenting")
            .apply { setReferenceCounted(false); acquire(4 * 60 * 60 * 1000L) } // a long talk, never forever
        @Suppress("DEPRECATION")
        wifi = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
            .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "slideware:presenting")
            .apply { setReferenceCounted(false); acquire() }

        session = MediaSessionCompat(this, "SlidewarePresenting").apply {
            // Remote volume: volume keys arrive here as onAdjustVolume instead of
            // changing the phone's media volume — also with the screen off.
            setPlaybackToRemote(object : VolumeProviderCompat(VOLUME_CONTROL_RELATIVE, 2, 1) {
                override fun onAdjustVolume(direction: Int) {
                    when {
                        direction < 0 -> app.next()
                        direction > 0 -> app.prev()
                    }
                }
            })
            setPlaybackState(
                PlaybackStateCompat.Builder()
                    .setState(PlaybackStateCompat.STATE_PLAYING, 0, 1f)
                    .setActions(PlaybackStateCompat.ACTION_SKIP_TO_NEXT or PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS)
                    .build()
            )
            // Headset / Bluetooth media buttons: next / previous track = next / back.
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onSkipToNext() = app.next()
                override fun onSkipToPrevious() = app.prev()
            })
            isActive = true
        }

        scope.launch {
            combine(relay.state, relay.meta, app.clicker.state) { s, m, c -> Triple(s, m, c) }.collect { (s, m, c) ->
                if (app.clicker.active) {
                    val title = (c as? BluetoothClicker.State.Connected)?.let { "Bluetooth clicker · ${it.name}" }
                        ?: "Bluetooth clicker · not connected"
                    nm.notify(NOTIFICATION_ID, build(title, null))
                    return@collect
                }
                val label = s?.let { m?.at(it.displayIndex)?.label }
                val title = s?.let { "Slide ${it.displayIndex + 1} / ${it.total}" } ?: "Connected"
                nm.notify(NOTIFICATION_ID, build(title, label))
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_NEXT -> app.next()
            ACTION_PREV -> app.prev()
        }
        return START_STICKY
    }

    private fun build(title: String, text: String?): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        fun action(a: String, req: Int) = PendingIntent.getService(
            this, req, Intent(this, PresentingService::class.java).setAction(a), PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(text ?: "Presenting — volume keys: down = next, up = back")
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_media_previous, "Back", action(ACTION_PREV, 1))
            .addAction(android.R.drawable.ic_media_next, "Next", action(ACTION_NEXT, 2))
            .build()
    }

    override fun onDestroy() {
        scope.cancel()
        session?.run { isActive = false; release() }
        wake?.takeIf { it.isHeld }?.release()
        wifi?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "presenting"
        private const val NOTIFICATION_ID = 7
        private const val ACTION_NEXT = "com.thonbo.slideware.speaker.NEXT"
        private const val ACTION_PREV = "com.thonbo.slideware.speaker.PREV"
    }
}
