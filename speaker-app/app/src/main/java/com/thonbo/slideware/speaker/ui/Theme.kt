package com.thonbo.slideware.speaker.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * Dark, low-glare: the phone is lit in a dark room and must not light the
 * presenter's face. One accent (the deck violet) for the primary action.
 */
object Palette {
    val Bg = Color(0xFF0E0E10)
    val Surface = Color(0xFF18181C)
    val Raised = Color(0xFF232329)
    val Text = Color(0xFFF0ECE8)
    val Secondary = Color(0xFFA8A29A)
    val Muted = Color(0xFF6B6560)
    val Accent = Color(0xFF8B5CF6)
    val AccentDeep = Color(0xFF3F1587)
    val Warn = Color(0xFFF59E0B)
    val Over = Color(0xFFEF4444)
    val Ok = Color(0xFF22C55E)
}

@Composable
fun SpeakerTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Palette.Accent,
            onPrimary = Color.White,
            background = Palette.Bg,
            surface = Palette.Surface,
            onBackground = Palette.Text,
            onSurface = Palette.Text,
        ),
        content = content,
    )
}
