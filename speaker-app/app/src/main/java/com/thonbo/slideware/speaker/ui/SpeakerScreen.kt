package com.thonbo.slideware.speaker.ui

import androidx.activity.compose.BackHandler

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.DisposableEffect
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thonbo.slideware.speaker.AirPointer
import com.thonbo.slideware.speaker.DeckMeta
import com.thonbo.slideware.speaker.PointerEngine
import com.thonbo.slideware.speaker.DeckState
import com.thonbo.slideware.speaker.RelayClient
import com.thonbo.slideware.speaker.SlideInfo
import com.thonbo.slideware.speaker.formatElapsed
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * The speaker screen. Priorities, top to bottom, are what a presenter glances
 * for: where am I and how am I doing on time → what do I say → what is next →
 * the big Next button under the thumb.
 *
 * Portrait: stacked. Landscape / tablet: notes left, next + controls right.
 */
@Composable
fun SpeakerScreen(relay: RelayClient, pointer: AirPointer?, onHaptic: () -> Unit, onLeave: () -> Unit) {
    val status by relay.status.collectAsState()
    val state by relay.state.collectAsState()
    val meta by relay.meta.collectAsState()
    val isRoom = relay.current.collectAsState().value is RelayClient.Target.Room
    var showList by remember { mutableStateOf(false) }
    var showTuning by remember { mutableStateOf(false) }

    // 4 Hz clock for the timers; cheap, and the numbers are derived, never counted.
    var now by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(250) } }

    // Time on the current slide, measured here (the deck does not publish it).
    var slideEnteredAt by remember { mutableStateOf(System.currentTimeMillis()) }
    val index = state?.displayIndex ?: 0
    LaunchedEffect(index) { slideEnteredAt = System.currentTimeMillis() }

    val current = meta?.at(index)
    val upcoming = meta?.at(index + 1)
    val total = state?.total ?: ((meta?.slides?.size ?: 1) - 1)

    val goNext: () -> Unit = { relay.next(); onHaptic() }
    val goPrev: () -> Unit = { relay.prev(); onHaptic() }

    Box(Modifier.fillMaxSize().background(Palette.Bg)) {
        BoxWithConstraints(Modifier.fillMaxSize().padding(16.dp)) {
            val wide = maxWidth > maxHeight && maxWidth > 600.dp
            Column(Modifier.fillMaxSize()) {
                TopBar(status, state, index, total, now, current, slideEnteredAt, isRoom, onLeave,
                    onTimer = { cmd -> relay.timer(cmd); onHaptic() })
                Spacer(Modifier.height(12.dp))
                if (wide) {
                    Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        NotesOrDial(current, pointer, onHaptic, { showTuning = true }, Modifier.weight(1.4f).fillMaxHeight())
                        Column(Modifier.weight(1f).fillMaxHeight()) {
                            NextCard(upcoming, Modifier.fillMaxWidth())
                            Spacer(Modifier.weight(1f))
                            Controls(relay, state, onHaptic, onList = { showList = true }, pointer = pointer)
                            Spacer(Modifier.height(12.dp))
                            NavButtons(goPrev, goNext, Modifier.height(120.dp))
                        }
                    }
                } else {
                    NotesOrDial(current, pointer, onHaptic, { showTuning = true }, Modifier.weight(1f).fillMaxWidth())
                    Spacer(Modifier.height(12.dp))
                    NextCard(upcoming, Modifier.fillMaxWidth())
                    Spacer(Modifier.height(12.dp))
                    Controls(relay, state, onHaptic, onList = { showList = true }, pointer = pointer)
                    Spacer(Modifier.height(12.dp))
                    NavButtons(goPrev, goNext, Modifier.height(132.dp))
                }
            }
        }

        if (state?.blanked == true) {
            Text(
                "SCREEN BLANKED",
                color = Color.Black,
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp,
                letterSpacing = 2.sp,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 4.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(Palette.Warn)
                    .padding(horizontal = 10.dp, vertical = 3.dp),
            )
        }

        if (showTuning && pointer != null) {
            PointerTuning(pointer, onClose = { showTuning = false })
        }

        if (showList && meta != null) {
            SlideList(meta!!, index, onPick = { relay.goTo(it); onHaptic(); showList = false }, onClose = { showList = false })
        }
    }
}

@Composable
private fun TopBar(
    status: RelayClient.Status,
    state: DeckState?,
    index: Int,
    total: Int,
    now: Long,
    current: SlideInfo?,
    slideEnteredAt: Long,
    isRoom: Boolean,
    onLeave: () -> Unit,
    onTimer: (String) -> Unit,
) {
    val dot = when (status) {
        RelayClient.Status.Connected -> Palette.Ok
        RelayClient.Status.NoDeck, RelayClient.Status.Connecting -> Palette.Warn
        else -> Palette.Over
    }
    val statusText = when (status) {
        RelayClient.Status.Connected -> null
        RelayClient.Status.NoDeck -> if (isRoom) "Paired — waiting for the deck…" else "Relay up — deck not open?"
        RelayClient.Status.Connecting -> "Connecting…"
        else -> "Disconnected"
    }
    val onSlideMs = now - slideEnteredAt
    val budgetMs = (current?.durationSec ?: 0) * 1000L
    val slideColor = when {
        budgetMs == 0L -> Palette.Secondary
        onSlideMs > budgetMs * 1.5 -> Palette.Over
        onSlideMs > budgetMs -> Palette.Warn
        else -> Palette.Secondary
    }

    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(dot))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                if (state == null) "— / —" else "${index + 1} / $total", // same numbering as the deck's own counter (cover = 1)
                color = Palette.Text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false,
            )
            Text(
                statusText ?: (current?.chapter ?: ""),
                color = if (statusText != null) Palette.Warn else Palette.Muted,
                fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            // Timer controls: bare icons on the timer's own line (no button shape), full-size touch targets.
            Row(verticalAlignment = Alignment.CenterVertically) {
                val running = state?.running == true
                BareIcon(if (running) Icons.Filled.Pause else Icons.Filled.PlayArrow, if (running) "Pause timer" else "Start timer") {
                    onTimer(if (running) "pause" else "start")
                }
                BareIcon(Icons.Filled.Refresh, "Reset timer") { onTimer("reset") }
                Spacer(Modifier.width(4.dp))
                Text(
                    state?.let { formatElapsed(it.elapsedMs(now)) } ?: "--:--",
                    color = if (state?.running == true) Palette.Text else Palette.Muted,
                    fontSize = 30.sp, fontWeight = FontWeight.Medium,
                )
            }
            Text(
                "slide ${formatElapsed(onSlideMs)}" + (current?.durationSec?.let { " / ~${formatElapsed(it * 1000L)}" } ?: "") +
                    "  ·  " + SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date(now)),
                color = slideColor, fontSize = 13.sp, maxLines = 1, softWrap = false,
            )
        }
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier.size(44.dp).clip(CircleShape).background(Palette.Raised).clickable(onClick = onLeave),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Filled.Close, "Disconnect", tint = Palette.Secondary, modifier = Modifier.size(20.dp)) }
    }
}

/** Renders the house note format: **title**, • bullets, “quoted line”, ~time. */
@Composable
private fun NotesPanel(slide: SlideInfo?, modifier: Modifier) {
    val scroll = rememberScrollState()
    LaunchedEffect(slide?.id) { scroll.scrollTo(0) }
    Column(
        modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Palette.Surface)
            .padding(20.dp)
            .verticalScroll(scroll),
    ) {
        Text(
            slide?.label ?: "Waiting for the deck…",
            color = Palette.Secondary, fontSize = 14.sp, letterSpacing = 1.sp,
            fontWeight = FontWeight.SemiBold,
        )
        Spacer(Modifier.height(10.dp))
        val notes = slide?.notes?.trim().orEmpty()
        if (notes.isEmpty()) {
            Text("No notes for this slide.", color = Palette.Muted, fontSize = 20.sp)
        } else {
            notes.split("\n").forEach { raw ->
                val line = raw.trim()
                when {
                    line.isEmpty() -> Spacer(Modifier.height(10.dp))
                    line.startsWith("**") && line.endsWith("**") && line.length > 4 ->
                        Text(line.removeSurrounding("**"), color = Palette.Text, fontSize = 28.sp, fontWeight = FontWeight.Bold, lineHeight = 32.sp)
                    line.startsWith("•") || line.startsWith("- ") ->
                        Row(Modifier.padding(vertical = 3.dp)) {
                            Text("•", color = Palette.Accent, fontSize = 24.sp, modifier = Modifier.width(22.dp))
                            Text(inline(line.removePrefix("•").removePrefix("- ").trim()), color = Palette.Text, fontSize = 24.sp, lineHeight = 30.sp)
                        }
                    line.startsWith("“") || line.startsWith("\"") ->
                        Text(line, color = Palette.Accent, fontSize = 22.sp, fontStyle = FontStyle.Italic, lineHeight = 28.sp)
                    line.startsWith("~") ->
                        Text(line, color = Palette.Muted, fontSize = 16.sp)
                    else -> Text(inline(line), color = Palette.Text, fontSize = 22.sp, lineHeight = 28.sp)
                }
            }
        }
    }
}

/** **bold** inside a line. */
private fun inline(text: String): AnnotatedString = buildAnnotatedString {
    val parts = text.split("**")
    parts.forEachIndexed { i, p ->
        if (i % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(p) } else append(p)
    }
}

@Composable
private fun NextCard(next: SlideInfo?, modifier: Modifier) {
    Row(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Palette.Raised)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("NEXT", color = Palette.Muted, fontSize = 12.sp, letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.width(14.dp))
        Text(
            next?.label ?: "End of deck",
            color = if (next == null) Palette.Muted else Palette.Text,
            fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        next?.chapter?.let { Text(it, color = Palette.Muted, fontSize = 13.sp, maxLines = 1) }
    }
}

@Composable
private fun Controls(relay: RelayClient, state: DeckState?, onHaptic: () -> Unit, onList: () -> Unit, pointer: AirPointer?) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        Spacer(Modifier.weight(1f, fill = true))
        val blanked = state?.blanked == true
        IconChip(if (blanked) Icons.Filled.Visibility else Icons.Filled.VisibilityOff, if (blanked) "Show" else "Blank") {
            relay.blank(!blanked); onHaptic()
        }
        IconChip(Icons.Filled.List, "All", onList)
        if (pointer != null) {
            // The laser switch: on brings the power dial up over the notes, off puts the pointer away.
            val on by pointer.pointing.collectAsState()
            Row(
                Modifier.clip(RoundedCornerShape(12.dp))
                    .background(if (on) Laser else Palette.Raised)
                    .clickable { if (on) pointer.release() else { pointer.setPower(0f); pointer.press() }; onHaptic() } // every switch-on starts at 0
                    .padding(horizontal = 8.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(if (on) Color.White else Laser))
                Spacer(Modifier.width(5.dp))
                Text("Laser", color = if (on) Color.White else Palette.Text, fontSize = 13.sp, maxLines = 1, softWrap = false)
            }
        }
    }
}

/**
 * The speaker notes, or, while the laser is on, the power dial over them.
 *
 * The laser switch (in the controls row) turns pointing on; each time it goes
 * on the dot starts in the middle of the screen, so off and on again is also
 * how you re-centre. The dial sets the saber's power, live: at its zero end it
 * is the classic laser dot; turn it up and the blade ignites and burns harder
 * (sound on the phone, cut, sparks and, near the top, fire on the deck). The
 * app always starts with the dial at zero.
 */
@Composable
private fun NotesOrDial(current: SlideInfo?, pointer: AirPointer?, onHaptic: () -> Unit, onTuning: () -> Unit, modifier: Modifier) {
    val on = pointer?.pointing?.collectAsState()?.value == true
    Box(modifier) {
        NotesPanel(current, Modifier.fillMaxSize())
        if (on && pointer != null) DialPanel(pointer, onHaptic, onTuning, Modifier.fillMaxSize())
    }
}

@Composable
private fun DialPanel(pointer: AirPointer, onHaptic: () -> Unit, onTuning: () -> Unit, modifier: Modifier) {
    val s by pointer.settings.collectAsState()
    // Never leave the pointer lit behind a closed screen.
    DisposableEffect(pointer) { onDispose { pointer.release() } }
    // The way out: Back turns the laser off (as does tapping the Laser chip again).
    BackHandler { pointer.release(); onHaptic() }
    Column(
        modifier.clip(RoundedCornerShape(20.dp))
            .background(Color(0xFF393939)).padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("LASER", color = Laser, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                letterSpacing = 2.sp, modifier = Modifier.weight(1f))
            BareIcon(Icons.Filled.Tune, "Tune the laser", onClick = onTuning)
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            val side = minOf(maxWidth, maxHeight) * 0.92f
            PowerDial(
                value = s.power, lit = true,
                onChange = { pointer.setPower(it) },
                onTick = onHaptic,
                modifier = Modifier.size(side),
            )
        }
        Text("Laser power ${(s.power * 100).toInt()}%",
            color = Color(0xFFEFEFEF), fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
    }
}

private val Laser = Color(0xFFFF2A2A)
private val LaserDeep = Color(0xFF3A1414)

/** Live tuning for the air pointer; every change applies at once and is remembered. */
@Composable
private fun PointerTuning(pointer: AirPointer, onClose: () -> Unit) {
    val s by pointer.settings.collectAsState()
    val set: (PointerEngine.Settings) -> Unit = { pointer.update(it) }
    Column(
        Modifier.fillMaxSize().background(Palette.Bg.copy(alpha = 0.97f)).padding(16.dp).verticalScroll(rememberScrollState()),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Laser pointer", color = Palette.Text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            IconChip(Icons.Filled.Refresh, "Defaults") { pointer.reset() }
            Spacer(Modifier.width(8.dp))
            IconChip(Icons.Filled.Close, "Close", onClose)
        }
        Spacer(Modifier.height(8.dp))
        TuneSlider("Sensitivity", "${s.degPerWidth.toInt()}°", "Wrist turn to cross the whole screen. Lower = faster dot.",
            s.degPerWidth, 8f..60f) { set(s.copy(degPerWidth = it)) }
        TuneSlider("Acceleration", String.format(Locale.US, "%.1f×", s.accel), "Extra reach for quick flicks. 0 = always the same speed.",
            s.accel, 0f..3f) { set(s.copy(accel = it)) }
        TuneSlider("Smoothing", "${(s.smoothing * 100).toInt()}%", "Hides hand tremor. Too high feels like a rubber band.",
            s.smoothing, 0f..1f) { set(s.copy(smoothing = it)) }
        TuneSlider("Dead zone", String.format(Locale.US, "%.1f°/s", s.deadZone), "Slower turns are ignored, so a resting hand keeps the dot still.",
            s.deadZone, 0f..6f) { set(s.copy(deadZone = it)) }
        TuneSlider("Trail", "${s.trailMs} ms", "Laser: how long the trail lingers on the deck.",
            s.trailMs.toFloat(), 0f..1200f) { set(s.copy(trailMs = it.toInt())) }
        run {
            TuneSlider("Afterglow", String.format(Locale.US, "%.1f s", s.burnMs / 1000f), "How long the mark lingers at high power.",
                s.burnMs.toFloat(), 600f..8000f) { set(s.copy(burnMs = it.toInt())) }
            TuneSwitch("Power sound from the phone", s.sound) { set(s.copy(sound = it)) }
            if (s.sound) TuneSlider("Volume", "${(s.volume * 100).toInt()}%", "Sound loudness (the phone's media volume applies too).",
                s.volume, 0f..1f) { set(s.copy(volume = it)) }
        }
        TuneSwitch("Start in the middle on every press", s.startAtCentre) { set(s.copy(startAtCentre = it)) }
        TuneSwitch("Invert left / right", s.invertX) { set(s.copy(invertX = it)) }
        TuneSwitch("Invert up / down", s.invertY) { set(s.copy(invertY = it)) }
        Spacer(Modifier.height(12.dp))
        // Try the settings without closing the panel.
        // The tuning panel covers the dial: here the power slider is the dial's stand-in.
        TuneSlider("Power", "${(s.power * 100).toInt()}%", "Same as the dial over the notes.",
            s.power, 0f..1f) { pointer.setPower(it) }
    }
}

@Composable
private fun TuneSlider(
    label: String,
    value: String,
    hint: String,
    v: Float,
    range: ClosedFloatingPointRange<Float>,
    onChange: (Float) -> Unit,
) {
    Column(Modifier.padding(vertical = 6.dp)) {
        Row {
            Text(label, color = Palette.Text, fontSize = 16.sp, modifier = Modifier.weight(1f))
            Text(value, color = Palette.Text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
        }
        Slider(
            value = v, onValueChange = onChange, valueRange = range,
            colors = SliderDefaults.colors(thumbColor = Laser, activeTrackColor = Laser),
        )
        Text(hint, color = Palette.Muted, fontSize = 13.sp)
    }
}

@Composable
private fun TuneSwitch(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = Palette.Text, fontSize = 15.sp, modifier = Modifier.weight(1f))
        Switch(checked = on, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedTrackColor = Laser))
    }
}


/** An icon with no button shape: just the glyph, on a full 44dp touch target. */
@Composable
private fun BareIcon(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(
        Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, contentDescription = label, tint = Palette.Secondary, modifier = Modifier.size(24.dp)) }
}

@Composable
private fun IconChip(icon: ImageVector, label: String, onClick: () -> Unit) {
    Row(
        Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Palette.Raised)
            .clickable(onClick = onClick)
            .padding(horizontal = 7.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = label, tint = Palette.Text, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(3.dp))
        Text(label, color = Palette.Text, fontSize = 13.sp, maxLines = 1, softWrap = false)
    }
}

/** Back is narrow, Next is wide and under the thumb: the asymmetric clicker. */
@Composable
internal fun NavButtons(prev: () -> Unit, next: () -> Unit, modifier: Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(
            Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(20.dp)).background(Palette.Raised).clickable(onClick = prev),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Filled.ArrowBack, "Back", tint = Palette.Text, modifier = Modifier.size(36.dp)) }
        Box(
            Modifier.weight(2.4f).fillMaxHeight().clip(RoundedCornerShape(20.dp)).background(Palette.Accent).clickable(onClick = next),
            contentAlignment = Alignment.Center,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Next", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.width(10.dp))
                Icon(Icons.Filled.ArrowForward, null, tint = Color.White, modifier = Modifier.size(32.dp))
            }
        }
    }
}

@Composable
private fun SlideList(meta: DeckMeta, current: Int, onPick: (Int) -> Unit, onClose: () -> Unit) {
    val list = rememberLazyListState(initialFirstVisibleItemIndex = maxOf(0, current - 3))
    Column(Modifier.fillMaxSize().background(Palette.Bg.copy(alpha = 0.97f)).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(meta.title, color = Palette.Text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            IconChip(Icons.Filled.Close, "Close", onClose)
        }
        Spacer(Modifier.height(12.dp))
        LazyColumn(state = list, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            items(meta.slides, key = { it.index }) { s ->
                val prevChapter = meta.at(s.index - 1)?.chapter
                if (s.chapter != null && s.chapter != prevChapter) {
                    Text(s.chapter, color = Palette.Muted, fontSize = 12.sp, letterSpacing = 1.sp, modifier = Modifier.padding(top = 12.dp, bottom = 4.dp))
                }
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (s.index == current) Palette.AccentDeep else Palette.Surface)
                        .clickable { onPick(s.index) }
                        .padding(14.dp),
                ) {
                    Text("${s.index}", color = Palette.Muted, fontSize = 16.sp, modifier = Modifier.width(36.dp))
                    Text(s.label, color = Palette.Text, fontSize = 16.sp, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    s.durationSec?.let { Text("~${formatElapsed(it * 1000L)}", color = Palette.Muted, fontSize = 13.sp) }
                }
            }
        }
    }
}
