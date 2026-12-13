package net.happeningnow.widget

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import android.text.format.DateUtils
import android.util.Base64
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

/**
 * The app's main screen, reached from its icon or the widget's gear
 * (redesigned 2026-12-10 from the mock-up "Widget app settings").
 *
 * One rule: the app holds the settings. Town, News and Watchlist each open
 * their own small screen and save at once. Copying from the site is a
 * one-time import, and the screen says when it last happened. Or, with the
 * site's sync code, the app follows the site by itself (Follow.kt); then
 * those three rows open the site instead.
 *
 * It also receives the settings link the site sends back. Site settings
 * travel phone-to-phone inside that link; no server sees them.
 */
class SetupActivity : Activity() {
    private lateinit var column: Column

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        draw()
        receive(intent)
    }

    // The app was already open when the settings link arrived.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        receive(intent)
    }

    private fun draw() {
        column = Column(this)
        column.title("The Gnus widget")

        // Installed from the site rather than a store, so updating is a
        // download: the page it opens has the newest version.
        Store.updateAvailable(this)?.let { version ->
            val card = column.card()
            column.note("Version $version is on the site. Installing it over this one keeps your settings.", card, 14f, R.color.text)
            column.button("Get it", into = card) { startActivity(Site.intent(this, "${Fetch.SITE}/android")) }
        }

        val cfg = Store.config(this)
        val following = Store.followCode(this) != null
        column.section("Your widget shows")
        val what = column.card()
        val unit = if (cfg.optString("tempUnit") == "celsius") "°C" else "°F"
        val cats = Store.categories(this).joinToString(", ") { prettyLabel(it.optString("id"), it.optString("label")) }
        val symbols = cfg.getJSONArray("symbols").let { s -> (0 until s.length()).joinToString(", ") { s.getString(it) } }
        // Following the site: these are changed there, so the rows open it.
        fun open(screen: Class<*>, sitePage: String): () -> Unit =
            if (following) { { startActivity(Site.intent(this, "${Fetch.SITE}$sitePage")) } }
            else { { startActivity(Intent(this, screen)) } }
        column.row(what, "Town", "${cfg.optString("place").ifEmpty { "Not set" }} · $unit", open(TownActivity::class.java, "/settings#weather-location"))
        column.row(what, "News", cats, open(NewsActivity::class.java, "/settings#news"))
        column.row(what, "Watchlist", symbols.ifEmpty { "Empty" }, open(WatchlistActivity::class.java, "/settings#stocks"))
        column.note(if (following) "Following your site settings: change these on thegnus.net and the widget picks them up at its next refresh."
            else if (!Store.isSetUp(this)) "Not set up yet: until you pick a town the widget shows national and world headlines and no weather."
            else "Change anything here and the widget updates right away.")

        column.section("From thegnus.net")
        val site = column.card()
        if (following) {
            val at = Store.followAt(this)
            column.note("Keeping in step with your site settings by sync code." +
                (if (at > 0) " Last checked ${DateUtils.getRelativeTimeSpanString(at)}." else ""), site, 15f, R.color.text)
            column.row(site, "Sync code", "Sync now, or stop following", { startActivity(Intent(this, FollowActivity::class.java)) })
        } else {
            val copied = Store.copiedAt(this)
            column.note(if (copied > 0) "Copied from the site ${DateUtils.formatDateTime(this, copied, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_MONTH)}."
                else "Already use the site on this phone? Bring your town, news and watchlist over.", site, 15f, R.color.text)
            // The scheme tells the page which build to send back to (beta or real).
            column.button(if (copied > 0) "Copy my site settings again" else "Copy my site settings", Column.Kind.OUTLINE, site) {
                startActivity(Site.intent(this, "${Fetch.SITE}/widget?w=all&send=${getString(R.string.scheme)}&k=${Store.pairingCode(this)}"))
            }
            column.note("Opens the site: tap “Send to phone widget” there. It replaces the town, news and watchlist above; whatever you change here stays until you copy again.", site)
            column.row(site, "Automatic", "Keep in step with the site", { startActivity(Intent(this, FollowActivity::class.java)) })
        }

        // Each takes effect at once, and applies to every widget from this app.
        fun flagged(key: String, on: Boolean) { Store.setFlag(this, key, on); Widgets.updateAll(this) }
        column.section("Look")
        val look = column.card()
        column.toggle(look, "Show the watchlist", on = !Store.flag(this, "hideWatch")) { flagged("hideWatch", !it) }
        column.toggle(look, "Roomy headlines", "Each on its own tile, bigger text, fewer at once", Store.flag(this, "roomy")) { flagged("roomy", it) }
        column.toggle(look, "See-through background", on = Store.flag(this, "clearBg")) { flagged("clearBg", it) }
        column.toggle(look, "Open stories in my browser", "Instead of the app's reader", Store.flag(this, "browserLinks")) { flagged("browserLinks", it) }

        // What the 4x2 ticker shows, as on the site's news ticker. Some
        // home-screen apps (Smart Launcher) never turn its pages; the phone's own does.
        column.section("4×2 ticker")
        val ticker = column.card()
        val marketsChanged = { Widgets.updateAll(this); RefreshJob.schedule(this, full = false, markets = true) }
        column.segmented(listOf("news" to "Headlines", "prices" to "Prices", "marketnews" to "Market news"), Store.tickerShows(this), ticker) {
            Store.setTickerShows(this, it); marketsChanged()
        }
        column.note("Prices and market news come from:", ticker)
        column.chips(Markets.KINDS.map { it.id to it.label }, Markets.selected(this, "tickerList").id, ticker) {
            Markets.select(this, it, "tickerList"); marketsChanged()
        }
        column.toggle(ticker, "One item at a time", "Changing every 8 seconds", Store.flag(this, "ticker")) { flagged("ticker", it) }

        column.section("Data")
        val data = column.card()
        column.note("Refresh every", data, 15f, R.color.text)
        column.segmented(listOf("30" to "30 minutes", "60" to "Hour"), if (Store.flag(this, "hourly")) "60" else "30", data) { flagged("hourly", it == "60") }
        column.toggle(data, "Save data", "Only fetch the news category on screen", Store.flag(this, "saveData")) { flagged("saveData", it) }
        column.note("On the full-page widget the weather, the headlines and the markets each fold away: tap the small arrow beside each. They all start open.")

        column.section("Add a widget")
        val sizes = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        column.root.addView(sizes)
        listOf(Triple("Small", "Time, weather", SmallWidget::class.java), Triple("Medium", "+ top stories", MediumWidget::class.java),
            Triple("Full page", "+ watchlist", LargeWidget::class.java)).forEachIndexed { i, (name, sub, widget) ->
            val tile = column.card(LinearLayout(this))
            (tile.parent as LinearLayout).removeView(tile)
            tile.gravity = Gravity.CENTER_HORIZONTAL
            tile.setPadding(column.dp(8), column.dp(14), column.dp(8), column.dp(14))
            tile.addView(TextView(this).apply { text = name; textSize = 15f; setTextColor(getColor(R.color.text)); typeface = android.graphics.Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER })
            tile.addView(TextView(this).apply { text = sub; textSize = 12f; setTextColor(getColor(R.color.muted)); gravity = Gravity.CENTER })
            tile.isClickable = true; tile.contentDescription = "Add the $name widget"
            tile.setOnClickListener { pin(widget) }
            sizes.addView(tile, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { if (i > 0) marginStart = column.dp(8) })
        }
        column.note("Tap one, then choose where it goes. Any widget can be resized later; or long-press your home screen and choose Widgets.")
        // Which version this is, so a reader can tell whether the update took.
        val version = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull()
        if (version != null) column.note("The Gnus Widget, version $version")
        column.show()
    }

    /** "NATIONAL" to "National", "LOCAL · JACKSON, MI" to "Local". */
    private fun prettyLabel(id: String, label: String) = when (id) {
        "international" -> "World"
        "regional" -> "State"
        else -> label.substringBefore(" ·").lowercase().replaceFirstChar { it.uppercase() }
    }

    private fun describe(cfg: JSONObject) =
        "${cfg.optString("place").ifEmpty { "no location" }} · ${cfg.getJSONArray("cats").length()} news categories · ${cfg.getJSONArray("symbols").length()} stocks"

    /** A settings link looks like scheme://setup?k=<pairing code>&d=<base64 of the settings JSON>. */
    private fun receive(intent: Intent) {
        val packed = intent.data?.takeIf { intent.action == Intent.ACTION_VIEW }?.getQueryParameter("d") ?: return
        val config = try {
            Store.sanitize(JSONObject(String(Base64.decode(packed, Base64.URL_SAFE), Charsets.UTF_8)))
        } catch (_: Exception) { null }
        if (config == null) {
            Toast.makeText(this, "Couldn't read those settings.", Toast.LENGTH_LONG).show()
            return
        }
        fun apply() {
            Store.saveConfig(this, config)
            Widgets.updateAll(this)
            RefreshJob.schedule(this)
            draw()
        }
        // A link carrying our pairing code came from the site we paired with:
        // apply it and step out of the way, back to wherever the tap was made.
        if (intent.data?.getQueryParameter("k") == Store.pairingCode(this)) {
            apply()
            Toast.makeText(this, "Widget updated", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        // Anything else: ask first. Any app or web page can open this link, so
        // a link alone must never silently replace what the widget shows.
        AlertDialog.Builder(this)
            .setTitle("Use these settings?")
            .setMessage(describe(config))
            .setPositiveButton("Use them") { _, _ -> apply() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun pin(widget: Class<*>) {
        val mgr = getSystemService(AppWidgetManager::class.java)
        if (mgr.isRequestPinAppWidgetSupported) mgr.requestPinAppWidget(ComponentName(this, widget), null, null)
        else Toast.makeText(this, "Long-press your home screen and choose Widgets.", Toast.LENGTH_LONG).show()
    }
}
