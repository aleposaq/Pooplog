# Poop log: how it is built

A private bathroom log that one person uses daily as a Home Screen app on an iPhone. Static files on GitHub Pages: no accounts, no server, no analytics, no network calls beyond its own files. Entries never leave the phone unless the person saves a backup.

## Layout
- `src/html`, `src/css`, `src/js`: one file per area. `tools/build.py` joins them into **one page with one script scope**, in the order listed there. Top-level names are shared across files, so never redeclare one; grep first. Code that runs at load can only use names from files earlier in the order; code inside functions can use any.
- `python3 tools/build.py` writes `dist/` for testing. Only `--release` touches the root `index.html`.
- `--release` also writes the root `sw.js` from `src/sw.js`. Run it after **any** change that ships, root icons, fonts and manifest included: the service worker checks every file's fingerprint and phones refuse a mismatched build.
- `node tools/launch.js` redraws the launch screens when the art or tile changes.
- `node tests/smoke.js [shotsDir]` runs the main flows on `dist/` and saves screenshots. `tests/logging.js`, `insights.js`, `wrapped.js` and `platform.js` cover each area. All must pass. After each release, add its commit and cache name to `DEPLOYED` in `tests/platform.js` if it changed `sw.js` by hand. `tests/look.js` saves a tour of the screens.

## Data (do not break)
`localStorage['poop-log-v1']` holds `{id: {d:'YYYY-MM-DD', t:'HH:MM', k:1..7, f?:'easy'|'strained'|'urgent', n?:note up to 140}}`. Real entries exist in this format. Preferences use `pref` (`pl-*` keys). `rows` is the loaded array (entry plus `id`). Change entries only through `store`.

## Shared helpers
`$` by id, `esc` (every note, id or imported value goes through it before innerHTML), `num pct many nice hm day D add dd fmt`, `range within sorted analyse stats lead`, `render()`, `go(tab)`, `openSheet shut toast`, `once(el, class)`, `calm()` (reduced motion), `icon(0..6)`, `flush(k)`, `confetti(box)`, `feedback.tap/done/warn`.

## The bar
Would an App Store editor feature this, and would someone who uses it three times a day still like it in month six?
- **Fast.** Logging takes two taps. Nothing the person waits for, except the flush, and a tap skips that. 60 fps: animate transform and opacity only.
- **Native.** Feels like a good iOS app: momentum, springs, sheets that follow the finger and can be thrown, no stuck states, no double-tap zoom, no selection flashes, no content under the notch or home indicator, no layout jumps.
- **One look.** Pink bathroom tile, chocolate ink, teal action, Fredoka for headings and numbers, system font for text, flat shapes with one light from the top left. Charming and a little cheeky in words, never crude, never cute at the cost of clarity. No emoji. No gradients-for-the-sake-of-it, no glow.
- **Honest.** Numbers are right, and say what they cover. Averages use finished days only, so today never drags them down. Small samples are not turned into claims. Never a diagnosis.
- **Accessible.** 44px targets, 4.5:1 text contrast, VoiceOver names, visible focus, Dynamic Type friendly, works at 320px and in both themes, and with reduced motion everything still makes sense.
- **Restrained.** No libraries, no new dependencies. Whole page under 100 KB compressed. Remove before adding. No tracking, no nagging.
