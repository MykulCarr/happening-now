package net.happeningnow.widget

import android.app.Activity
import android.content.Intent


/**
 * A screen opened from the main settings screen (Town, News, Watchlist,
 * Keep in step). The main screen closes itself when left (noHistory, so Back
 * from a story never lands on it), so leaving one of these opens it again,
 * fresh, showing what just changed.
 */
abstract class SubScreen : Activity() {
    /**
     * The settings to change: the saved ones, or on a first setup the site's
     * default national and world outlets (the built-in fallback has only two
     * each). A network read on a first setup: call from a background thread.
     */
    protected fun editable() = if (Store.isSetUp(this)) Store.config(this) else Catalog.starter()

    override fun finish() {
        super.finish()
        startActivity(Intent(this, SetupActivity::class.java))
    }
}
