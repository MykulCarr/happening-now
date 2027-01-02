# Happening Now — Android home-screen widget

A small native app whose only job is three home-screen widgets (a PWA can't
make one): **Today** (full launcher page: clock, weather, headlines by
category, watchlist), **medium** (clock, weather, top story) and **small**
(clock and weather). Tapping anything opens happening-now.net, in the
installed PWA when there is one.

No third-party libraries: Kotlin plus what Android ships (RemoteViews,
TextClock, JobScheduler, HttpURLConnection, org.json).

## Build and install

Needs Android Studio (for its JDK and the SDK). From this folder, in Git Bash:

```bash
export JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

The **debug build is the beta**: app id `net.happeningnow.widget.debug`, name
"HN Widget (beta)", link scheme `hnwidgetdebug`, so it installs beside the
real one. ## Releasing

The app is distributed from the site (`/android`), not a store.

1. Raise `versionCode` and `versionName` in `app/build.gradle.kts`.
2. `pwsh -File scripts/release-widget.ps1` builds the signed, shrunk APK and
   writes it and `version.json` into `assets/widget-app/`.
3. Install it on a real phone and check a widget draws (R8 shrinking can
   break things a debug build never shows).
4. Commit, then deploy-beta and deploy-prod.

Installed copies read `version.json` once a day and offer the download when
its `versionCode` is higher than their own.

Signing needs `~/.secrets/news-pages/keystore.properties` (`storeFile`,
`storePassword`, `keyAlias`, `keyPassword`) and the key file it points to,
`~/.secrets/news-pages/happening-now-widget.jks` (moved there 2026-12-03);
copies of both are in LastPass. **Neither is in git. Lose the key
and no installed copy can ever be updated**, only uninstalled and replaced.

## How settings get in

The app cannot read the website's saved settings, so the site hands them over
in a link (`<scheme>://setup?k=<code>&d=<base64 JSON>`); nothing goes through
a server.

1. **Pair once:** the app's "Get my settings" opens
   `/widget?w=all&send=<scheme>&k=<code>`, where `<code>` is this install's
   private pairing code. The site remembers it (`assets/widget-link.js`).
2. **Send:** the page's "Send to phone widget" button links back with the
   settings. A link carrying the right code is applied at once; any other
   link is untrusted (any app can open it), so the app asks first. Either
   way `Store.sanitize` copies only known fields, https feeds only, with caps.
3. **Later changes:** when the site's settings differ from what was last
   sent, it shows an "Update phone widget" bar. One tap.

Site pages always open in the installed PWA (`Site.kt`), never the default
browser: the settings live in Chrome's storage. `Site.tagged` adds
`?from=widget` to them, which the site's visit counts read (publisher links are
never touched).

## Files

- `Store.kt` — saved settings, cached data, current category, small flags
- `Fetch.kt` — Open-Meteo, `/v1/rss/raw`, `/v1/stocks/quotes`; tolerant feed parsing
- `RefreshJob.kt` — background refresh and pre-caching, through the job scheduler
- `Render.kt` — draws each size from the cache (never touches the network); the tap map.
  Today has two layouts built from the same `part_*.xml` panels: `widget_large`
  (tall) and `widget_large_wide` (wider than tall, e.g. tablets: weather and
  watchlist on the left, headlines full height on the right). On Android 12+
  one is drawn per size the launcher reports, so rotating switches by itself
- `Widgets.kt` — the widget classes and what the taps do
- `Site.kt` — opens site pages in the installed PWA
- `OpenActivity.kt` — invisible; opens the link of a tapped row in the scrolling list
- `SetupActivity.kt` — the main screen (Town / News / Watchlist rows, look,
  ticker, data, add-a-widget); receives settings links
- `SubScreen.kt` — what the three screens below share (back returns to the main one)
- `TownActivity.kt` — "Use my location" (approximate, asked once) or a ZIP/town search; °F/°C
- `NewsActivity.kt` — Local and State toggles plus the site's topics
- `WatchlistActivity.kt` — symbol search (Yahoo, through `/v1/rss/raw`), ↑/↓/✕, up to 18
- `Catalog.kt` — builds news categories from the site's public catalogs (`data/*.json`)
- `FollowActivity.kt` + `Follow.kt` — "Keep in step with the site": reads the
  encrypted settings copy with the site's sync code, each refresh (read-only;
  see `docs/cloud-sync.md`)
- `Ui.kt` — the cards, rows, switches and buttons every screen is made of

Testing without a phone: `emulator -avd <name> -no-window`, then `adb -s
emulator-5554 install` and `uiautomator dump` to find and tap controls. That
is how in-app setup and the light theme were first checked.
