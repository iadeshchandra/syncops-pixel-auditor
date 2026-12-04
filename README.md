# SyncOps Pixel Auditor

A Chrome extension (Manifest V3) that audits the browser pixels and tags on
the page you are looking at — the honest way: it inspects the real page in
your own browser, the way TagHound and Meta Pixel Helper do, and reports what
is actually installed. It never claims to see server-side Conversions API
traffic, and says so on its face.

**v2 — the whole tag universe, and the funnel walk.** Detection is driven by
a signature library of **33 tags**: the core seven ad channels (Meta, Google
Ads & GA4, TikTok, Pinterest, Snapchat, Reddit, Bing UET) plus X/Twitter,
LinkedIn, Quora, Taboola, Outbrain, Criteo, Amazon Ads, Segment, Adobe,
Matomo, Plausible, Mixpanel, Amplitude, Heap, Tealium, Klaviyo, Clarity,
Hotjar, FullStory, HubSpot, OneTrust, Cookiebot, Usercentrics, Tawk.to,
Intercom and Crisp — plus Google Tag Manager containers as an infrastructure
row. Three signals are combined per tag (page global, loader script, and the
page's own resource log), the result names the signals that proved each tag,
third-party scripts that match no signature are listed by hostname as
unidentified, and a **funnel walk** mode records an entered domain page by
page and finishes with a platforms × funnel-events coverage matrix.

**Privacy:** single-page audits run only when you click "Audit this page"
(`activeTab` + `scripting`). The funnel walk asks for host permission for
the one domain you type, records into `chrome.storage.session` only, and
removes both the scripts and the permission when you stop. No network calls,
no data collected, nothing transmitted — ever.

## Files

| File | What it is |
|---|---|
| `manifest.json` | MV3 manifest — `activeTab` + `scripting` + `storage`; host access only as runtime-requestable optional permissions |
| `signatures.js` | The data-driven signature library (33 tags) + pure matchers |
| `detector.js` | The audit engine: signature matching + per-tag queue extractors; injected into the page's MAIN world |
| `matrix.js` | Pure coverage-matrix builder + aligned plain-text formatter (popup + tests share it) |
| `walk-bridge.js` | ISOLATED-world relay used during funnel walks: page result → `chrome.storage.session` |
| `popup.html` / `popup.css` / `popup.js` | The popup UI: single-page results, walk controls, matrix report |
| `icons/` | Pulse-mark PNGs (16/32/48/128) + `generate-icons.mjs` that makes them |
| `test/fixture.html` | All 7 core channels stubbed with fake IDs + a deliberate Meta duplicate |
| `test/fixture-ga4-gtm.html` | GA4 + GTM only |
| `test/fixture-network.html` | v2: beacon-only pixels, the new platforms, an unidentified script host |
| `test/run-checks.mjs` | Automated checks (128): `node test/run-checks.mjs` |
| `test/OWNER-TEST.md` | The owner's load-unpacked test runbook, incl. the funnel-walk walkthrough |
| `store/STORE-LISTING.md` | Chrome Web Store listing pack (not submitted) |

Vanilla HTML/CSS/JS. No build step, no dependencies, $0.
