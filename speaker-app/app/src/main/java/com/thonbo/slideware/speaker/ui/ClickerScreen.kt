package com.thonbo.slideware.speaker.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thonbo.slideware.speaker.BluetoothClicker
import com.thonbo.slideware.speaker.BluetoothClicker.State

/**
 * Bluetooth clicker: no network, no notes — the phone is a presenter remote
 * for whatever is on the laptop. Pair once, then it is just Back / Next.
 */
@Composable
fun ClickerScreen(
    clicker: BluetoothClicker,
    phoneName: String?,
    onHaptic: () -> Unit,
    onEnableBluetooth: () -> Unit,
    onMakeVisible: () -> Unit,
    onLeave: () -> Unit,
) {
    val state by clicker.state.collectAsState()
    val computers by clicker.computers.collectAsState()

    Column(
        Modifier.fillMaxSize().background(Palette.Bg).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.widthIn(max = 420.dp).fillMaxWidth().weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "Bluetooth clicker", fontSize = 28.sp, fontWeight = FontWeight.SemiBold,
                    color = Palette.Text, modifier = Modifier.weight(1f),
                )
                Box(
                    Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onLeave),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.Close, "Leave clicker", tint = Palette.Secondary) }
            }
            Spacer(Modifier.height(8.dp))
            StatusLine(state)
            Spacer(Modifier.height(24.dp))

            when (val s = state) {
                is State.Connected -> {
                    Text(
                        "Next sends Page Down, Back sends Page Up, Blank sends B. Volume down = next, up = back — also with the screen off.",
                        color = Palette.Secondary, fontSize = 15.sp, lineHeight = 21.sp,
                    )
                    Spacer(Modifier.weight(1f))
                    Box(
                        Modifier.fillMaxWidth().height(56.dp).clip(RoundedCornerShape(16.dp))
                            .background(Palette.Surface).clickable { clicker.blank(); onHaptic() },
                        contentAlignment = Alignment.Center,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.VisibilityOff, null, tint = Palette.Secondary, modifier = Modifier.size(22.dp))
                            Spacer(Modifier.width(10.dp))
                            Text("Blank", color = Palette.Text, fontSize = 17.sp)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    NavButtons(
                        prev = { clicker.prev(); onHaptic() },
                        next = { clicker.next(); onHaptic() },
                        modifier = Modifier.height(220.dp),
                    )
                    Spacer(Modifier.height(16.dp))
                    Text(
                        "Disconnect from ${s.name}",
                        color = Palette.Muted, fontSize = 14.sp,
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                            .clickable { clicker.disconnect() }.padding(8.dp),
                    )
                }

                State.Ready, is State.Connecting -> {
                    if (computers.isNotEmpty()) {
                        Label("Paired computers")
                        computers.forEach { c ->
                            val busy = (state as? State.Connecting)?.name == c.name
                            OutlinedButton(
                                onClick = { clicker.connect(c.address) },
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth().height(56.dp).padding(bottom = 8.dp),
                            ) { Text(if (busy) "Connecting to ${c.name}…" else "Connect to ${c.name}", fontSize = 16.sp) }
                        }
                        Spacer(Modifier.height(20.dp))
                        Label("Another computer")
                    } else {
                        Label("Pair with the laptop, once")
                    }
                    Steps(phoneName)
                    Spacer(Modifier.height(16.dp))
                    Button(
                        onClick = onMakeVisible,
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                    ) { Text("Make this phone visible", fontSize = 17.sp) }
                }

                State.BluetoothOff -> Button(
                    onClick = onEnableBluetooth,
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                ) { Text("Turn on Bluetooth", fontSize = 17.sp) }

                is State.Failed -> Button(
                    onClick = { clicker.stop(); clicker.start() },
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                ) { Text("Try again", fontSize = 17.sp) }

                State.Unsupported -> Text(
                    "This phone cannot act as a Bluetooth keyboard. Use the pairing code instead.",
                    color = Palette.Secondary, fontSize = 15.sp, lineHeight = 21.sp,
                )

                State.Starting, State.Off -> Unit
            }
        }
    }
}

@Composable
private fun StatusLine(state: State) {
    val (dot, text) = when (state) {
        is State.Connected -> Palette.Ok to "Connected to ${state.name}"
        is State.Connecting -> Palette.Warn to "Connecting to ${state.name}…"
        State.Ready -> Palette.Accent to "Ready — not connected to a computer"
        State.Starting, State.Off -> Palette.Muted to "Starting…"
        State.BluetoothOff -> Palette.Warn to "Bluetooth is off"
        State.Unsupported -> Palette.Over to "Not supported on this phone"
        is State.Failed -> Palette.Over to state.reason
    }
    Row(
        Modifier.clip(RoundedCornerShape(50)).background(Palette.Surface).padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(dot))
        Spacer(Modifier.width(10.dp))
        Text(text, color = Palette.Text, fontSize = 15.sp)
    }
}

@Composable
private fun Label(text: String) {
    Text(text.uppercase(), color = Palette.Muted, fontSize = 12.sp, letterSpacing = 1.2.sp, modifier = Modifier.padding(bottom = 10.dp))
}

@Composable
private fun Steps(phoneName: String?) {
    val name = phoneName?.let { "“$it”" } ?: "this phone"
    listOf(
        "Tap Make this phone visible below.",
        "On the Mac: System Settings → Bluetooth. Find $name under Nearby Devices and click Connect.",
        "Confirm the code on both screens. The phone connects as a keyboard — done. Next time it reconnects by itself.",
    ).forEachIndexed { i, step ->
        Row(Modifier.padding(bottom = 10.dp)) {
            Text("${i + 1}", color = Palette.Accent, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(22.dp))
            Text(step, color = Palette.Secondary, fontSize = 15.sp, lineHeight = 21.sp)
        }
    }
}
