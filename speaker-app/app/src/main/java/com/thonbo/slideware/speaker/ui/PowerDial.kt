package com.thonbo.slideware.speaker.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

/** The dial sweeps 270°: from 7:30 (zero, the laser) clockwise to 4:30 (full saber). */
private const val SWEEP = 270f
private const val START = -135f // degrees from 12 o'clock, clockwise

/**
 * A skeuomorphic power knob, seen from above: a cone-shaped, knurled metal knob
 * with a small V-shaped tip and a red line across its top, on a scale whose arc
 * lights up red as it turns. Turn it with a thumb (the drag is rotational, around
 * the knob's centre, like the real thing); it ticks every tenth.
 *
 * [value] is 0..1. Zero is the laser end of the scale.
 */
@Composable
fun PowerDial(value: Float, lit: Boolean, onChange: (Float) -> Unit, onTick: () -> Unit, modifier: Modifier = Modifier) {
    val v by rememberUpdatedState(value)
    val change by rememberUpdatedState(onChange)
    val tick by rememberUpdatedState(onTick)
    Canvas(
        modifier.pointerInput(Unit) {
            awaitEachGesture {
                val down = awaitFirstDown()
                val c = Offset(size.width / 2f, size.height / 2f)
                fun angleOf(p: Offset) = (atan2(p.x - c.x, -(p.y - c.y)) * 180f / PI.toFloat())
                var last = angleOf(down.position)
                var acc = v
                var notch = (acc * 10).roundToInt()
                while (true) {
                    val e = awaitPointerEvent().changes.firstOrNull { it.id == down.id } ?: break
                    if (!e.pressed) break
                    val a = angleOf(e.position)
                    var d = a - last
                    if (d > 180f) d -= 360f
                    if (d < -180f) d += 360f
                    last = a
                    acc = (acc + d / SWEEP).coerceIn(0f, 1f)
                    change(acc)
                    val n = (acc * 10).roundToInt()
                    if (n != notch) { notch = n; tick() }
                    e.consume()
                }
            }
        },
    ) {
        // Figma "Skeuomorphic synth" knob (node 1:325), 1:1: its units are scaled so
        // the scale arc (r 268.44 there) fits the canvas with room for its glow.
        val k = min(size.width, size.height) / 2f / 300f
        drawKnobFigma(center, k, value, START + SWEEP * value)
    }
}

/* ---- The Figma knob, layer by layer (values from its SVG export) ---- */

private fun sigmaToRadius(sigma: Float) = maxOf(0.5f, (sigma - 0.5f) / 0.57735f)

private fun argb(a: Float, r: Float, g: Float, b: Float) =
    android.graphics.Color.argb((a * 255).toInt(), (r * 255).toInt(), (g * 255).toInt(), (b * 255).toInt())

private fun blurPaint(color: Int, sigma: Float, stroke: Float = 0f) = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
    this.color = color
    if (sigma > 0f) maskFilter = android.graphics.BlurMaskFilter(sigmaToRadius(sigma), android.graphics.BlurMaskFilter.Blur.NORMAL)
    if (stroke > 0f) { style = android.graphics.Paint.Style.STROKE; strokeWidth = stroke; strokeCap = android.graphics.Paint.Cap.ROUND }
}

/** Figma drop shadow of a circle: offset, blurred, spread (dilate). Drawn before the shape. */
private fun DrawScope.dropShadow(c: Offset, r: Float, dx: Float, dy: Float, sigma: Float, spread: Float, color: Int) =
    drawIntoCanvas { it.nativeCanvas.drawCircle(c.x + dx, c.y + dy, r + spread, blurPaint(color, sigma)) }

/** Figma inner shadow of a circle: everything outside the (eroded, offset) circle, blurred, clipped to the circle. */
private fun DrawScope.innerShadow(c: Offset, r: Float, dx: Float, dy: Float, sigma: Float, erode: Float, color: Int) =
    drawIntoCanvas {
        val nc = it.nativeCanvas
        nc.save()
        nc.clipPath(android.graphics.Path().apply { addCircle(c.x, c.y, r, android.graphics.Path.Direction.CW) })
        val w = sigma * 8f + r * 0.2f
        nc.drawCircle(c.x + dx, c.y + dy, r - erode + w / 2f, blurPaint(color, sigma, w))
        nc.restore()
    }

private fun DrawScope.arc(c: Offset, r: Float, from: Float, sweep: Float, width: Float, color: Int, sigma: Float, dy: Float = 0f) =
    drawIntoCanvas {
        if (sweep <= 0f) return@drawIntoCanvas
        val rect = android.graphics.RectF(c.x - r, c.y - r + dy, c.x + r, c.y + r + dy)
        it.nativeCanvas.drawArc(rect, from - 90f, sweep, false, blurPaint(color, sigma, width))
    }

private fun DrawScope.drawKnobFigma(c: Offset, k: Float, value: Float, angle: Float) {
    val white = argb(1f, 1f, 1f, 1f)
    val cool = { a: Float -> argb(a, 0.929167f, 0.937667f, 1f) }

    // The scale: the lit part white with a soft white glow, the rest black with a
    // one-pixel white lip under it (Ellipses 54 and 53).
    val arcR = 268.44f * k
    val sw = 6.06644f * k
    val on = SWEEP * value
    arc(c, arcR, START + on, SWEEP - on, sw, argb(0.45f, 1f, 1f, 1f), 0.758305f * k, dy = 1.51661f * k)
    arc(c, arcR, START + on, SWEEP - on, sw, argb(1f, 0f, 0f, 0f), 0f)
    // Red lights on the dark panel (the design's white lit arc and glow, in the laser's red).
    if (on > 0.5f) {
        arc(c, arcR, START, on, sw + 2 * 94.0298f * k, argb(0.10f, 1f, 0.165f, 0.165f), 53.0813f * k)
        arc(c, arcR, START, on, sw + 2 * 12f * k, argb(0.30f, 1f, 0.165f, 0.165f), 5.30813f * k)
        arc(c, arcR, START, on, sw, argb(0.25f, 0f, 0f, 0f), 3.03322f * k, dy = 6.06644f * k)
        arc(c, arcR, START, on, sw, argb(1f, 0.92f, 0.24f, 0.22f), 0f)
    }
    // The ring of fine dots between the scale and the knob (Ellipse 58).
    val dotPaint = blurPaint(argb(1f, 0.686f, 0.686f, 0.686f), 0f)
    drawIntoCanvas {
        for (i in 0 until 40) {
            val a = (i * 9f) * PI.toFloat() / 180f
            it.nativeCanvas.drawCircle(c.x + sin(a) * 232.1f * k, c.y - cos(a) * 232.1f * k, 2f * k, dotPaint)
        }
    }

    // Ellipse 52: the base, whose visible ring is the knob's sloped edge.
    val baseR = 206.259f * k
    drawCircle(Brush.verticalGradient(listOf(Color(0xFF424242), Color(0xFF232323)), c.y - 206.259f * k, c.y + 206.259f * k), baseR, c)
    innerShadow(c, baseR, 0f, 3.03322f * k, 1.51661f * k, 1.51661f * k, argb(0.6f, 0f, 0f, 0f))
    innerShadow(c, baseR, 0f, 3.03322f * k, 0.758305f * k, 0f, cool(0.57f))
    innerShadow(c, baseR, 0f, 3.03322f * k, 6.06644f * k, 3.03322f * k, argb(1f, 0f, 0f, 0f))
    drawCircle(Brush.verticalGradient(listOf(Color(0x33FFFFFF), Color(0x33666666)), c.y - baseR, c.y + baseR),
        207.017f * k, c, style = Stroke(1.51661f * k))

    // Ellipse 50: the raised ring, casting the big soft shadow.
    val ringR = 178.96f * k
    dropShadow(c, ringR, 0f, 42.4651f * k, 48.5315f * k, 0f, argb(0.9f, 0f, 0f, 0f))
    dropShadow(c, ringR, 0f, 6.06644f * k, 3.03322f * k, 0f, argb(0.25f, 0f, 0f, 0f))
    drawCircle(Brush.verticalGradient(listOf(Color(0xFF606060), Color(0xFF2B2B2B)), c.y - ringR, c.y + ringR), ringR, c)
    // The knurling on the slope: the raised ring's bevel around the dish (not the
    // gap outside it). 2dp lines, 2dp apart, turning with the knob: a light set and
    // its shadow clone half a step on, each with one fixed gradient (the knob's
    // light comes from above), so the lines move through the light.
    val slopeIn = 151.661f * k
    val slopeOut = 178.96f * k
    val deg = PI.toFloat() / 180f
    fun at(aDeg: Float, rad: Float) = Offset(c.x + sin(aDeg * deg) * rad, c.y - cos(aDeg * deg) * rad)
    val lineW = 2.dp.toPx()
    val count = ((2 * PI.toFloat() * slopeOut) / (lineW * 2)).toInt()
    val step = 360f / count
    val light = Brush.verticalGradient(listOf(Color(0xFF8C8C8C), Color(0xFF5A5A5A), Color(0xFF333333)), c.y - slopeOut, c.y + slopeOut)
    val shade = Brush.verticalGradient(listOf(Color(0x40000000), Color(0x66000000), Color(0x99000000)), c.y - slopeOut, c.y + slopeOut)
    for (i in 0 until count) {
        val a = angle + i * step
        drawLine(shade, at(a + step * 0.5f, slopeIn), at(a + step * 0.5f, slopeOut), strokeWidth = lineW)
        drawLine(light, at(a, slopeIn), at(a, slopeOut), strokeWidth = lineW)
    }
    innerShadow(c, ringR, 0f, 3.03322f * k, 0.758305f * k, 0f, cool(0.57f))
    innerShadow(c, ringR, 3.03322f * k, 0f, 1.51661f * k, 0f, argb(0.2f, 1f, 1f, 1f))

    // Ellipse 51: the dish, lighter at the bottom because it is concave.
    val dishR = 151.661f * k
    drawCircle(Brush.verticalGradient(0f to Color(0xFF323232), 0.226722f to Color(0xFF393939), 1f to Color(0xFF6A6A6A),
        startY = c.y - dishR, endY = c.y + dishR), dishR, c)
    innerShadow(c, dishR, 0f, -1.51661f * k, 0.758305f * k, 0f, cool(0.17f))

    // The indicator: a small lit dot near the dish's edge, pointing where the knob points.
    val ind = Offset(c.x + sin(angle * PI.toFloat() / 180f) * 115.8f * k, c.y - cos(angle * PI.toFloat() / 180f) * 115.8f * k)
    drawIntoCanvas {
        it.nativeCanvas.drawCircle(ind.x, ind.y, 12f * k, blurPaint(argb(0.35f, 1f, 0.165f, 0.165f), 6f * k))
        it.nativeCanvas.drawCircle(ind.x, ind.y, 5.30813f * k, blurPaint(argb(1f, 1f, 0.32f, 0.3f), 0f))
    }
}
