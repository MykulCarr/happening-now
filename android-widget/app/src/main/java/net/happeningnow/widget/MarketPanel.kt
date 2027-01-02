package net.happeningnow.widget

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

const val ACTION_LIST = "net.happeningnow.widget.LIST"           // extra "list": a Markets.KINDS id
const val ACTION_LIST_NEXT = "net.happeningnow.widget.LIST_NEXT"

/**
 * The large widget's market panel (part_watch.xml) and the 4x2 ticker's
 * market modes. Phone: the list's name heads it (tap: next list), rows are
 * symbol, price, move. Tablet: five list buttons and a grid with column
 * labels that scrolls on Android 12+.
 */
object MarketPanel {
    private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    private val CHIPS = intArrayOf(R.id.mk_0, R.id.mk_1, R.id.mk_2, R.id.mk_3, R.id.mk_4)

    private fun broadcast(c: Context, code: Int, intent: Intent) =
        PendingIntent.getBroadcast(c, code, intent.setClass(c, LargeWidget::class.java), FLAGS)

    /** That symbol's price and charts: the site's quote card in the reader screen. */
    fun quoteUrl(sym: String) = "${Fetch.SITE}/widget?w=quote&s=${Uri.encode(sym)}"

    private fun openQuote(c: Context, sym: String) = PendingIntent.getActivity(c, 0,
        Intent(c, ReaderActivity::class.java).setData(Site.tagged(quoteUrl(sym))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS)

    private fun money(p: Double, wide: Boolean) = String.format(Locale.US, if (!wide && p >= 10000) "%,.0f" else "%,.2f", p)
    private fun color(c: Context, pct: Double) = c.getColor(when { Math.abs(pct) < 0.005 -> R.color.muted; pct > 0 -> R.color.up; else -> R.color.down })
    private fun arrowPct(pct: Double) =
        (if (Math.abs(pct) < 0.005) "" else if (pct > 0) "▲ " else "▼ ") + String.format(Locale.US, "%.2f%%", Math.abs(pct))

    /**
     * Fill the panel. `phoneRows` is how many phone rows fit (0 hides the
     * panel); `wideRows` how many grid rows fit where the grid can't scroll.
     */
    // foldable: false when the markets are the only panel showing (nothing to fold it for).
    fun fill(c: Context, v: RemoteViews, wide: Boolean, phoneRows: Int, wideRows: Int, collapsed: Boolean, foldable: Boolean = true) {
        val kind = Markets.selected(c)
        val rows = Markets.rows(c, kind.id) ?: JSONArray()
        val hidden = Store.flag(c, "hideWatch")
        v.setViewVisibility(R.id.watch, if (hidden || (!wide && phoneRows == 0)) View.GONE else View.VISIBLE)

        // Header
        // Tablet: the buttons name the lists, so no label (it pushed "Losers" off a narrow column).
        v.setViewVisibility(R.id.watch_label, if (wide) View.GONE else View.VISIBLE)
        v.setTextViewText(R.id.watch_label, "${kind.label.uppercase()} ▸")
        v.setOnClickPendingIntent(R.id.watch_label, if (wide) null else broadcast(c, 30, Intent(ACTION_LIST_NEXT)))
        v.setViewVisibility(R.id.mk_chips, if (wide) View.VISIBLE else View.GONE)
        if (wide) Markets.KINDS.forEachIndexed { i, k ->
            val on = k.id == kind.id
            v.setInt(CHIPS[i], "setBackgroundResource", if (on) R.drawable.chip_on else R.drawable.chip_bg)
            v.setTextColor(CHIPS[i], if (on) 0xFFFFFFFF.toInt() else c.getColor(R.color.text))
            v.setOnClickPendingIntent(CHIPS[i], broadcast(c, 20 + i, Intent(ACTION_LIST).putExtra("list", k.id)))
            v.setContentDescription(CHIPS[i], "${k.label}${if (on) ", showing" else ""}")
        }
        v.setViewVisibility(R.id.watch_toggle, if (wide || !foldable) View.GONE else View.VISIBLE)
        v.setTextViewText(R.id.watch_toggle, if (collapsed) "▸" else "▾")
        v.setOnClickPendingIntent(R.id.watch_head, broadcast(c, 31, Intent(ACTION_WATCH)))
        v.setContentDescription(R.id.watch_head, if (collapsed) "${kind.label}, folded. Tap the arrow to open." else "${kind.label}. Tap the arrow to fold.")

        // Folded (phone), the header carries each symbol's move in its colour.
        val summary = SpannableStringBuilder()
        if (collapsed && !wide) for (k in 0 until rows.length()) {
            val q = rows.getJSONObject(k)
            if (k > 0) summary.append("    ")
            summary.append(q.optString("sym")).append(" ")
            val from = summary.length
            summary.append(arrowPct(q.optDouble("pct")).replace(" ", ""))
            summary.setSpan(ForegroundColorSpan(color(c, q.optDouble("pct"))), from, summary.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        v.setTextViewText(R.id.watch_summary, summary)

        v.removeAllViews(R.id.quotes)
        if (rows.length() == 0) {
            v.setViewVisibility(R.id.grid_head, View.GONE)
            v.setViewVisibility(R.id.quotes_list, View.GONE)
            v.setViewVisibility(R.id.quotes, View.VISIBLE)
            val note = RemoteViews(c.packageName, R.layout.row_quote)
            note.setTextViewText(R.id.sym, if (kind.id == "watch") "No stocks on your watchlist yet" else "Loading ${kind.label.lowercase()}…")
            v.addView(R.id.quotes, note)
            return
        }

        if (!wide) {
            v.setViewVisibility(R.id.grid_head, View.GONE)
            v.setViewVisibility(R.id.quotes_list, View.GONE)
            v.setViewVisibility(R.id.quotes, if (collapsed) View.GONE else View.VISIBLE)
            if (!collapsed) for (k in 0 until minOf(phoneRows, rows.length())) {
                val q = rows.getJSONObject(k)
                val row = RemoteViews(c.packageName, R.layout.row_quote)
                row.setTextViewText(R.id.sym, q.optString("sym"))
                row.setTextViewText(R.id.price, money(q.optDouble("price"), wide = false))
                row.setTextViewText(R.id.move, arrowPct(q.optDouble("pct")))
                row.setTextColor(R.id.move, color(c, q.optDouble("pct")))
                row.setOnClickPendingIntent(R.id.row, openQuote(c, q.optString("sym")))
                v.addView(R.id.quotes, row)
            }
            return
        }

        // Tablet grid. The NAME column shows only when the list has names.
        val named = (0 until rows.length()).any { rows.getJSONObject(it).optString("name").isNotEmpty() }
        v.setViewVisibility(R.id.grid_head, View.VISIBLE)
        v.setViewVisibility(R.id.gh_name, if (named) View.VISIBLE else View.GONE)
        fun gridRow(k: Int, q: JSONObject) = RemoteViews(c.packageName, R.layout.row_quote_grid).apply {
            val pct = q.optDouble("pct"); val chg = q.optDouble("chg", Double.NaN)
            setTextViewText(R.id.sym, q.optString("sym"))
            setTextViewText(R.id.name, q.optString("name"))
            setViewVisibility(R.id.name, if (named) View.VISIBLE else View.GONE)
            setTextViewText(R.id.price, money(q.optDouble("price"), wide = true))
            setTextViewText(R.id.chg, if (chg.isNaN()) "" else String.format(Locale.US, "%+,.2f", chg))
            setTextColor(R.id.chg, color(c, pct))
            setTextViewText(R.id.move, String.format(Locale.US, "%+.2f%%", pct))
            setInt(R.id.move, "setBackgroundResource", when { Math.abs(pct) < 0.005 -> R.drawable.pct_flat; pct > 0 -> R.drawable.pct_up; else -> R.drawable.pct_down })
            setInt(R.id.row, "setBackgroundResource", if (k % 2 == 1) R.drawable.row_stripe else 0)
        }
        val scroll = Build.VERSION.SDK_INT >= 31
        v.setViewVisibility(R.id.quotes_list, if (scroll) View.VISIBLE else View.GONE)
        v.setViewVisibility(R.id.quotes, if (scroll) View.GONE else View.VISIBLE)
        if (scroll) {
            val items = RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1)
            for (k in 0 until rows.length()) rows.getJSONObject(k).let { q ->
                val row = gridRow(k, q)
                row.setOnClickFillInIntent(R.id.row, Intent().setData(Uri.parse(quoteUrl(q.optString("sym")))))
                items.addItem("${kind.id}:${q.optString("sym")}".hashCode().toLong(), row)
            }
            v.setRemoteAdapter(R.id.quotes_list, items.build())
            v.setPendingIntentTemplate(R.id.quotes_list, PendingIntent.getActivity(c, 4, Intent(c, ReaderActivity::class.java),
                PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)) // mutable: each row fills in its link
        } else for (k in 0 until minOf(wideRows, rows.length())) rows.getJSONObject(k).let { q ->
            v.addView(R.id.quotes, gridRow(k, q).apply { setOnClickPendingIntent(R.id.row, openQuote(c, q.optString("sym"))) })
        }
    }

    // ---- the 4x2 ticker's market modes -------------------------------------------
    /** One ticker card per price: "GAINERS · 3/10" over "NVDA  $127.88  ▼ 3.72%". */
    fun priceCards(c: Context): List<RemoteViews> {
        val kind = Markets.selected(c, "tickerList")
        val rows = Markets.rows(c, kind.id) ?: return emptyList()
        val n = minOf(rows.length(), 10)
        return (0 until n).map { k ->
            val q = rows.getJSONObject(k)
            val line = SpannableStringBuilder(q.optString("sym")).append("   ").append(money(q.optDouble("price"), wide = false)).append("   ")
            val from = line.length
            line.append(arrowPct(q.optDouble("pct")))
            line.setSpan(ForegroundColorSpan(color(c, q.optDouble("pct"))), from, line.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            RemoteViews(c.packageName, R.layout.row_ticker).apply {
                setTextViewText(R.id.meta, "${kind.label.uppercase()}${q.optString("name").let { if (it.isEmpty()) "" else " · $it" }}")
                setTextViewText(R.id.index, "${k + 1}/$n")
                setTextViewText(R.id.title, line)
                setOnClickPendingIntent(R.id.row, openQuote(c, q.optString("sym")))
            }
        }
    }
}
