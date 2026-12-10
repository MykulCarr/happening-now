package net.happeningnow.widget

import android.os.Bundle
import android.widget.LinearLayout
import android.widget.TextView
import java.util.concurrent.Executors

/**
 * News: which categories the widget has, one switch each. National and
 * World are always there; Local and State follow the town; topics are the
 * site's own list. Each switch saves as it is tapped, one save at a time.
 */
class NewsActivity : SubScreen() {
    private val saver = Executors.newSingleThreadExecutor()
    private lateinit var status: TextView
    private var local = false
    private var regional = false
    private val topics = linkedSetOf<String>()

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        val column = Column(this)
        column.title("News", back = true)
        column.note("Each one is a tab on the widget, in this order.", size = 14f, colorId = R.color.text)
        val had = Store.categories(this).associateBy { it.optString("id") }
        local = "local" in had; regional = "regional" in had
        topics += had.keys.filter { it !in listOf("local", "regional", "national", "international") }

        val main = column.card()
        column.row(main, "National", "Always on", null)
        column.row(main, "World", "Always on", null)
        val place = Store.config(this).optString("place")
        if (place.isNotEmpty()) {
            column.toggle(main, "Local", "Stations and papers near $place", local) { local = it; save() }
            column.toggle(main, "State", "News from across your state", regional) { regional = it; save() }
        } else column.note("Pick a town to add local and state news.", main)
        status = column.note("")

        column.section("Topics")
        val list = column.card()
        val loading = column.note("Loading topics…", list)
        Thread {
            val all = runCatching { Catalog.topics() }.getOrNull()
            runOnUiThread {
                list.removeView(loading)
                if (all == null) { column.note("Couldn't load the topic list. Check your connection and open this screen again.", list); return@runOnUiThread }
                for (t in all) column.toggle(list, t.title, on = t.id in topics) { on -> if (on) topics += t.id else topics -= t.id; save() }
                // Anything the site sent that the catalog doesn't list.
                for (id in topics.filter { id -> all.none { it.id == id } }) {
                    column.toggle(list, had[id]?.optString("label")?.lowercase()?.replaceFirstChar { it.uppercase() } ?: id, "From your site settings", true) { on ->
                        if (on) topics += id else topics -= id; save()
                    }
                }
            }
        }.start()
        column.note("The outlets for each are the site's picks, or the ones you chose on the site.")
        column.show()
    }

    private fun save() {
        status.text = "Saving…"
        val want = Triple(local, regional, topics.toList())
        saver.execute {
            val config = runCatching { Store.sanitize(Catalog.change(editable(), local = want.first, regional = want.second, topics = want.third)) }.getOrNull()
            if (config != null) {
                Store.updateConfig(this, config)
                Widgets.updateAll(this)
                RefreshJob.schedule(this, full = false) // headlines for any new tab
            }
            runOnUiThread {
                status.text = when {
                    config == null -> "Couldn't save. Check your connection and try again."
                    want.first && config.toString().contains("\"id\":\"local\"").not() -> "Saved. The site has no local news for this town yet."
                    else -> "Saved."
                }
            }
        }
    }

    override fun onDestroy() {
        saver.shutdown() // lets a save already started finish
        super.onDestroy()
    }
}
