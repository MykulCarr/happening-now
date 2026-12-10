package net.happeningnow.widget

import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import kotlin.concurrent.thread

/**
 * Watchlist: search by name or symbol (Yahoo's search, through the site),
 * then order with ↑/↓ and remove with ✕, as in the site's Markets settings.
 * Every change saves at once.
 */
class WatchlistActivity : SubScreen() {
    private val max = 18 // as on the site (App.WATCHLIST_MAX): the one Markets cost that grows with the list
    private lateinit var column: Column
    private lateinit var results: LinearLayout
    private lateinit var box: android.widget.EditText
    private lateinit var heading: TextView
    private lateinit var list: LinearLayout
    private val symbols = mutableListOf<String>()

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        Store.config(this).getJSONArray("symbols").let { s -> (0 until s.length()).mapTo(symbols) { s.getString(it) } }
        column = Column(this)
        column.title("Watchlist", back = true)

        val search = column.card()
        box = column.ask("Add a stock, fund or coin, e.g. Tesla", "Search", search) { find(it) }
        results = column.group(search)

        heading = column.section("")
        list = column.card()
        column.note("Changes save as you make them. Smaller widgets show the first ones.")
        drawList()
        column.show()
    }

    private fun find(query: String) {
        if (query.isBlank()) return
        results.removeAllViews()
        column.note("Searching…", results)
        thread {
            val found = runCatching { Catalog.findSymbols(query) }.getOrNull()
            runOnUiThread {
                results.removeAllViews()
                when {
                    found == null -> column.note("Couldn't search just now. Check your connection.", results)
                    found.isEmpty() -> column.note("Nothing found for “$query”.", results)
                }
                for ((symbol, name) in found.orEmpty()) column.row(results, symbol, name, mark = "+", onTap = add@{
                    if (symbol in symbols) return@add
                    if (symbols.size >= max) { column.note("The list is full ($max). Remove one first.", results); return@add }
                    symbols += symbol; save(); results.removeAllViews(); box.setText("")
                })
            }
        }
    }

    private fun drawList() {
        heading.text = "YOUR LIST · ${symbols.size} OF $max"
        list.removeAllViews()
        if (symbols.isEmpty()) column.note("Empty: the widget shows no watchlist.", list)
        symbols.forEachIndexed { i, symbol ->
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = column.dp(52) }
            row.addView(TextView(this).apply { text = symbol; textSize = 16f; setTextColor(getColor(R.color.text)); typeface = android.graphics.Typeface.DEFAULT_BOLD },
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            fun icon(glyph: String, label: String, colorId: Int, onTap: () -> Unit) = row.addView(TextView(this).apply {
                text = glyph; textSize = 18f; gravity = Gravity.CENTER; setTextColor(getColor(colorId)); contentDescription = "$label $symbol"
                minWidth = column.dp(44); minHeight = column.dp(44); isClickable = true; setOnClickListener { onTap() }
            })
            icon("↑", "Move up", R.color.muted) { if (i > 0) { symbols.add(i - 1, symbols.removeAt(i)); save() } }
            icon("↓", "Move down", R.color.muted) { if (i < symbols.size - 1) { symbols.add(i + 1, symbols.removeAt(i)); save() } }
            icon("✕", "Remove", R.color.down) { symbols.removeAt(i); save() }
            list.addView(row)
        }
    }

    private fun save() {
        drawList()
        thread {
            val cfg = runCatching { editable() }.getOrNull() ?: return@thread
            Store.updateConfig(this, cfg.put("symbols", JSONArray(symbols)))
            Widgets.updateAll(this)
            RefreshJob.schedule(this) // prices for what was added
        }
    }
}
