package net.happeningnow.widget

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * The five market lists the site's ticker offers (assets/ticker-markets.js),
 * fetched the same way: the symbols from Yahoo through the site's proxy, the
 * prices from the site's own cached quotes. Yahoo's screener lists carry a
 * company name; its trending list and the watchlist don't, and none is made up.
 */
object Markets {
    data class Kind(val id: String, val label: String, val url: String?)

    private const val SCREENER = "https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?count=10&scrIds="
    val KINDS = listOf(
        Kind("watch", "Watchlist", null),
        Kind("trending", "Trending", "https://query1.finance.yahoo.com/v1/finance/trending/US?count=10"),
        Kind("active", "Most active", SCREENER + "most_actives"),
        Kind("gainers", "Gainers", SCREENER + "day_gainers"),
        Kind("losers", "Losers", SCREENER + "day_losers"),
    )
    private const val YAHOO_HEADLINES = "https://feeds.finance.yahoo.com/rss/2.0/headline?region=US&lang=en-US&s="
    private const val FRESH_MS = 5 * 60 * 1000L // the site's quote cache is five minutes too

    fun kind(id: String) = KINDS.firstOrNull { it.id == id } ?: KINDS[0]

    // ---- which list is showing ----------------------------------------------
    // The widget's market panel and the 4x2 ticker each remember their own.
    private fun prefs(c: Context) = c.getSharedPreferences("hn", Context.MODE_PRIVATE)
    fun selected(c: Context, key: String = "marketList") = kind(prefs(c).getString(key, "watch")!!)
    fun select(c: Context, id: String, key: String = "marketList") { prefs(c).edit().putString(key, kind(id).id).commit() }
    fun step(c: Context) = select(c, KINDS[(KINDS.indexOf(selected(c)) + 1) % KINDS.size].id)

    // ---- cached rows -----------------------------------------------------------
    /** [{ sym, name, price, chg, pct }] for a list, or null if never fetched. */
    fun rows(c: Context, id: String): JSONArray? =
        if (id == "watch") Store.cache(c).optJSONArray("quotes") else Store.cache(c).optJSONObject("lists")?.optJSONObject(id)?.optJSONArray("items")

    fun isStale(c: Context, id: String) = id != "watch" &&
        System.currentTimeMillis() - (Store.cache(c).optJSONObject("lists")?.optJSONObject(id)?.optLong("at") ?: 0) > FRESH_MS

    // ---- fetching (background thread only) -------------------------------------
    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    /** Fetch one of the Yahoo lists and store it; the watchlist is RefreshJob's job. */
    fun refresh(c: Context, id: String) {
        val kind = kind(id)
        if (kind.url == null) return
        val found = JSONObject(Fetch.getText("${Fetch.SITE}/v1/rss/raw?url=${enc(kind.url)}"))
            .optJSONObject("finance")?.optJSONArray("result")?.optJSONObject(0)?.optJSONArray("quotes") ?: return
        val names = linkedMapOf<String, String>()
        for (k in 0 until minOf(found.length(), 10)) found.getJSONObject(k).let { q ->
            val sym = q.optString("symbol").substringAfterLast(":").trim().uppercase()
            if (sym.isNotEmpty()) names[sym] = q.optString("shortName")
        }
        val priced = Fetch.quotes(JSONArray(names.keys.toList()))
        for (k in 0 until priced.length()) priced.getJSONObject(k).let { it.put("name", names[it.optString("sym")].orEmpty()) }
        Store.updateCache(c) { cache ->
            val lists = cache.optJSONObject("lists") ?: JSONObject().also { cache.put("lists", it) }
            lists.put(id, JSONObject().put("at", System.currentTimeMillis()).put("items", priced))
        }
    }

    /** Market news for a list: Yahoo's headline feed for its symbols, like the site's ticker. */
    fun news(c: Context, id: String): JSONArray {
        val symbols = (rows(c, id) ?: JSONArray()).let { r -> (0 until r.length()).map { r.getJSONObject(it).optString("sym") } }
            .filter { !(it.length >= 5 && it.endsWith("X")) } // funds have prices but no headlines
        if (symbols.isEmpty()) return JSONArray()
        val feed = JSONObject().put("name", "Yahoo Finance").put("rss", YAHOO_HEADLINES + symbols.joinToString(",") { enc(it) })
        return Fetch.headlines(JSONObject().put("feeds", JSONArray().put(feed)), perSource = 10)
    }
}
