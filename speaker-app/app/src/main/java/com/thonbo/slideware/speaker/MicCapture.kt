package com.thonbo.slideware.speaker

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Base64
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Full-band microphone capture for sound pairing.
 *
 * Android's WebView microphone stream is band-limited (~8 kHz on the phones we
 * tested), which silences the near-ultrasound "Silent" chirp entirely. So the
 * app records itself: 48 kHz float, UNPROCESSED source (no AGC, noise
 * suppression or filtering) where the device supports it, MIC otherwise — and
 * hands ~85 ms chunks to the decoder page as base64 float32.
 */
class MicCapture(private val rate: Int) {
    @Volatile private var running = false
    private var thread: Thread? = null

    @SuppressLint("MissingPermission") // the caller only starts us after RECORD_AUDIO is granted
    fun start(onChunk: (String) -> Unit) {
        if (running) return
        running = true
        thread = Thread {
            val minBytes = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)
            val rec = sources().firstNotNullOfOrNull { src ->
                runCatching {
                    AudioRecord(src, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT, maxOf(minBytes, CHUNK * 4 * 4))
                        .takeIf { it.state == AudioRecord.STATE_INITIALIZED }
                        ?.also { Log.i("Slideware", "sound pairing: mic source=$src rate=$rate") }
                }.getOrNull()
            } ?: run { running = false; return@Thread }
            val buf = FloatArray(CHUNK)
            val bytes = ByteBuffer.allocate(CHUNK * 4).order(ByteOrder.LITTLE_ENDIAN)
            rec.startRecording()
            try {
                while (running) {
                    val n = rec.read(buf, 0, CHUNK, AudioRecord.READ_BLOCKING)
                    if (n <= 0) continue
                    bytes.clear()
                    for (i in 0 until n) bytes.putFloat(buf[i])
                    onChunk(Base64.encodeToString(bytes.array(), 0, n * 4, Base64.NO_WRAP))
                }
            } finally {
                rec.stop()
                rec.release()
            }
        }.apply { name = "slideware-mic"; start() }
    }

    fun stop() {
        running = false
        thread?.join(500)
        thread = null
    }

    private fun sources() = listOf(
        MediaRecorder.AudioSource.UNPROCESSED,
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        MediaRecorder.AudioSource.MIC,
    )

    companion object { const val CHUNK = 4096 }
}
