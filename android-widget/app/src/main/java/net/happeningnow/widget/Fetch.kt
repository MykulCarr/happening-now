package net.happeningnow.widget

import android.text.Html
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.time.OffsetDateTime
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Collections
import java.util.Locale
import kotlin.concurrent.thread

/**
 * Network reads. The same sources the website uses: Open-Meteo for weather,
 * and thegnus.net's own Worker for feeds and quotes — so publishers see
 * the Worker, never this phone. Call from a background thread only.
 */
object Fetch {
    const val SITE = "https://thegnus.net" // since 1.12; thegnus.net goes 2027-04-09

    // A category's list is the newest PER_SOURCE stories from each of its
    // sources, newest first, capped: enough to scroll, not endless.
    private const val PER_SOURCE = 4
    private const val MAX_HEADLINES = 30

    private fun get(url: String): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.setRequestProperty("User-Agent", "happening-now-widget/1.0 (Android)") // identify honestly
        try {
            if (conn.responseCode != 200) throw IOException("HTTP ${conn.responseCode} for $url")
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    /** A plain GET, for Catalog's reads of the site's catalogs and the geocoders. */
    fun getText(url: String) = get(url)

    /**
     * A POST of plain text (the sync service reads JSON sent as text/plain).
     * Returns the status and body, error statuses included: Follow needs to
     * tell "no such code" (404) from "couldn't reach it".
     */
    fun post(url: String, body: String): Pair<Int, String> {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.requestMethod = "POST"
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "text/plain")
        conn.setRequestProperty("User-Agent", "happening-now-widget/1.0 (Android)") // the sync service lets this read
        try {
            conn.outputStream.use { it.write(body.toByteArray()) }
            val code = conn.responseCode
            val stream = if (code < 400) conn.inputStream else conn.errorStream
            return code to (stream?.bufferedReader()?.use { it.readText() } ?: "")
        } finally {
            conn.disconnect()
        }
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")

    /** { temp, code, hi, lo } for the saved location, or null if none is set. */
    fun weather(cfg: JSONObject): JSONObject? {
        if (!cfg.has("lat")) return null
        // Seven hourly slots (now + six) and six days (today + five).
        val d = JSONObject(get(
            "https://api.open-meteo.com/v1/forecast?latitude=${cfg.getDouble("lat")}&longitude=${cfg.getDouble("lon")}" +
                "&current=temperature_2m,weather_code,is_day,apparent_temperature,wind_speed_10m,wind_direction_10m" +
                "&hourly=temperature_2m,weather_code,is_day,precipitation_probability&forecast_hours=7" +
                "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunset&forecast_days=6" +
                "&temperature_unit=${cfg.optString("tempUnit", "fahrenheit")}" +
                "&wind_speed_unit=${if (cfg.optString("tempUnit") == "celsius") "kmh" else "mph"}&timezone=auto"))
        val now = d.getJSONObject("current")
        val day = d.getJSONObject("daily")
        val out = JSONObject()
            .put("temp", now.getDouble("temperature_2m"))
            .put("code", now.getInt("weather_code"))
            .put("day", now.optInt("is_day", 1) == 1)
            .put("at", System.currentTimeMillis())
            .put("hi", day.getJSONArray("temperature_2m_max").getDouble(0))
            .put("lo", day.getJSONArray("temperature_2m_min").getDouble(0))
        // The tablet's detail row. Each is left out if Open-Meteo didn't send it.
        if (now.has("apparent_temperature")) out.put("feels", now.getDouble("apparent_temperature"))
        if (now.has("wind_speed_10m")) out.put("wind", now.getDouble("wind_speed_10m")).put("windDir", now.optDouble("wind_direction_10m"))
            .put("windUnit", if (cfg.optString("tempUnit") == "celsius") "km/h" else "mph")
        runCatching { out.put("rain", d.getJSONObject("hourly").getJSONArray("precipitation_probability").getInt(0)) } // this hour
        runCatching { out.put("sunset", day.getJSONArray("sunset").getString(0).substring(11, 16)) } // "17:04", local

        // The forecast is a nicety: if its part of the answer is missing or
        // odd, the current conditions above still stand.
        runCatching {
            val hourly = d.getJSONObject("hourly")
            val hours = JSONArray()
            for (i in 1 until minOf(7, hourly.getJSONArray("time").length())) {
                val hour = hourly.getJSONArray("time").getString(i).substring(11, 13).toInt() // "2026-11-15T16:00", local time
                hours.put(JSONObject()
                    .put("t", "${if (hour % 12 == 0) 12 else hour % 12}${if (hour < 12) "a" else "p"}")
                    .put("temp", hourly.getJSONArray("temperature_2m").getDouble(i))
                    .put("code", hourly.getJSONArray("weather_code").getInt(i))
                    .put("day", hourly.getJSONArray("is_day").getInt(i) == 1))
            }
            val days = JSONArray()
            for (i in 1 until minOf(6, day.getJSONArray("time").length())) {
                days.put(JSONObject()
                    .put("name", java.time.LocalDate.parse(day.getJSONArray("time").getString(i)).dayOfWeek
                        .getDisplayName(java.time.format.TextStyle.SHORT, Locale.US))
                    .put("code", day.getJSONArray("weather_code").getInt(i))
                    .put("hi", day.getJSONArray("temperature_2m_max").getDouble(i))
                    .put("lo", day.getJSONArray("temperature_2m_min").getDouble(i)))
            }
            out.put("hours", hours).put("days", days)
        }
        return out
    }

    /**
     * The most severe active weather alert for the saved place, as its name
     * ("Winter Storm Warning"), or "" when there is none. From the US National
     * Weather Service, the site's source for alerts too. It only covers the US:
     * elsewhere it answers with an error, which callers treat as "no news".
     */
    fun alert(cfg: JSONObject): String {
        if (!cfg.has("lat")) return ""
        val point = String.format(Locale.US, "%.4f,%.4f", cfg.getDouble("lat"), cfg.getDouble("lon"))
        val features = JSONObject(get("https://api.weather.gov/alerts/active?point=$point")).optJSONArray("features") ?: return ""
        val order = listOf("Extreme", "Severe", "Moderate", "Minor")
        return (0 until features.length()).map { features.getJSONObject(it).getJSONObject("properties") }
            .minByOrNull { order.indexOf(it.optString("severity")).let { rank -> if (rank < 0) order.size else rank } }
            ?.optString("event").orEmpty()
    }

    /** What the site currently offers for download: { versionCode, versionName }. */
    fun latestVersion() = JSONObject(get("$SITE/assets/widget-app/version.json"))

    /** [{ sym, price, pct }] in watchlist order; symbols with no quote are skipped. */
    fun quotes(symbols: JSONArray): JSONArray {
        val out = JSONArray()
        if (symbols.length() == 0) return out
        val list = (0 until symbols.length()).map { symbols.getString(it) }
        val quotes = JSONObject(get("$SITE/v1/stocks/quotes?symbols=${enc(list.joinToString(","))}")).getJSONObject("quotes")
        for (sym in list) {
            val q = quotes.optJSONObject(sym) ?: continue
            if (q.has("price")) out.put(JSONObject().put("sym", sym).put("price", q.getDouble("price"))
                .put("chg", q.optDouble("change", 0.0)).put("pct", q.optDouble("changePercent", 0.0)))
        }
        return out
    }

    /**
     * The newest headlines across one category's feeds, newest first:
     * [{ source, title, url, t }]. Feeds are read in parallel; one that fails
     * is skipped. Empty if every feed failed.
     */
    fun headlines(category: JSONObject, perSource: Int = PER_SOURCE): JSONArray {
        val feeds = category.getJSONArray("feeds")
        val all = Collections.synchronizedList(mutableListOf<JSONObject>())
        (0 until feeds.length()).map { i ->
            thread {
                try {
                    val feed = feeds.getJSONObject(i)
                    all.addAll(parseFeed(get("$SITE/v1/rss/raw?url=${enc(feed.getString("rss"))}"), feed.optString("name"), perSource))
                } catch (_: Exception) { /* a dead feed just contributes nothing */ }
            }
        }.forEach { it.join() }

        val out = JSONArray()
        all.distinctBy { it.getString("title") }.sortedByDescending { it.getLong("t") }.take(MAX_HEADLINES).forEach { out.put(it) }
        return out
    }

    // ---- feed parsing -------------------------------------------------------
    // Done with patterns rather than an XML parser on purpose: real feeds are
    // often not well-formed (a bare & in a title), and a strict parser throws
    // away the whole feed for one bad character. RSS uses <item>, Atom <entry>.
    private val OPTS = setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE)
    private val ITEM = Regex("<(item|entry)[\\s>].*?</\\1\\s*>", OPTS)
    private val LINK_HREF = Regex("<link[^>]*href=[\"']([^\"']+)[\"']", OPTS)
    private val ENTITY = Regex("&(#\\d+|#x[0-9a-f]+|[a-z]+);", RegexOption.IGNORE_CASE)

    private fun tag(block: String, name: String) =
        Regex("<$name(?:\\s[^>]*)?>(.*?)</$name\\s*>", OPTS).find(block)?.groupValues?.get(1)

    /** Strip CDATA and markup, decode entities (twice: some feeds double-encode). */
    private fun clean(raw: String): String {
        var s = raw.replace("<![CDATA[", "").replace("]]>", "")
        repeat(2) { if (it == 0 || ENTITY.containsMatchIn(s)) s = Html.fromHtml(s, Html.FROM_HTML_MODE_LEGACY).toString() }
        return s.replace(Regex("\\s+"), " ").trim()
    }

    private fun parseFeed(xml: String, source: String, perSource: Int): List<JSONObject> =
        // Every item, not the first few: some feeds aren't in date order. Taking
        // 8 before sorting showed the Guardian's world feed as one fresh story
        // and three from days before (2026-12-07). The site proxy sends at most 30.
        ITEM.findAll(xml).mapNotNull { m ->
            val block = m.value
            val title = tag(block, "title")?.let(::clean).orEmpty()
            val link = tag(block, "link")?.let(::clean)?.takeIf { it.startsWith("http") }
                ?: LINK_HREF.find(block)?.groupValues?.get(1)?.let(::clean).orEmpty()
            val date = tag(block, "pubDate") ?: tag(block, "updated") ?: tag(block, "published") ?: tag(block, "dc:date")
            if (title.isEmpty() || !link.startsWith("http")) null
            else JSONObject().put("source", source).put("title", title).put("url", link).put("t", parseDate(date))
        }.toList().sortedByDescending { it.getLong("t") }.take(perSource)

    /** Feed dates come in two families (RFC 822 and ISO 8601); 0 when unreadable. */
    private fun parseDate(raw: String?): Long {
        val s = raw?.let(::clean).orEmpty()
        if (s.isEmpty()) return 0
        try { return OffsetDateTime.parse(s).toInstant().toEpochMilli() } catch (_: Exception) {}
        try { return ZonedDateTime.parse(s, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant().toEpochMilli() } catch (_: Exception) {}
        try { return SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US).parse(s)!!.time } catch (_: Exception) {}
        return 0
    }
}
