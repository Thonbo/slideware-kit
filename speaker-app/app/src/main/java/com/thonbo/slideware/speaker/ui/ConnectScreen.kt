package com.thonbo.slideware.speaker.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.thonbo.slideware.speaker.RelayClient

/**
 * Connect: pairing code first (works on any network), local relay as the
 * advanced fallback. Scanning the deck's QR skips this screen entirely.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ConnectScreen(
    initialCode: String,
    initialAddress: String,
    initialPin: String,
    status: RelayClient.Status,
    error: String?,
    onPair: (code: String) -> Unit,
    /** Auto-listen: the decoder runs while this is true (app in front, mic allowed). */
    listen: Boolean,
    micAllowed: Boolean,
    onEnableMic: () -> Unit,
    /** No network at all: switch to the Bluetooth clicker. */
    onUseClicker: () -> Unit,
    onConnectLocal: (address: String, pin: String) -> Unit,
) {
    var code by remember { mutableStateOf(initialCode) }
    var soundState by remember { mutableStateOf<String?>(null) } // "listening" | "error: …" | null
    var showLocal by remember { mutableStateOf(false) }
    var address by remember { mutableStateOf(initialAddress) }
    var pin by remember { mutableStateOf(initialPin) }
    val codeOk = code.length == 6

    Column(
        Modifier
            .fillMaxSize()
            .background(Palette.Bg)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(Modifier.widthIn(max = 420.dp).fillMaxWidth()) {
            Text("Slideware Speaker", fontSize = 28.sp, fontWeight = FontWeight.SemiBold, color = Palette.Text)
            Spacer(Modifier.height(8.dp))
            Text(
                "In the deck, press Q. Hold the phone near the laptop and it pairs by sound on its own, or scan the QR, or type the code. Works on any network.",
                color = Palette.Secondary, fontSize = 15.sp, lineHeight = 21.sp,
            )
            Spacer(Modifier.height(20.dp))
            ListeningPill(
                listening = listen && soundState == "listening",
                needsPermission = !micAllowed,
                error = soundState?.takeIf { it.startsWith("error") },
                onEnable = onEnableMic,
            )
            if (listen && micAllowed) {
                SoundDecoder(onCode = { onPair(it) }, onStatus = { soundState = it })
            }
            Spacer(Modifier.height(24.dp))
            OutlinedTextField(
                value = code,
                onValueChange = { code = RelayClient.normalizeCode(it) },
                label = { Text("Pairing code") },
                singleLine = true,
                textStyle = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 28.sp, letterSpacing = 6.sp, textAlign = TextAlign.Center),
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                    keyboardType = KeyboardType.Ascii,
                    autoCorrect = false,
                    imeAction = ImeAction.Go,
                ),
                keyboardActions = KeyboardActions(onGo = { if (codeOk) onPair(code) }),
                modifier = Modifier.fillMaxWidth(),
            )
            if (error != null && status == RelayClient.Status.Failed) {
                Spacer(Modifier.height(12.dp))
                Text(error, color = Palette.Over, fontSize = 14.sp)
            }
            Spacer(Modifier.height(20.dp))
            Button(
                onClick = { onPair(code) },
                enabled = codeOk,
                modifier = Modifier.fillMaxWidth().height(56.dp),
            ) { Text("Pair", fontSize = 18.sp) }

            Spacer(Modifier.height(28.dp))
            Text(
                "No network? Use the phone as a Bluetooth clicker",
                color = Palette.Muted,
                fontSize = 14.sp,
                modifier = Modifier.clickable(onClick = onUseClicker).padding(vertical = 8.dp),
            )
            Text(
                if (showLocal) "Hide local relay" else "Same Wi-Fi? Use the local relay instead",
                color = Palette.Muted,
                fontSize = 14.sp,
                modifier = Modifier.clickable { showLocal = !showLocal }.padding(vertical = 8.dp),
            )
            if (showLocal) {
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text("Relay address (npm run relay prints it)") },
                    placeholder = { Text("192.168.1.20:8787") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = pin,
                    onValueChange = { pin = it.filter(Char::isDigit).take(8) },
                    label = { Text("PIN (if the relay has one)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(16.dp))
                OutlinedButton(
                    onClick = { onConnectLocal(address, pin) },
                    enabled = address.isNotBlank(),
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) { Text("Connect to local relay") }
            }
        }
    }
}
