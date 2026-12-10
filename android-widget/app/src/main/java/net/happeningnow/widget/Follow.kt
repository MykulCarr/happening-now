package net.happeningnow.widget

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Following the site's settings with its sync code (Settings › System › Sync
 * across devices on happening-now.net). The code works here exactly as in
 * the browser (assets/cloud-sync.js): from it come an id, a password ("auth")
 * and an AES key, by HKDF-SHA-256. The id and auth fetch the encrypted copy
 * from /v1/sync; the key, which never leaves the phone, opens it. Inside is
 * `widget`: the site's settings already in this app's shape, built by the
 * same code as "Send to phone widget". The server may only be read from
 * here, never written.
 *
 * Network reads: call from a background thread.
 */
object Follow {
    private val SALT = "happening-now settings sync v1".toByteArray()
    private const val ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ" // Crockford base32, as on the site

    class Keys(val id: String, val auth: String, val key: ByteArray)

    /** 32 letters and digits (case, spaces and dashes ignored) to 20 bytes; null if it isn't a code. */
    fun decode(text: String): ByteArray? {
        val clean = text.uppercase().replace(Regex("[^0-9A-Z]"), "").replace(Regex("[IL]"), "1").replace("O", "0")
        if (clean.length != 32) return null
        val out = ByteArray(20)
        var bits = 0; var value = 0; var n = 0
        for (ch in clean) {
            val v = ALPHABET.indexOf(ch)
            if (v < 0) return null
            value = (value shl 5) or v; bits += 5
            if (bits >= 8) { out[n++] = ((value ushr (bits - 8)) and 255).toByte(); bits -= 8; value = value and ((1 shl bits) - 1) }
        }
        return out
    }

    /** HKDF-SHA-256 for 32 bytes: one HMAC to extract, one to expand. */
    private fun hkdf(secret: ByteArray, info: String): ByteArray {
        fun hmac(key: ByteArray, data: ByteArray) = Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); doFinal(data) }
        return hmac(hmac(SALT, secret), info.toByteArray() + byteArrayOf(1))
    }

    fun keys(code: String): Keys? {
        val secret = decode(code) ?: return null
        fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
        return Keys(hex(hkdf(secret, "id")), hex(hkdf(secret, "auth")), hkdf(secret, "key"))
    }

    private fun open(k: Keys, iv: String, data: String): JSONObject {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(k.key, "AES"), GCMParameterSpec(128, Base64.decode(iv, Base64.DEFAULT)))
        return JSONObject(String(cipher.doFinal(Base64.decode(data, Base64.DEFAULT)), Charsets.UTF_8))
    }

    /** What a pull did: whether the widget's settings changed, and any trouble, worded for the settings screen. */
    class Outcome(val changed: Boolean = false, val problem: String? = null)

    /**
     * Ask for anything newer and save it. Redrawing is the caller's job (the
     * refresh job must not schedule itself, which would stop it).
     */
    fun pull(c: Context, code: String? = Store.followCode(c), force: Boolean = false): Outcome {
        if (code == null) return Outcome()
        fun trouble(text: String) = Outcome(problem = text)
        val k = keys(code) ?: return trouble("That isn't a sync code. It has 32 letters and numbers.")
        val since = if (force) 0 else Store.followRev(c)
        val (status, body) = Fetch.post("${Fetch.SITE}/v1/sync", JSONObject().put("op", "get").put("id", k.id).put("auth", k.auth).put("since", since).toString())
        if (status == 404) return trouble("The site has no settings for that code. It may have been turned off there.")
        if (status != 200) return trouble("Couldn't reach the site just now.")
        val r = JSONObject(body)
        Store.setFollowed(c, code, r.optInt("rev"))
        if (r.optBoolean("same")) return Outcome()
        val sealed = runCatching { open(k, r.getString("iv"), r.getString("data")) }.getOrNull()
            ?: return trouble("Couldn't open the settings with that code.")
        val widget = sealed.optJSONObject("widget")
            ?: return trouble("Your settings are there, but not yet in the widget's shape. Open happening-now.net once (any page but About) and it adds them.")
        // Keep the category on screen: which tab the site was on is not a setting.
        widget.put("source", "follow").put("cat", Store.currentCategory(c).optString("id"))
        val config = Store.sanitize(widget) ?: return trouble("Those settings have no news categories.")
        if (config.toString() == Store.config(c).toString()) return Outcome()
        Store.saveConfig(c, config)
        return Outcome(changed = true)
    }
}
