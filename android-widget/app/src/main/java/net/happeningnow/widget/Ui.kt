package net.happeningnow.widget

import android.app.Activity
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.os.Build
import android.view.WindowInsets
import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.view.ViewGroup
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView

/**
 * The settings screens' building blocks, in the widget's colours: a title,
 * section headings, rounded cards holding tappable rows and switches,
 * segmented choices, chips and buttons. Built in code with Android's own
 * views (no libraries), as in the approved mock-up "Widget app settings".
 */
class Column(private val activity: Activity) {
    private val density = activity.resources.displayMetrics.density
    fun dp(n: Int) = (n * density).toInt()
    private fun color(id: Int) = activity.getColor(id)

    val root = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(24), dp(16), dp(32))
    }

    private fun <T : View> T.addTo(parent: LinearLayout): T {
        parent.addView(this, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        return this
    }

    private fun rounded(fill: Int, radius: Int, stroke: Int? = null) = GradientDrawable().apply {
        setColor(fill); cornerRadius = dp(radius).toFloat()
        if (stroke != null) setStroke(dp(2), stroke)
    }

    private fun text(s: String, size: Float, colorId: Int = R.color.text, bold: Boolean = false) = TextView(activity).apply {
        text = s; textSize = size; setTextColor(color(colorId))
        if (bold) typeface = Typeface.DEFAULT_BOLD
    }

    /** The screen's name, with a back arrow on every screen but the first. */
    fun title(s: String, back: Boolean = false) {
        val bar = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }.addTo(root)
        if (back) bar.addView(text("←", 24f).apply {
            gravity = Gravity.CENTER; contentDescription = "Back"
            minWidth = dp(48); minHeight = dp(48)
            setOnClickListener { activity.finish() }
        })
        bar.addView(text(s, 22f, bold = true).apply { setPadding(if (back) dp(4) else 0, 0, 0, 0) })
        bar.setPadding(0, 0, 0, dp(8))
        bar.minimumHeight = dp(56) // the same height with or without the arrow, so the title clears the status bar on every screen
    }

    /** A small heading above a card. */
    fun section(s: String) = text(s.uppercase(), 13f, R.color.muted, bold = true).apply {
        letterSpacing = 0.06f; setPadding(dp(4), dp(18), 0, dp(8))
    }.addTo(root)

    fun note(s: String, into: LinearLayout = root, size: Float = 13f, colorId: Int = R.color.muted) =
        text(s, size, colorId).apply { setPadding(dp(4), dp(6), dp(4), dp(6)); setLineSpacing(0f, 1.15f) }.addTo(into)

    /** A rounded panel; rows and switches go inside it. */
    fun card(into: LinearLayout = root) = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        background = rounded(color(R.color.tile), 18)
        setPadding(dp(16), dp(4), dp(16), dp(4))
    }.addTo(into)

    /** An empty block to fill in later (search results, a list). */
    fun group(into: LinearLayout = root) = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }.addTo(into)

    // A thin line between rows of a card.
    private fun divided(card: LinearLayout) {
        if (card.childCount > 0) card.addView(View(activity).apply { setBackgroundColor(color(R.color.divider)) },
            ViewGroup.LayoutParams.MATCH_PARENT, 1)
    }

    private fun line(card: LinearLayout) = LinearLayout(activity).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; minimumHeight = dp(56)
    }.also { divided(card); it.addTo(card) }

    /** "Town   Jackson, MI  ›": opens something. Returns the value, to update later. */
    fun row(card: LinearLayout, label: String, value: String, onTap: (() -> Unit)?, mark: String = "›"): TextView {
        val l = line(card)
        if (label.isNotEmpty()) l.addView(text(label, 16f, bold = true), LinearLayout.LayoutParams(dp(96), ViewGroup.LayoutParams.WRAP_CONTENT))
        val v = text(value, 15f, if (label.isEmpty()) R.color.text else R.color.muted).apply { maxLines = 2 }
        l.addView(v, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        if (onTap != null) {
            l.addView(text(mark, 22f, R.color.muted).apply { setPadding(dp(8), 0, 0, dp(2)) })
            l.isClickable = true; l.setOnClickListener { onTap() }
            l.contentDescription = "$label: $value"
        }
        return v
    }

    /** A label (and a smaller line under it) with an on/off switch. */
    fun toggle(card: LinearLayout, label: String, sub: String? = null, on: Boolean, onChange: (Boolean) -> Unit): Switch {
        val l = line(card)
        val words = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(8), dp(8), dp(8)) }
        words.addView(text(label, 15f))
        if (sub != null) words.addView(text(sub, 13f, R.color.muted))
        l.addView(words, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        return Switch(activity).apply {
            isChecked = on; contentDescription = label
            thumbTintList = ColorStateList(states, intArrayOf(color(R.color.brand), color(R.color.faint)))
            trackTintList = ColorStateList(states, intArrayOf(color(R.color.brand), color(R.color.divider)))
            setOnCheckedChangeListener { _, checked -> onChange(checked) }
        }.also { l.addView(it) }
    }

    /** Pick one of a few, side by side: (value, label) pairs. */
    fun segmented(options: List<Pair<String, String>>, selected: String, into: LinearLayout = root, onPick: (String) -> Unit) {
        val bar = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL; background = rounded(color(R.color.divider), 12); setPadding(dp(3), dp(3), dp(3), dp(3))
        }.addTo(into)
        (bar.layoutParams as LinearLayout.LayoutParams).setMargins(0, dp(6), 0, dp(6))
        val cells = options.map { (value, label) ->
            text(label, 14f, bold = true).apply {
                gravity = Gravity.CENTER; minHeight = dp(42); tag = value
                setOnClickListener { pick(bar, value); onPick(value) }
            }.also { bar.addView(it, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)) }
        }
        if (cells.isNotEmpty()) pick(bar, selected)
    }

    private fun pick(bar: LinearLayout, value: String) {
        for (i in 0 until bar.childCount) (bar.getChildAt(i) as TextView).apply {
            val on = tag == value
            background = if (on) rounded(color(R.color.card), 10) else null
            isSelected = on
        }
    }

    /** One of several, as a scrollable line of chips. */
    fun chips(options: List<Pair<String, String>>, selected: String, into: LinearLayout = root, onPick: (String) -> Unit) {
        val strip = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        into.addView(HorizontalScrollView(activity).apply { isHorizontalScrollBarEnabled = false; addView(strip) })
        options.forEach { (value, label) ->
            strip.addView(text(label, 14f, bold = true).apply {
                tag = value; gravity = Gravity.CENTER; minHeight = dp(40); setPadding(dp(14), 0, dp(14), 0)
                setOnClickListener { repaint(strip, value); onPick(value) }
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { setMargins(0, dp(6), dp(6), dp(6)) })
        }
        repaint(strip, selected)
    }

    private fun repaint(strip: LinearLayout, selected: String) {
        for (i in 0 until strip.childCount) (strip.getChildAt(i) as TextView).apply {
            val on = tag == selected
            background = rounded(color(if (on) R.color.brand else R.color.divider), 20)
            setTextColor(color(if (on) R.color.on_brand else R.color.text))
        }
    }

    enum class Kind { PRIMARY, OUTLINE, DANGER }

    fun button(label: String, kind: Kind = Kind.PRIMARY, into: LinearLayout = root, onTap: () -> Unit) =
        text(label, 15f, bold = true).apply {
            gravity = Gravity.CENTER; minHeight = dp(48); setPadding(dp(18), dp(10), dp(18), dp(10))
            when (kind) {
                Kind.PRIMARY -> { background = rounded(color(R.color.brand), 24); setTextColor(color(R.color.on_brand)) }
                Kind.OUTLINE -> { background = rounded(0, 24, color(R.color.brand)); setTextColor(color(R.color.brand)) }
                Kind.DANGER -> { background = rounded(0, 24, color(R.color.down)); setTextColor(color(R.color.down)) }
            }
            isClickable = true; setOnClickListener { onTap() }
        }.addTo(into).apply { (layoutParams as LinearLayout.LayoutParams).setMargins(0, dp(6), 0, dp(6)) }

    fun field(hint: String, value: String = "", into: LinearLayout = root) =
        EditText(activity).apply {
            this.hint = hint; setText(value); setSingleLine(); textSize = 16f
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            setTextColor(color(R.color.text)); setHintTextColor(color(R.color.faint))
            minHeight = dp(48)
        }.addTo(into)

    /** A text box and its button. The keyboard's own Go key does the same, and either closes the keyboard. */
    fun ask(hint: String, action: String, into: LinearLayout, value: String = "", onGo: (String) -> Unit): EditText {
        val box = field(hint, value, into)
        val go = {
            activity.getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(box.windowToken, 0)
            onGo(box.text.toString().trim())
        }
        box.imeOptions = EditorInfo.IME_ACTION_GO
        box.setOnEditorActionListener { _, _, _ -> go(); true }
        button(action, into = into) { go() }
        return box
    }

    // Android 15 draws apps edge to edge, so without this the end of a long
    // screen sat under the navigation bar and couldn't be scrolled into view
    // (Mike, 2026-12-13). Pad by the system bars, and the keyboard when open.
    fun show() {
        activity.setContentView(ScrollView(activity).apply {
            addView(root); setBackgroundColor(color(R.color.card))
            setOnApplyWindowInsetsListener { v, insets ->
                if (Build.VERSION.SDK_INT >= 30) {
                    val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                    v.setPadding(b.left, b.top, b.right, b.bottom)
                } else {
                    @Suppress("DEPRECATION")
                    v.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                }
                insets
            }
        })
    }
}
