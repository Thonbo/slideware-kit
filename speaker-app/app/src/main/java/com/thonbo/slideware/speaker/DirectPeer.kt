package com.thonbo.slideware.speaker

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject

/**
 * The phone's side of the direct link: a WebRTC data channel to the deck with no
 * server in the middle (see packages/slideware/src/engine/direct-link.ts).
 *
 * The deck's pairing QR carries its offer (`d=`). We answer in a hidden WebView
 * (assets/direct.html, which uses the engine's own codec), and show the answer as a
 * QR for the laptop's webcam to read. Once open, the channel carries the same
 * messages as the room; RelayClient sends over both and the deck drops duplicates.
 *
 * Lives in the Application, not the Activity, so it survives the screen turning off.
 */
class DirectPeer(context: Context) {
    enum class Status { Off, Answering, ShowAnswer, Open, Closed }

    val status = MutableStateFlow(Status.Off)
    /** The answer QR's text while the phone should show it. */
    val answer = MutableStateFlow<String?>(null)
    /** Messages from the deck, and open/close, for RelayClient. */
    var onMessage: ((String) -> Unit)? = null
    var onOpenChanged: ((Boolean) -> Unit)? = null
    /** Tells the deck (over the room) that the answer QR is up, or was skipped. */
    var onPhase: ((String) -> Unit)? = null
    /** The answer is made. RelayClient sends it through the room when it can, else showAnswer(). */
    var onAnswerReady: ((String) -> Unit)? = null

    /** Put the answer QR on screen for the laptop's webcam (no room to send it through). */
    fun showAnswer(token: String) {
        if (isOpen) return
        log("answer shown for the webcam")
        answer.value = token
        status.value = Status.ShowAnswer
        onPhase?.invoke("showing")
    }

    private val main = Handler(Looper.getMainLooper())
    private val connectivity = context.applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager

    /** False when the phone has no working internet at all (no room possible): show the code at once. */
    fun hasInternet(): Boolean {
        val caps = connectivity.getNetworkCapabilities(connectivity.activeNetwork) ?: return false
        return caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }
    @SuppressLint("SetJavaScriptEnabled")
    private val web: WebView = WebView(context.applicationContext).apply {
        settings.javaScriptEnabled = true
        settings.allowFileAccess = false
        webViewClient = WebViewClient()
        addJavascriptInterface(Bridge(), "Android")
        loadUrl("file:///android_asset/direct.html")
    }
    private var pageReady = false
    private var queued: String? = null

    init {
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                queued?.let { js(it) }
                queued = null
            }
        }
    }

    /** The offer being answered, so the same offer by QR and by room is answered once. */
    private var lastOffer: String? = null
    /** True when the offer came through the room: the answer goes back the same way, never as a QR. */
    @Volatile var roomOnly = false
        private set

    /** Answer the deck's offer token (from the QR, or through the room). */
    fun answer(offer: String, viaRoom: Boolean = false) {
        if (offer == lastOffer && (isOpen || status.value == Status.Answering || status.value == Status.ShowAnswer)) return
        if (viaRoom && isOpen) return
        lastOffer = offer
        roomOnly = viaRoom
        log("answer offer ${offer.length} chars${if (viaRoom) " (via room)" else ""}")
        status.value = Status.Answering
        answer.value = null
        val call = "window.answer(${JSONObject.quote(offer)})"
        if (pageReady) js(call) else queued = call
    }

    /** True if the message went out over the open channel. */
    @Volatile var isOpen = false
        private set

    fun send(text: String) {
        if (!isOpen) return
        main.post { web.evaluateJavascript("window.send(${JSONObject.quote(text)})", null) }
    }

    /** The presenter dismissed the answer QR without the webcam reading it. */
    fun skip() {
        onPhase?.invoke("skipped")
        answer.value = null
        if (!isOpen) close()
    }

    fun close() {
        js("window.closeLink && window.closeLink()")
        setOpen(false)
        answer.value = null
        status.value = Status.Off
    }

    private fun js(code: String) = main.post { web.evaluateJavascript(code, null) }

    private fun setOpen(open: Boolean) {
        if (isOpen == open) return
        isOpen = open
        onOpenChanged?.invoke(open)
    }

    private inner class Bridge {
        @JavascriptInterface fun onAnswer(token: String) {
            log("answer ready ${token.length} chars")
            onAnswerReady?.invoke(token) ?: showAnswer(token)
        }
        @JavascriptInterface fun onOpen() {
            log("direct channel open")
            answer.value = null
            status.value = Status.Open
            setOpen(true)
        }
        @JavascriptInterface fun onClose() {
            log("direct channel closed")
            status.value = Status.Closed
            setOpen(false)
        }
        @JavascriptInterface fun onMessage(text: String) { onMessage?.invoke(text) }
        @JavascriptInterface fun onError(e: String) {
            log("direct error $e")
            answer.value = null
            status.value = Status.Closed
        }
    }

    private fun log(m: String) { Log.i("SlidewareRelay", "direct: $m") }
}
