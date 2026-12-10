package net.happeningnow.widget

import android.Manifest
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.concurrent.thread

/**
 * Town: where the weather is for, and whose local and state news to add.
 * Picked by the phone's location (asked once, coarse only) or by a ZIP or
 * town search. Saving a town closes the screen; the units save as tapped.
 */
class TownActivity : SubScreen() {
    private lateinit var column: Column
    private lateinit var status: TextView
    private lateinit var results: LinearLayout
    private var pendingUnit: String? = null

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        column = Column(this)
        column.title("Town", back = true)
        val cfg = Store.config(this)

        val here = column.card()
        status = column.note("Now: ${cfg.optString("place").ifEmpty { "not set" }}", here, 15f, R.color.text)
        column.button("Use my location", into = here) { locate() }
        column.note("Asks the phone once, then remembers the town. Only the widget uses it: it goes to Open-Meteo for the forecast and to BigDataCloud to name the town.", here)

        column.section("Or search")
        val search = column.card()
        column.ask("ZIP code or town, e.g. 49201 or Jackson MI", "Find", search) { find(it) }
        results = column.group(search)

        column.section("Temperatures in")
        column.segmented(listOf("fahrenheit" to "°F", "celsius" to "°C"), cfg.optString("tempUnit", "fahrenheit")) { unit ->
            // Before any setup there is nothing saved to change: the unit waits for the town.
            if (Store.isSetUp(this)) Store.updateConfig(this, Store.config(this).put("tempUnit", unit)) else pendingUnit = unit
            RefreshJob.schedule(this) // the forecast comes in the new unit
        }

        column.section("Local news")
        val covered = Store.categories(this).any { it.optString("id") == "local" }
        column.note(when {
            cfg.optString("place").isEmpty() -> "Pick a town and, where the site covers it, its local stations and papers and its state's news are added for you."
            covered -> "The site covers ${cfg.optString("place")}: its local news and state news are on the widget. Turn them off under News."
            else -> "The site doesn't have local news for ${cfg.optString("place")} yet. National, world and your topics still show."
        }, size = 14f, colorId = R.color.text)
        column.show()
    }

    private fun find(query: String) {
        if (query.isBlank()) return
        results.removeAllViews()
        column.note("Searching…", results)
        thread {
            val found = runCatching { Catalog.findPlaces(query) }.getOrDefault(emptyList())
            runOnUiThread {
                results.removeAllViews()
                if (found.isEmpty()) column.note("Nothing found for “$query”. Try a ZIP code, or a town with its state.", results)
                for (p in found) column.row(results, "", listOf(p.city, p.region).filter { it.isNotEmpty() }.joinToString(", "), { save(p) })
            }
        }
    }

    // ---- the phone's location -------------------------------------------------------
    private fun locate() {
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) fix()
        else requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), 1)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) fix()
        else status.text = "No location permission: search for your town instead."
    }

    @Suppress("MissingPermission") // only reached once permission is granted
    private fun fix() {
        status.text = "Finding you…"
        val lm = getSystemService(LocationManager::class.java)
        // A recent fix from any provider is good enough for a town.
        val recent = lm.getProviders(true).mapNotNull { runCatching { lm.getLastKnownLocation(it) }.getOrNull() }
            .filter { System.currentTimeMillis() - it.time < 30 * 60 * 1000L }.maxByOrNull { it.time }
        when {
            recent != null -> named(recent)
            Build.VERSION.SDK_INT >= 30 && lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ->
                lm.getCurrentLocation(LocationManager.NETWORK_PROVIDER, null, mainExecutor) { it?.let(::named) ?: failed() }
            else -> lm.getProviders(true).firstOrNull()?.let { p ->
                @Suppress("DEPRECATION") lm.requestSingleUpdate(p, { named(it) }, mainLooper)
            } ?: failed()
        }
    }

    private fun failed() { status.text = "Couldn't get a location. Is it turned on? You can search for your town instead." }

    private fun named(at: Location) {
        thread {
            val place = runCatching { Catalog.placeAt(at.latitude, at.longitude) }.getOrNull()
            runOnUiThread { if (place == null) status.text = "Couldn't name that place. Search for your town instead." else save(place) }
        }
    }

    // ---- saving -------------------------------------------------------------------
    private fun save(place: Catalog.Place) {
        status.text = "Saving ${place.label}…"
        thread {
            val config = runCatching {
                val cfg = editable()
                val ids = (0 until cfg.getJSONArray("cats").length()).map { cfg.getJSONArray("cats").getJSONObject(it).optString("id") }
                val fresh = Catalog.placeOf(cfg) == null // a first town gets local and state news
                pendingUnit?.let { cfg.put("tempUnit", it) }
                Store.sanitize(Catalog.change(cfg, place, newPlace = true, local = fresh || "local" in ids, regional = fresh || "regional" in ids))
            }.getOrNull()
            runOnUiThread {
                if (config == null) { status.text = "Couldn't save. Check your connection and try again."; return@runOnUiThread }
                Store.saveConfig(this, config)
                Widgets.updateAll(this)
                RefreshJob.schedule(this)
                Toast.makeText(this, "Town: ${place.label}", Toast.LENGTH_SHORT).show()
                finish()
            }
        }
    }
}
