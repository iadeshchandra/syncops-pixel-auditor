# Pixel Lens by SyncOps — Full Architecture (v2.0.0)

Verified against the shipped code, 4 Dec 2026. Automated checks: 128/128.

## 1. The one-sentence architecture

A **Manifest V3 Chrome extension with no backend, no build step and no
dependencies** — plain HTML/CSS/JS files that Chrome loads as-is. All
intelligence lives in three pure layers (signature data → detection engine →
presentation), and all data stays inside the user's browser.

```
┌──────────────────────────── Chrome ────────────────────────────┐
│  popup.html / popup.css / popup.js   ← the only UI             │
│     │ click "Audit this page"          │ Start funnel walk     │
│     ▼                                  ▼                       │
│  chrome.scripting injection      chrome.scripting content-     │
│  (one shot, activeTab)           script registration (session) │
│     │                                  │                       │
│  ════════════ PAGE (MAIN world) ═══════╪═══════════════════    │
│     signatures.js  →  detector.js      │ (same two files)      │
│     (data)            (engine)         │                       │
│     result on window.__SYNCOPS_AUDIT_RESULT__                  │
│     + window.postMessage ──► walk-bridge.js (ISOLATED world)   │
│                                  │                             │
│                                  ▼                             │
│                        chrome.storage.session                  │
│                        { syncopsWalk: {...pages} }             │
│                                  │ Stop & build report         │
│                                  ▼                             │
│                        matrix.js (pure) → popup renders        │
│                        grid + copyable text report             │
└────────────────────────────────────────────────────────────────┘
        No network calls anywhere. Nothing leaves this box.
```

## 2. File map (every file, its one job)

| File | Lines | Job |
|---|---|---|
| `manifest.json` | — | MV3 contract: name, v2.0.0, popup entry, icons; permissions `activeTab, scripting, storage`; host access ONLY as `optional_host_permissions` (http/https) |
| `signatures.js` | 443 | **Data layer.** The 33-tag signature library + pure URL/signature matchers. No DOM, no chrome APIs — loadable in page, popup tests and Node alike |
| `detector.js` | 634 | **Engine.** Injected into the page's MAIN world; combines the 3 signals, runs 14 per-tag extractors, builds the audit result object |
| `walk-bridge.js` | 76 | **Relay.** ISOLATED-world content script used only during walks: validates the detector's postMessage and writes a compact page record into session storage |
| `matrix.js` | 140 | **Pure report logic.** Walk pages → platforms × 9-events matrix + exactly-aligned plain-text table. Shared by popup and tests |
| `popup.html` | 100 | UI structure: audit view, results, walk controls, walk report, honesty block, footer (studio line + version/update link) |
| `popup.css` | 324 | All styling: SyncOps canon (deep navy #020617, emerald #34d399, Inter-style system stack + mono for IDs/data) |
| `popup.js` | 597 | **Controller.** Tab query, audit injection + result read-back, all rendering (textContent only), copy-report builders, walk lifecycle (permission → registration → teardown), Deep Test + updates links |
| `icons/` | — | Pulse mark PNGs 16/32/48/128 + `generate-icons.mjs` generator |
| `test/` | — | 3 HTML fixtures + `run-checks.mjs` (128 checks) + owner load-test runbook |
| `store/` | — | Chrome Web Store listing pack |
| `site-handoff/` | — | Site spec v1, content pack v2, console seed record + notes (for the SyncOps chat) |

There is deliberately **no background service worker, no content script in
the manifest, no options page, no `_locales`** — the extension exists only
when its popup is open or a walk is recording.

## 3. The data layer — signatures.js

Each of the 33 signatures is a data record, admitted only if detectable by a
real signal:

```
{ id, name, category, identifier,
  globals:        [window globals the library sets],        e.g. fbq
  scriptPatterns: [substrings of known loader <script src>],
  resourceHosts:  [endpoints, matched 3 ways: exact host / host+path /
                   file-basename for self-hosted e.g. matomo.php],
  idPatterns:     [regexes with host context; group 1 = the ID],
  eventSources:   [which extractor may read its events; [] = never guess],
  globalNeedsCorroboration: Segment only — window.analytics alone is too
                   generic, a script/network signal must agree }
```

Categories: Ad 14 · Analytics 7 · Tag manager 1 · Experience & CRM 5 ·
Consent 3 · Chat 3. `CORE_IDS` preserves the v1 seven (Meta, Google,
TikTok, Pinterest, Snapchat, Reddit, Bing) as the headline coverage view.
Matchers are pure functions (`matchSignature`, `matchResourceEntry`) — the
same code the tests exercise in Node.

## 4. The engine — detector.js

Runs in the page's **MAIN world** (the only world that can see the page's
own globals like `fbq` and `dataLayer`). Steps:

1. **Collect context once:** all `<script src>` URLs; the Performance
   resource log (`performance.getEntriesByType('resource')`); which of the
   known globals exist.
2. **Match every signature** against that context → per-tag signals
   `{global, script, network}` + IDs pulled from URLs by `idPatterns`.
3. **Enrich with extractors** (14, keyed by signature id): read each
   readable queue — `fbq.queue`, `ttq._i` instances, `pintrk.queue`,
   `snaptr.queue`, `rdt.callQueue`, `uetq`, `dataLayer` + the
   `google_tag_manager` registry (which is also where GTM container IDs and
   the GA4-vs-Ads ID split come from), `_learnq`, `_paq`, Segment's queue,
   Plausible's `q`, Hotjar's `_hjSettings`, X's `twq.queue`, LinkedIn's
   partner-ID array. Extractors produce ID groups, observed events mapped
   through per-platform vocabularies into the **9 standard funnel events**,
   and the two warnings (same ID initialised twice; multiple different IDs).
   Custom/site-specific events (`trackCustom` etc.) are never guessed into
   the standard list; X event IDs are opaque and never mapped.
4. **Unidentified scripts:** third-party script/resource hosts matched by NO
   signature (GTM hosts excluded — they have their own row), listed by
   hostname, capped at 15, never named or guessed.
5. **Emit the result object** (plain JSON): `{ host, url, auditedAt,
   coverage {core 7}, channels [v1 view], tagCoverage {x of 33}, tags [],
   gtm {containers, dataLayerPresent}, unidentified [], limitations [4] }`.
   Placed on `window.__SYNCOPS_AUDIT_RESULT__` and also posted via
   `window.postMessage` (marker `__syncopsAudit`) for the walk bridge.

The detector makes **no network calls and touches no storage** — enforced by
automated checks, not just intention.

## 5. Flow A — single-page audit

1. Popup opens → `chrome.tabs.query` names the current page (browser pages
   like `chrome://` are refused with a plain-words reason).
2. Click **Audit this page** → `chrome.scripting.executeScript` injects
   `signatures.js` then `detector.js` into the active tab's MAIN world.
   Authority: `activeTab` (granted by the user's click on our icon) +
   `scripting`. **No host permission is held or requested.**
3. A second injection reads `window.__SYNCOPS_AUDIT_RESULT__` back.
4. Popup renders: coverage line, Found / Not found groups with signal chips,
   ID groups, events, warnings, GTM row, extra-tag groups by category,
   unidentified hosts, then the two buttons — Deep Test door and Copy report.
   All page-supplied strings render via `textContent` (an audited page
   cannot inject markup into our popup).

## 6. Flow B — funnel walk

1. User types a domain → `normaliseDomain` validates it and expands it to
   the apex + `www` host pair and match patterns (scheme-aware).
2. `chrome.permissions.request` asks for **those hosts only** (this is what
   the manifest's `optional_host_permissions` exists for).
3. On grant, popup registers two **session-scoped** content scripts
   (`persistAcrossSessions: false`): signatures+detector in MAIN world, and
   `walk-bridge.js` in the default ISOLATED world — then writes the walk
   state `{active, origin, host, hosts, patterns, startedAt, pages: []}` to
   `chrome.storage.session` and opens the site in a new tab.
4. Each page load: the detector auto-runs and postMessages its result; the
   bridge accepts it only if the marker matches, the message is from the
   same window/origin, a walk is active, and the hostname is an approved
   walk host — then stores a **compact** page record (found platforms with
   IDs/events, GTM containers, unidentified hosts). A re-load of the same
   URL replaces the last record instead of duplicating it.
5. Popup live-updates the recording state via `chrome.storage.onChanged`.
6. **Stop & build report** (or Discard): teardown unregisters both scripts,
   removes the domain permission, deletes the session record — then
   `matrix.js` builds the matrix from the saved pages and the popup renders
   the grid + per-page list + copyable text report. Rows = event-capable
   platforms only; non-event tags (consent, chat…) go to "also found" so
   they never appear as a row of misses.

## 7. Presentation — popup.js + matrix.js

- Rendering builds DOM with `createElement`/`textContent` throughout.
- Reports are deterministic plain text (single-page and walk versions),
  ending with the honesty lines and the studio URL; copy uses
  `navigator.clipboard` with a textarea fallback.
- The matrix text table pads every line to identical width (checked
  exactly in tests), so it pastes aligned into any message or doc.
- Outbound doors (the only URLs in the code): Deep Test
  (`/services/deep-test`, both report views) and the footer version line
  (`/extensions/pixel-auditor`) — both open via `chrome.tabs.create` on a
  user click. Links are navigation, not data transfer: nothing about the
  audit is sent.

## 8. Security & privacy architecture

- **Least privilege:** 3 permissions, zero standing host access, per-domain
  runtime grants removed at walk end, session-only script registration.
- **No data plane:** no fetch/XHR/WebSocket anywhere (test-enforced), no
  analytics, no accounts, no local/sync storage — session storage only,
  which the browser itself wipes on close.
- **Hostile-page safety:** the bridge's 4-part message validation means a
  page can only ever record audits about itself, only during a walk the
  user started on its domain; the detector never throws into the host page;
  popup rendering is injection-proof by construction (textContent).
- **Honesty as architecture:** the 4 limitations travel inside every result
  object (CAPI invisible · cross-origin iframes invisible · point-in-time
  events · unvisited steps not audited) so no surface can present findings
  without them.

## 9. Test architecture

`test/run-checks.mjs` — dependency-free Node, 128 checks in 5 layers:
manifest contract (MV3, exact permission set, no `host_permissions`, PNG
icons, description ≤132 chars) · popup face (honesty block + footer
verbatim, walk UI, teardown calls present, no-network regexes over popup /
detector / bridge) · signature-matcher units (positive + negative per
platform, ID extraction, Segment corroboration, resource-host rules) ·
matrix units (synthetic walks → exact rows, exact aligned text) · detector
end-to-end in a Node `vm` against the 3 shipped fixtures (all-7-channels +
deliberate Meta duplicate; GA4+GTM only; beacon-only/network fixture).
What it cannot prove — real-Chrome loading, the permission prompt, content-
script registration, storage.session behaviour — is exactly the owner's
load test (`test/OWNER-TEST.md`).

## 10. Distribution architecture (around the code)

- **One canonical ZIP** (manifest.json at root, runtime files only) =
  GitHub Release v2.0.0 asset = the website's download button target.
- **Two install channels, one switch:** Chrome Web Store (post-approval,
  one-click + auto-update) and direct ZIP (Developer mode → Load unpacked).
  The site console record (seed prepared in `site-handoff/`) carries
  `store_status / store_url / current_version / zip_url`; flipping emphasis
  is a data save, never a code change.
- **Version-publish loop:** extension chat ships a GitHub Release → owner
  updates version + zip_url + changelog in the console in one save → site
  and the popup's "check for updates" link do the rest.
- **Store path:** listing pack in `store/` + privacy policy live at
  `/privacy/pixel-auditor`; remaining gates are owner-hand (load test, $5
  developer registration, submission).
