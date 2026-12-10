package net.happeningnow.widget

import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Setting the widget up without the website. The choices are made on the
 * app's own screens (Town, News, Watchlist); this turns them into the same
 * settings the site would have sent, using the site's own public catalogs (the files behind its
 * source pickers), so a stranger gets the same curated, free-to-read outlets.
 *
 * Everything here is a network read; call from a background thread.
 */
object Catalog {
    class Place(val city: String, val state: String, val region: String, val lat: Double, val lon: Double) {
        /** "Jackson, MI" in the US, "Lyon, Auvergne-Rhône-Alpes" elsewhere. */
        val label get() = listOf(city, state.ifEmpty { region }).filter { it.isNotEmpty() }.joinToString(", ")
    }

    class Topic(val id: String, val label: String, val title: String)

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
    private fun json(url: String) = JSONObject(Fetch.getText(url))

    /**
     * Places matching a ZIP code or a town name ("Jackson", "Jackson MI").
     * ZIPs go to zippopotam.us and names to Open-Meteo's geocoder: the same
     * two services the website uses for the same job.
     */
    fun findPlaces(query: String): List<Place> {
        val q = query.trim()
        if (Regex("\\d{5}").matches(q)) {
            val place = json("https://api.zippopotam.us/us/$q").getJSONArray("places").getJSONObject(0)
            val state = place.optString("state abbreviation")
            return listOf(Place(place.optString("place name"), state, STATES[state].orEmpty(),
                place.getString("latitude").toDouble(), place.getString("longitude").toDouble()))
        }
        // "Jackson MI" / "Jackson, MI": search the town, keep that state's matches.
        val words = q.split(Regex("[,\\s]+")).filter { it.isNotEmpty() }
        val wantState = words.lastOrNull()?.uppercase()?.takeIf { words.size > 1 && it in STATES }
        val name = if (wantState != null) words.dropLast(1).joinToString(" ") else q
        val results = json("https://geocoding-api.open-meteo.com/v1/search?name=${enc(name)}&count=10&language=en&format=json")
            .optJSONArray("results") ?: return emptyList()
        return (0 until results.length()).map { results.getJSONObject(it) }.map { r ->
            val region = r.optString("admin1")
            val state = if (r.optString("country_code") == "US") STATES.entries.firstOrNull { it.value == region }?.key.orEmpty() else ""
            Place(r.optString("name"), state, if (state.isEmpty()) listOf(region, r.optString("country")).filter { it.isNotEmpty() }.joinToString(", ") else region,
                r.getDouble("latitude"), r.getDouble("longitude"))
        }.filter { wantState == null || it.state == wantState }.take(5)
    }

    /** Every topic the site offers, in the site's order. */
    fun topics(): List<Topic> {
        val all = json("${Fetch.SITE}/data/topic-sources.json").getJSONObject("topics")
        return all.keys().asSequence().map { id ->
            val t = all.getJSONObject(id)
            Topic(id, t.optString("label", id.uppercase()), t.optString("title", t.optString("label", id)))
        }.toList()
    }

    /** Where a saved setup is: "Jackson, MI" plus its coordinates, back as a Place. */
    fun placeOf(cfg: JSONObject): Place? {
        val had = cfg.optString("place")
        if (!cfg.has("lat") || had.isEmpty()) return null
        val state = had.substringAfterLast(", ", "").takeIf { it in STATES }.orEmpty()
        return Place(had.substringBefore(","), state, if (state.isEmpty()) had.substringAfter(", ", "") else STATES[state].orEmpty(),
            cfg.getDouble("lat"), cfg.getDouble("lon"))
    }

    private fun category(id: String, label: String, entries: List<JSONObject>): JSONObject? {
        val feeds = JSONArray()
        entries.distinctBy { it.optString("rss").lowercase() }.take(8).forEach {
            feeds.put(JSONObject().put("name", it.optString("name").substringBefore(" (").trim()).put("rss", it.optString("rss")))
        }
        return if (feeds.length() > 0) JSONObject().put("id", id).put("label", label).put("feeds", feeds) else null
    }

    private fun entries(block: JSONObject?): List<JSONObject> {
        val list = block?.optJSONArray("entries") ?: return emptyList()
        return (0 until list.length()).map { list.getJSONObject(it) }
    }

    /** Local and state news for a place the site covers: none for anywhere else. */
    fun localCategories(place: Place?): Map<String, JSONObject> {
        if (place == null || place.state.isEmpty()) return emptyMap()
        val state = json("${Fetch.SITE}/data/local-stations.json").getJSONObject("states").optJSONObject(place.state) ?: return emptyMap()
        val statewide = entries(state.optJSONObject("_state"))
        // The town's own outlets first, then statewide ones, as on the site.
        return listOfNotNull(
            category("local", "LOCAL · ${place.label.uppercase()}", entries(state.optJSONObject(place.city.lowercase())) + statewide),
            category("regional", "REGIONAL · ${STATES[place.state].orEmpty().uppercase()}", statewide),
        ).associateBy { it.getString("id") }
    }

    /** National and international: the site's default outlets. */
    private fun defaultCategories(): List<JSONObject> {
        val sources = json("${Fetch.SITE}/data/news-sources.json").getJSONArray("sources")
        val defaults = (0 until sources.length()).map { sources.getJSONObject(it) }.filter { it.optBoolean("default") }
        return listOfNotNull(
            category("national", "NATIONAL", defaults.filter { it.optString("scope") == "national" }),
            category("international", "INTERNATIONAL", defaults.filter { it.optString("scope") == "international" }),
        )
    }

    /**
     * The same settings with one part changed, in the shape Store.sanitize
     * expects. Categories that stay keep their outlets (they may be the ones
     * picked on the site); new ones come from the site's catalogs.
     *  - place: a new town (local and state news follow it), or keep the old.
     *  - local / regional: whether those two categories are wanted.
     *  - topics: the topic ids wanted, or null to keep the current ones.
     * National and international are always there.
     */
    fun change(cfg: JSONObject, place: Place? = placeOf(cfg), newPlace: Boolean = false,
               local: Boolean = true, regional: Boolean = true, topics: List<String>? = null): JSONObject {
        val had = (0 until cfg.getJSONArray("cats").length()).map { cfg.getJSONArray("cats").getJSONObject(it) }.associateBy { it.optString("id") }
        val cats = JSONArray()
        val near = if (newPlace || (local && "local" !in had) || (regional && "regional" !in had)) localCategories(place) else had
        if (local) near["local"]?.let { cats.put(it) }
        if (regional) near["regional"]?.let { cats.put(it) }
        val base = listOf("national", "international")
        if (base.all { it in had }) base.forEach { cats.put(had[it]) } else defaultCategories().forEach { cats.put(it) }
        val wanted = topics ?: had.keys.filter { it !in base && it != "local" && it != "regional" }
        if (wanted.isNotEmpty()) {
            val all = json("${Fetch.SITE}/data/topic-sources.json").getJSONObject("topics")
            // In the site's order, so the widget's tabs match the news page's.
            for (id in all.keys().asSequence().filter { it in wanted }) {
                val t = all.getJSONObject(id)
                (had[id] ?: category(id, t.optString("label", id.uppercase()), entries(t)))?.let { cats.put(it) }
            }
            // Anything the site sent that the catalog doesn't list is kept as it came.
            wanted.filter { !all.has(it) }.forEach { id -> had[id]?.let { cats.put(it) } }
        }
        val out = JSONObject(cfg.toString()).put("source", "app").put("cats", cats)
        if (place != null) out.put("place", place.label).put("lat", place.lat).put("lon", place.lon)
        else { out.put("place", ""); out.remove("lat"); out.remove("lon") }
        return out
    }

    /** A first setup from nothing: national and world news, nothing else yet. */
    fun starter() = change(JSONObject().put("cats", JSONArray()).put("symbols", JSONArray()).put("cat", "national")
        .put("tempUnit", "fahrenheit").put("place", ""), place = null, local = false, regional = false, topics = emptyList())

    /**
     * Stocks, funds and coins matching a name or symbol, from Yahoo's search
     * (as the site's watchlist search does), through the site's proxy so
     * Yahoo sees the site, not this phone. (symbol, "Name · Exchange") pairs.
     */
    fun findSymbols(query: String): List<Pair<String, String>> {
        val yahoo = "https://query1.finance.yahoo.com/v1/finance/search?q=${enc(query.trim())}&quotesCount=10&newsCount=0&lang=en-US&region=US"
        val quotes = json("${Fetch.SITE}/v1/rss/raw?url=${enc(yahoo)}").optJSONArray("quotes") ?: return emptyList()
        return (0 until quotes.length()).map { quotes.getJSONObject(it) }.filter { it.optString("symbol").isNotEmpty() }.map {
            it.getString("symbol") to listOf(it.optString("shortname").ifEmpty { it.optString("longname") }, it.optString("exchDisp")).filter { s -> s.isNotEmpty() }.joinToString(" · ")
        }.take(8)
    }

    /**
     * The town at a GPS position, from BigDataCloud's free client lookup (the
     * same service the site uses for this). Null if it can't say.
     */
    fun placeAt(lat: Double, lon: Double): Place? {
        val r = json("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=$lat&longitude=$lon&localityLanguage=en")
        val city = r.optString("city").ifEmpty { r.optString("locality") }.ifEmpty { return null }
        val us = r.optString("countryCode") == "US"
        val state = if (us) r.optString("principalSubdivisionCode").removePrefix("US-") else ""
        return Place(city, state.takeIf { it in STATES }.orEmpty(),
            if (us) r.optString("principalSubdivision") else listOf(r.optString("principalSubdivision"), r.optString("countryName")).filter { it.isNotEmpty() }.joinToString(", "),
            lat, lon)
    }

    /** US states and DC, for matching "MI" in a search and labelling regional news. */
    val STATES = mapOf(
        "AL" to "Alabama", "AK" to "Alaska", "AZ" to "Arizona", "AR" to "Arkansas", "CA" to "California",
        "CO" to "Colorado", "CT" to "Connecticut", "DE" to "Delaware", "DC" to "District of Columbia",
        "FL" to "Florida", "GA" to "Georgia", "HI" to "Hawaii", "ID" to "Idaho", "IL" to "Illinois",
        "IN" to "Indiana", "IA" to "Iowa", "KS" to "Kansas", "KY" to "Kentucky", "LA" to "Louisiana",
        "ME" to "Maine", "MD" to "Maryland", "MA" to "Massachusetts", "MI" to "Michigan", "MN" to "Minnesota",
        "MS" to "Mississippi", "MO" to "Missouri", "MT" to "Montana", "NE" to "Nebraska", "NV" to "Nevada",
        "NH" to "New Hampshire", "NJ" to "New Jersey", "NM" to "New Mexico", "NY" to "New York",
        "NC" to "North Carolina", "ND" to "North Dakota", "OH" to "Ohio", "OK" to "Oklahoma", "OR" to "Oregon",
        "PA" to "Pennsylvania", "RI" to "Rhode Island", "SC" to "South Carolina", "SD" to "South Dakota",
        "TN" to "Tennessee", "TX" to "Texas", "UT" to "Utah", "VT" to "Vermont", "VA" to "Virginia",
        "WA" to "Washington", "WV" to "West Virginia", "WI" to "Wisconsin", "WY" to "Wyoming",
    )
}
