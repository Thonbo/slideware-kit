package com.thonbo.slideware.speaker

import org.json.JSONObject

/**
 * Mirrors DeckState in presenter-sync.ts. displayIndex 0 is the cover.
 *
 * The talk timer is derived from timestamps, never counted. The laptop and the
 * phone have different clocks, so `clockOffset` (phone now − deck ts at receipt)
 * maps the deck's `runningSince` onto the phone's clock.
 */
data class DeckState(
    val displayIndex: Int,
    val total: Int,
    val blanked: Boolean,
    val runningSince: Long?,
    val banked: Long,
    val clockOffset: Long,
) {
    fun elapsedMs(now: Long = System.currentTimeMillis()): Long {
        val since = runningSince ?: return banked
        return banked + maxOf(0L, now - (since + clockOffset))
    }

    val running get() = runningSince != null

    companion object {
        fun from(o: JSONObject, receivedAt: Long): DeckState {
            val ts = o.optLong("ts", receivedAt)
            return DeckState(
                displayIndex = o.optInt("displayIndex"),
                total = o.optInt("total"),
                blanked = o.optBoolean("blanked"),
                runningSince = if (o.isNull("runningSince")) null else o.optLong("runningSince"),
                banked = o.optLong("banked"),
                clockOffset = receivedAt - ts,
            )
        }
    }
}

data class SlideInfo(
    val index: Int,
    val id: String,
    val label: String,
    val chapter: String?,
    val notes: String,
    val durationSec: Int?,
)

data class DeckMeta(val title: String, val slides: List<SlideInfo>) {
    fun at(index: Int) = slides.firstOrNull { it.index == index }

    companion object {
        fun from(o: JSONObject): DeckMeta {
            val arr = o.optJSONArray("slides")
            val slides = (0 until (arr?.length() ?: 0)).map { i ->
                val s = arr!!.getJSONObject(i)
                SlideInfo(
                    index = s.optInt("index"),
                    id = s.optString("id"),
                    label = s.optString("label"),
                    chapter = s.optString("chapter").ifEmpty { null },
                    notes = s.optString("notes"),
                    durationSec = if (s.has("duration") && !s.isNull("duration")) s.optInt("duration") else null,
                )
            }
            return DeckMeta(o.optString("title"), slides)
        }
    }
}

fun formatElapsed(ms: Long): String {
    val total = ms / 1000
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}
