# Pixel Lens by SyncOps

A Chrome extension (Manifest V3) that audits the browser pixels, tags and
technology stack on the page you are looking at — the honest way: it
inspects the real page in your own browser, the way TagHound and Meta Pixel
Helper do, and reports what is actually installed. It never claims to see
server-side Conversions API traffic, and says so on its face.

## What it does

**The auditor — 33 tag signatures.** Detection is driven by a signature
library of **33 tags**: the core seven ad channels (Meta, Google Ads & GA4,
TikTok, Pinterest, Snapchat, Reddit, Bing UET) plus X/Twitter, LinkedIn,
Quora, Taboola, Outbrain, Criteo, Amazon Ads, Segment, Adobe, Matomo,
Plausible, Mixpanel, Amplitude, Heap, Tealium, Klaviyo, Clarity, Hotjar,
FullStory, HubSpot, OneTrust, Cookiebot, Usercentrics, Tawk.to, Intercom and
Crisp — plus Google Tag Manager containers as an infrastructure row. Three
signals are combined per tag (page global, loader script, and the page's own
resource log), the result names the signals that proved each tag, duplicate
installs are warned about, and third-party scripts that match no signature
are listed by hostname as unidentified. A **funnel walk** mode records an
entered domain page by page and finishes with a platforms × funnel-events
coverage matrix.

**Quality & proof.** The audit goes past "is it there" to "is it working":
a purchase/checkout **payload validator** (items, value, currency,
transaction ID), a **Consent Mode v2 decoder** with a pre-consent firing
list, a **health score with a published rubric** (every deduction listed),
**dedup-readiness** (is an event_id even present), local **audit history
with before/after diffs**, and **white-label PDF/CSV/JSON exports** — the
client report leads with your name in the header and carries only a small
"Built by SyncOps Studio" credit in the footer.

**The profiler — 261 technologies, in the side panel.** A clean-room
fingerprint dataset we authored ourselves (platforms like Shopify and
WooCommerce, WordPress themes/plugins, payments, reviews, frameworks and
more) is matched against the page's signals and shown in the side-panel
workspace with the evidence that proved each detection and a confidence
score. Absence means "not seen on this page", never "not installed".

**Live debugging.** A **live event watcher** streams events as you interact
with the page (add-to-cart, mini-cart, coupon moments a page-load snapshot
can't see); the walk checks **cross-page ID consistency** (the same pixel
IDs on every page — a different ID on checkout is a silent data split); and
a guided **reject-all consent test** records what fires, lets you reject
cookies on the site, then diffs what kept firing anyway.

**Findings, explained.** Duplicate-source explainers, a Shopify
checkout-extensibility check, a signal-loss risk indicator (an industry
range plus the risk factors actually observed — never an invented
per-store percentage), a Google Tag Gateway detector, a local PII scan
(emails/phone numbers leaking into event parameters — field names only,
values never shown, and never kept in saved history), Enhanced
Conversions presence, product
JSON-LD sanity checks, a dataLayer timeline, and a one-click **fix library**
with step-by-step repairs shipped inside the package.

**Day-to-day.** Journey templates (Ecommerce / Lead-gen / Custom) guide the
walk's expected-steps checklist; **re-check reminders** (checked when you
open the extension — a reminder, never monitoring) nudge you to re-audit a
site in 7 or 30 days; **validator deep links** open each platform's own
official test tool (we send nothing to it); light/dark themes; history
import/export as a file; and a right-click **"Audit this page"** entry.

## Privacy

Single-page audits run only when you click "Audit this page" (`activeTab`
+ `scripting`). The funnel walk asks for host permission for the domain
you type **and its www/apex twin** (the same site with and without
"www"), records into `chrome.storage.session` only, and removes both the
scripts and the permission when you stop. Audit history, reports,
reminders, branding and theme live only in `chrome.storage.local` — your
browser, your device, **never transmitted**. Saved history entries are
stripped before they are written: they keep event names, platforms,
parameter keys and shapes (counts, presence) — **never parameter
values**, which can carry a customer's email or an order total — and the
same stripping is applied to history exports and imports. Permissions:
`activeTab`, `scripting`, `storage`, `sidePanel`, `contextMenus`. No
network calls, no data collected, nothing transmitted — ever.

## Install

Grab the current release from
[GitHub Releases](https://github.com/iadeshchandra/syncops-pixel-auditor/releases/latest),
unzip it, open `chrome://extensions`, enable Developer mode, and choose
**Load unpacked**. (A Chrome Web Store listing is in preparation; until it
is live, the GitHub release is the canonical download.)

## Files

| File | What it is |
|---|---|
| `manifest.json` | MV3 manifest — `activeTab` + `scripting` + `storage` + `sidePanel` + `contextMenus`; host access only as runtime-requestable optional permissions |
| `signatures.js` | The data-driven tag signature library (33 tags) + pure matchers |
| `detector.js` | The audit engine: signature matching + per-tag queue extractors + stack signal collection; injected into the page's MAIN world |
| `quality.js` | The quality engine: payload validation, consent decoding, health score, diffs, exporters, Wave 2 checks, fix library |
| `features.js` | The feature registry (IDs + labels only — no plan data) + entitlement reader: resolves console config → license entitlement → default ON (see the note below) |
| `stack-data.js` / `stack-matcher.js` | The profiler: our own 261-technology fingerprint dataset + its indexed matcher |
| `matrix.js` | Pure coverage-matrix builder + aligned plain-text formatter (popup + tests share it) |
| `walk-bridge.js` | ISOLATED-world relay used during funnel walks: page result → `chrome.storage.session` |
| `watcher.js` / `watch-bridge.js` | The live event watcher (MAIN world) and its ISOLATED-world relay into session storage |
| `background.js` | Service worker: side-panel behaviour + the right-click "Audit this page" entry |
| `popup.html` / `popup.css` / `popup.js` | The popup UI: single-page results, quality sections, history, walk controls, matrix report |
| `panel.html` / `panel.css` / `panel.js` | The side-panel workspace: full audit, tech-stack profile, live events, history import/export |
| `report.html` / `report.css` / `report.js` | The printable white-label client report (Save as PDF) |
| `icons/` | Pulse-mark PNGs (16/32/48/128) + `generate-icons.mjs` that makes them |
| `test/fixture.html` | All 7 core channels stubbed with fake IDs + a deliberate Meta duplicate |
| `test/fixture-ga4-gtm.html` | GA4 + GTM only |
| `test/fixture-network.html` | Beacon-only pixels, the newer platforms, an unidentified script host |
| `test/run-checks.mjs` | Core automated checks: `node test/run-checks.mjs` |
| `test/run-quality-checks.mjs` | Quality-engine checks |
| `test/run-stack-checks.mjs` | Profiler dataset + matcher checks |
| `test/run-wave2-checks.mjs` | Wave 2 engine + watcher-bridge checks |
| `test/run-v31-checks.mjs` | v3.1 checks: present-but-blocked detection + studio credit pack |
| `test/run-v311-checks.mjs` | v3.1.1 checks: history value-stripping + health-score fairness scoping |
| `test/run-features-checks.mjs` | v3.2 checks: feature registry (IDs only) + entitlement reader — fail-open semantics against synthetic console configs |
| `test/OWNER-TEST.md` | The owner's load-unpacked test runbook, incl. the funnel-walk walkthrough |
| `store/STORE-LISTING.md` | Chrome Web Store listing pack (not submitted) |

**Monetization scaffold (v3.2, design v2 — console-sovereign):** there is
**no hardcoded plan system**. Plans, prices and feature control are defined
by the owner in the SyncOps console — all of it, as he wants. The extension
knows only feature IDs: `features.js` carries a registry of every
user-facing feature (ID + label, no plan data anywhere) plus the
`SyncOpsFeatures.has()` reader that feature entry-points consult. The
reader resolves a feature in order — (1) the local license entitlement,
(2) the cached console config (plans + feature matrix + enforcement +
default plan, all owner-defined data), (3) **default ON**. Today no config
exists and no license module ships, so everything is on; fail-open is
absolute, so no config, key or network state can ever lock the free
product. Design: `MONETIZATION-SYSTEM-DESIGN-2026-12-05.md`.

Vanilla HTML/CSS/JS. No build step, no dependencies, $0.
