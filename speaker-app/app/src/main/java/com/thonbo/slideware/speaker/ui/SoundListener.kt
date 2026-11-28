package com.thonbo.slideware.speaker.ui

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import com.thonbo.slideware.speaker.MicCapture

private const val RATE = 48_000

/**
 * Sound pairing decoder — invisible. While composed it records the microphone
 * (MicCapture: 48 kHz, unprocessed source, full band — the WebView's own mic
 * stream is band-limited to ~8 kHz and can't hear the "Silent" chirp) and feeds
 * assets/listen.html, which runs ggwave (the codec the deck plays with) and
 * reports a decoded `SLW:<CODE>`. Leaving composition releases the microphone.
 *
 * The connect screen composes this from launch, so pairing is hands-free: open
 * the app near the laptop while the deck's pairing card loops its chirp.
 * The caller must hold RECORD_AUDIO.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun SoundDecoder(onCode: (String) -> Unit, onStatus: (String) -> Unit) {
    val main = remember { Handler(Looper.getMainLooper()) }
    val webRef = remember { arrayOfNulls<WebView>(1) }
    val capture = remember { MicCapture(RATE) }
    val codeCb by rememberUpdatedState(onCode)
    val statusCb by rememberUpdatedState(onStatus)

    AndroidView(
        modifier = Modifier.size(1.dp).alpha(0f),
        factory = { ctx ->
            val loader = WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(ctx))
                .build()
            WebView(ctx).apply {
                // Invisible worker: a WebView paints white by default.
                setBackgroundColor(android.graphics.Color.TRANSPARENT)
                alpha = 0f
                settings.javaScriptEnabled = true
                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                        loader.shouldInterceptRequest(request.url)

                    override fun onPageFinished(view: WebView, url: String) {
                        view.evaluateJavascript("window.startNative($RATE)", null)
                        capture.start { b64 -> main.post { view.evaluateJavascript("window.feed('$b64')", null) } }
                    }
                }
                addJavascriptInterface(object {
                    @JavascriptInterface fun onCode(code: String) = main.post { codeCb(code) }
                    @JavascriptInterface fun onStatus(s: String) = main.post { statusCb(s) }
                }, "Android")
                loadUrl("https://appassets.androidplatform.net/assets/listen.html")
                webRef[0] = this
            }
        },
    )

    DisposableEffect(Unit) {
        onDispose {
            capture.stop()
            webRef[0]?.destroy()
            webRef[0] = null
        }
    }
}

/**
 * The connect screen's sound-pairing pill: a pulsing "Listening for the deck…"
 * while the decoder runs, or a button that asks for the microphone.
 */
@Composable
fun ListeningPill(listening: Boolean, needsPermission: Boolean, error: String?, onEnable: () -> Unit) {
    val pulse = rememberInfiniteTransition(label = "pulse")
    val a by pulse.animateFloat(0.35f, 1f, infiniteRepeatable(tween(750), RepeatMode.Reverse), label = "a")
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(Palette.Raised)
            .then(if (needsPermission) Modifier.clickable(onClick = onEnable) else Modifier)
            .padding(horizontal = 14.dp, vertical = 9.dp),
    ) {
        Spacer(
            Modifier.size(8.dp).clip(CircleShape)
                .alpha(if (listening) a else 1f)
                .background(
                    when {
                        error != null -> Palette.Over
                        listening -> Palette.Accent
                        else -> Palette.Muted
                    }
                )
        )
        Spacer(Modifier.width(10.dp))
        Text(
            when {
                needsPermission -> "♪ Pair by sound — allow microphone"
                error != null -> "Microphone unavailable"
                listening -> "♪ Listening for the deck…"
                else -> "♪ Starting…"
            },
            color = if (needsPermission) Palette.Text else Palette.Secondary,
            fontSize = 14.sp,
        )
    }
}
