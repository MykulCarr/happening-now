package net.happeningnow.widget

import android.os.Bundle
import android.text.format.DateUtils
import android.widget.TextView
import android.widget.Toast
import kotlin.concurrent.thread

/**
 * Keep in step: follow the site's settings with its sync code (Follow.kt).
 * Not following: type the code. Following: sync now, or stop.
 */
class FollowActivity : SubScreen() {
    private lateinit var status: TextView

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        val column = Column(this)
        column.title("Keep in step", back = true)
        val card = column.card()

        if (Store.followCode(this) == null) {
            column.note("Use the site's sync code (on happening-now.net: Settings › System › Sync across devices). " +
                "With it the widget follows your site settings by itself: change your watchlist on the computer and the phone widget has it at its next refresh.",
                card, 15f, R.color.text)
            column.ask("Your sync code: 32 letters and numbers", "Follow my site settings", card) { code ->
                if (Follow.decode(code) == null) status.text = "That isn't a sync code. It has 32 letters and numbers."
                else run("Checking…") { Follow.pull(this, code, force = true) }
            }
        } else {
            val at = Store.followAt(this)
            column.note("Following your site settings." + (if (at > 0) " Last checked ${DateUtils.getRelativeTimeSpanString(at)}." else "") +
                " The widget checks for changes each time it refreshes.", card, 15f, R.color.text)
            column.button("Sync now", into = card) { run("Syncing…") { Follow.pull(this, force = true) } }
            column.button("Stop following", Column.Kind.DANGER, card) {
                Store.stopFollowing(this)
                Toast.makeText(this, "Stopped. The widget keeps the settings it has; change them here.", Toast.LENGTH_LONG).show()
                finish()
            }
        }
        status = column.note("", card, 14f, R.color.text)

        column.section("While following")
        column.note("Town, News and Watchlist open the site to change. The look, ticker and data options stay in this app.", size = 14f, colorId = R.color.text)
        column.note("Private the same way as on the site: your settings are encrypted with the code, the code never leaves your devices, and the app can only read them.")
        column.show()
    }

    private fun run(busy: String, work: () -> Follow.Outcome) {
        status.text = busy
        thread {
            val outcome = runCatching(work).getOrElse { Follow.Outcome(problem = "Couldn't reach the site just now.") }
            runOnUiThread {
                if (outcome.changed) { Widgets.updateAll(this); RefreshJob.schedule(this) }
                if (outcome.problem != null) { status.text = outcome.problem; return@runOnUiThread }
                Toast.makeText(this, if (outcome.changed) "Got your site settings. The widget is updating." else "Already up to date.", Toast.LENGTH_SHORT).show()
                finish()
            }
        }
    }
}
