package net.happeningnow.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.util.TypedValue
import org.json.JSONObject
import kotlin.math.roundToInt

/**
 * The tablet's weather details, drawn as one picture: a widget can only show
 * stock views, so lines and graphs have to arrive as a bitmap. Three bands,
 * as in the approved mock-up (2026-12-10):
 *   feels like · wind · rain · sunset, split by thin lines
 *   the next six hours as a temperature line with dots
 *   five days, each a high-low bar on one shared scale
 * Everything shown comes from the cached forecast; a missing value is left out.
 */
object Charts {
    /** Height of the picture with 2 bands (details, hours) or 3 (and days). */
    fun heightDp(bands: Int) = if (bands >= 3) 200 else 120

    fun weather(c: Context, w: JSONObject, widthDp: Int, bands: Int = 3): Bitmap {
        val dm = c.resources.displayMetrics
        fun dp(v: Float) = v * dm.density
        fun sp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, dm)
        val width = dp(widthDp.toFloat())
        val bmp = Bitmap.createBitmap(width.roundToInt().coerceAtLeast(1), dp(heightDp(bands).toFloat()).roundToInt(), Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)

        val text = c.getColor(R.color.text); val muted = c.getColor(R.color.muted); val line = c.getColor(R.color.divider)
        val accent = c.getColor(R.color.accent)
        fun paint(color: Int, size: Float = 12f, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color; textSize = sp(size); textAlign = Paint.Align.CENTER
            typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        }
        val rule = Paint().apply { color = line; strokeWidth = dp(1f) }
        fun deg(d: Double) = "${d.roundToInt()}°"

        // ---- band 1: details, 40dp -------------------------------------------
        val details = listOfNotNull(
            w.optDouble("feels").takeIf { !it.isNaN() }?.let { "FEELS" to deg(it) },
            w.optDouble("wind").takeIf { !it.isNaN() }?.let { "WIND" to "${it.roundToInt()} ${w.optString("windUnit")} ${compass(w.optDouble("windDir"))}".trim() },
            if (w.has("rain")) "RAIN" to "${w.optInt("rain")}%" else null,
            w.optString("sunset").takeIf { it.length == 5 }?.let { "SUNSET" to twelveHour(it) },
        )
        var y = dp(1f)
        cv.drawLine(0f, y, width, y, rule)
        if (details.isNotEmpty()) {
            val cell = width / details.size
            details.forEachIndexed { i, (label, value) ->
                val cx = cell * i + cell / 2
                cv.drawText(label, cx, y + dp(14f), paint(muted, 10f, bold = true).apply { letterSpacing = 0.08f })
                cv.drawText(value, cx, y + dp(32f), paint(text, 13f, bold = true))
                if (i > 0) cv.drawLine(cell * i, y + dp(6f), cell * i, y + dp(36f), rule)
            }
        }
        y += dp(40f)
        cv.drawLine(0f, y, width, y, rule)

        // ---- band 2: the next six hours, 74dp ------------------------------------
        val hours = w.optJSONArray("hours")
        if (hours != null && hours.length() > 1) {
            val n = hours.length()
            val temps = (0 until n).map { hours.getJSONObject(it).optDouble("temp") }
            val lo = temps.min(); val hi = temps.max()
            val col = width / n
            val top = y + dp(24f); val bottom = y + dp(52f)
            fun py(t: Double) = if (hi - lo < 0.5) (top + bottom) / 2 else (bottom - (t - lo) / (hi - lo) * (bottom - top)).toFloat()
            val path = Path(); val fill = Path()
            temps.forEachIndexed { i, t ->
                val x = col * i + col / 2
                if (i == 0) { path.moveTo(x, py(t)); fill.moveTo(x, bottom + dp(8f)); fill.lineTo(x, py(t)) } else { path.lineTo(x, py(t)); fill.lineTo(x, py(t)) }
                cv.drawText(deg(t), x, py(t) - dp(8f), paint(text, 12f, bold = true))
                cv.drawText(hours.getJSONObject(i).optString("t"), x, y + dp(68f), paint(muted, 11f))
            }
            fill.lineTo(col * (n - 1) + col / 2, bottom + dp(8f)); fill.close()
            cv.drawPath(fill, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent; alpha = 26 })
            cv.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = accent; style = Paint.Style.STROKE; strokeWidth = dp(2.5f); strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
            })
            val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
            temps.forEachIndexed { i, t -> cv.drawCircle(col * i + col / 2, py(t), dp(3.5f), dot) }
        }
        y += dp(78f)
        if (bands < 3) return bmp
        cv.drawLine(0f, y, width, y, rule)

        // ---- band 3: five days, high-low bars on one scale, 80dp --------------------
        val days = w.optJSONArray("days")
        if (days != null && days.length() > 0) {
            val n = days.length()
            val all = (0 until n).flatMap { listOf(days.getJSONObject(it).optDouble("hi"), days.getJSONObject(it).optDouble("lo")) }
            val lo = all.min(); val hi = all.max()
            val col = width / n
            val barTop = y + dp(22f); val barBottom = y + dp(58f)
            fun by(t: Double) = if (hi - lo < 0.5) barTop else (barBottom - (t - lo) / (hi - lo) * (barBottom - barTop)).toFloat()
            val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = line }
            for (i in 0 until n) {
                val d = days.getJSONObject(i)
                val cx = col * i + col / 2
                cv.drawText(d.optString("name"), cx, y + dp(16f), paint(text, 12f, bold = true))
                val half = dp(4f)
                cv.drawRoundRect(RectF(cx - half, barTop, cx + half, barBottom), half, half, track)
                val t = by(d.optDouble("hi")); val b = by(d.optDouble("lo")).coerceAtLeast(t + dp(4f))
                // Warm at the top of the bar, cool at the bottom.
                val bar = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = LinearGradient(0f, t, 0f, b, 0xFFF59E0B.toInt(), 0xFF3B82F6.toInt(), Shader.TileMode.CLAMP) }
                cv.drawRoundRect(RectF(cx - half, t, cx + half, b), half, half, bar)
                cv.drawText("${deg(d.optDouble("hi"))} / ${deg(d.optDouble("lo"))}", cx, y + dp(74f), paint(text, 11f))
                if (i > 0) cv.drawLine(col * i, y + dp(6f), col * i, y + dp(76f), rule)
            }
        }
        return bmp
    }

    private fun compass(deg: Double): String {
        if (deg.isNaN()) return ""
        return listOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")[((deg + 22.5) / 45).toInt() % 8]
    }

    /** "17:04" -> "5:04 PM". */
    private fun twelveHour(hhmm: String): String {
        val h = hhmm.substring(0, 2).toInt()
        return "${if (h % 12 == 0) 12 else h % 12}:${hhmm.substring(3)} ${if (h < 12) "AM" else "PM"}"
    }
}
