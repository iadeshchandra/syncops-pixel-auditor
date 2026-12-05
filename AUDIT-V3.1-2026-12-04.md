# Full Audit — SyncOps Pixel Auditor v3.1.0

> **Rename note (5 Dec 2026):** the extension audited here as "SyncOps Pixel Auditor" was renamed **Pixel Lens** in v3.3.0 (owner pick — two other "Pixel Auditor" extensions already exist on the Chrome Web Store). This document is kept as written; "Pixel Auditor" below means the same extension under its former name.

Date: 4 Dec 2026 · Method: read-only code + claims audit of every shipped file,
all five test suites run and recorded. No code was changed by this audit.

**Suite results (exact, this run):**
run-checks **129/129** · run-quality-checks **66/66** · run-stack-checks
**24/24** · run-wave2-checks **63/63** · run-v31-checks **36/36** —
**318/318 green.**

---

## Executive summary

**Is it store-ready?** Nearly. The engineering is sound — 318 checks green,
zero network APIs in any shipped file, no `innerHTML` anywhere in shipped JS
(only a comment mentions the word, report.js:13), permissions exactly the five
declared, counts in every document verified true (33 signatures, 261
fingerprints). Nothing found would get the extension rejected on code or get a
user's data leaked to a server. What stands between this build and a confident
submission is mostly **paperwork and polish**: the privacy policy predates the
v3.x features, the screenshot plan predates the side panel, one README claim
was overtaken by the v3.1 credit pack, and the history feature quietly stores
more than the privacy story says it does.

**Top 5 gaps**
1. **History stores full event payloads — including any real customer PII
   values the page fired** — while the product's PII story says "values never
   shown or stored." Local-only and never transmitted, but the claim and the
   storage don't match, and the history export file carries them off-browser.
   (Important — §6.1)
2. **Privacy policy page predates v3.x.** The live policy was written for v2;
   local history, the live watcher, white-label branding, reminders and
   history export/import are new data behaviours the policy must describe
   before submission. The listing pack still says the policy is "to be
   hosted" — stale. (Important — §3.1)
3. **README overclaim created by v3.1:** "the client report carries your
   name, not ours" — since the credit pack, the report footer carries the
   studio's name too. One sentence, but it's the kind of sentence this
   product's reputation is built on. (Important — §1.1)
4. **Health-score fairness bias:** a store with no Google tags at all can
   still lose −10 for "No Consent Mode signals" (the decoder only reads GA
   requests), and a *blocked* tag can be counted as "fired while denied" (−5)
   by a different module than the one that proved it never ran. Published
   rubric makes it defensible; it still isn't fully fair. (Important — §2.4)
5. **Zero automated tests touch panel.js, report.js or background.js** — the
   three files a store user spends most time in after the popup. The popup/
   panel code is duplicated across 34 same-named functions and has already
   diverged once during the build. (Important — §5.1/§5.2)

No Critical findings. The extension is honest where it matters most — its
verdicts — with the named exceptions below.

---

## 1. Claims vs code

Verified true (traced to code): 33 signatures / 7 core (signatures.js —
`SIGNATURES.length === 33`); 261 fingerprints, dataset version 2026-12-04-r1
(stack-data.js); five permissions exactly as listed (manifest.json:28-34, and
a suite assertion enforces the exact set); no `host_permissions`; no network
APIs in any root .js (grep-verified); walk permission is runtime-requested
per domain and removed on stop; history/reminders/branding/theme in
`chrome.storage.local` only; watcher posts event names only; PII scan output
contains field names + kind only (quality.js:803-818, test-proven).

- **1.1 (Important) README.md:35-36** — "white-label PDF/CSV/JSON exports —
  the client report carries your name, not ours." Since v3.1 the report
  footer reads "Generated with SyncOps Pixel Auditor · Built by SyncOps
  Studio" (report.js, Phase v3.1 credit pack). The user's name leads the
  header, but "not ours" is no longer literally true. Fix the sentence
  ("your name in the header; a small generated-with credit in the footer").
- **1.2 (Minor) manifest.json:18 description is stale for v3** — "30+
  platforms, duplicates & events, plus funnel-walk coverage." True but
  pre-profiler/pre-quality; the store short description (STORE-LISTING.md)
  is better and the pack itself says to keep the two in step at submission.
  They currently differ.
- **1.3 (Minor) README.md:74-76** — walk "asks for host permission for the
  one domain you type." The code requests the domain **plus its www/apex
  twin** (correctly disclosed in STORE-LISTING's justification table).
  README understates the grant by one twin.
- **1.4 (Minor) STORE-LISTING.md screenshot plan (7 shots)** — every shot is
  a v2-era popup view. The listing's headline v3 features — side panel,
  tech-stack profiler, quality sections, live watcher, dark mode — have **no
  planned screenshot**. The store page would sell the old product. (Also
  §3.3.)
- **1.5 (Minor) STORE-LISTING.md privacy section** — "Privacy policy URL: to
  be hosted on the studio site before submission" is stale: a policy page
  has existed since v2. The pack should name the URL and, more importantly,
  the policy text needs the v3.x update in §3.1.
- **1.6 (Minor) README file table** omits `test/run-stack-checks.mjs`,
  `test/run-wave2-checks.mjs`, `test/run-v31-checks.mjs` rows (it lists two
  of five suites) — trivial, but the table claims to be the file map.

## 2. Correctness risks (the riskiest, with mechanisms)

- **2.1 (Important) Point-in-time snapshot on heavy/late pages.**
  detector.js `audit()` (line 938) is a single synchronous pass at click
  time; the network signal is `performance.getEntriesByType('resource')`
  (detector.js:97-98). Two loss mechanisms: (a) tags that load on
  consent-accept, scroll, or a timer after the click are simply not there
  yet → "not found" false negatives; (b) Chrome's resource-timing buffer is
  finite (150–250 entries) and nothing raises it
  (`setResourceTimingBufferSize` appears nowhere) — on script-heavy pages
  the earliest entries (often the tag beacons) can be evicted before the
  audit runs, silently dropping the network witness for beacon-only pixels.
  The live watcher mitigates (a) for interactions; nothing mitigates (b).
- **2.2 (Important) Consent decode reads the first gcs/gcd it finds**
  (quality.js decodeConsent: first non-null wins across `gaRequests`).
  Pages commonly send a default-state hit then an update hit; the decode
  reports the *first* state as "the" state. Usually the default is what an
  auditor wants, but a site whose first GA hit is a pre-consent cookieless
  ping can be decoded as all-denied even after the visitor granted. Also,
  only `google-analytics.com` collect URLs are parsed — consent state
  visible only on other Google endpoints is invisible, and a Google-free
  store always reads "no signals" (see 2.4).
- **2.3 (Important) PII phone false positives.** quality.js:774-781
  `looksLikePhone`: any run of ≥10 digits (spaces/dashes allowed) inside
  any string param flags `phone`. Order numbers, long SKUs, tracking IDs
  and timestamps-as-strings in event params will flag as "phone number
  leaking" — the scariest-sounding finding the tool produces. The email
  regex (quality.js:773) is conservative and fine. The phone rule needs a
  field-name prior (only scan fields that plausibly carry user data, or
  require phone-shaped formatting) before this is shown to clients.
- **2.4 (Important) Health-score cross-module unfairness** (quality.js
  healthScore + RUBRIC): (a) rubric line 4 (−10, "No Consent Mode signals")
  fires whenever ad/analytics tags exist but no gcs/gcd appears on **GA**
  requests — a Meta/TikTok-only store with a perfect OneTrust setup loses
  10 points for a Google signal it never had reason to send; (b) rubric
  line 5 (−5) uses decodeConsent's `firedWhileDenied`, which filters
  `t.found` — and `found` includes script-only presence, so a tag
  blockedTags proves *never ran* can simultaneously be scored as "fired
  while denied." A clean non-EU store can therefore land ~80 "Fair"
  through no fault of its tracking. The rubric is published verbatim in
  the UI, which keeps this honest, but the two deductions should be
  re-scoped (consent deduction only when Google tags are present;
  firedWhileDenied excluding blockedTags).
- **2.5 (Minor) idConsistency strictness.** quality.js idConsistency:
  consistent iff the cross-step union has size 1 or every step's set is
  identical. A platform legitimately running two pixels on the homepage
  (brand + remarketing) and one on checkout is flagged inconsistent —
  arguably correct to surface, but the UI's green/amber framing calls it
  a data split; multi-pixel-by-design setups will read it as an error.
  Wording, not logic, is the risk.
- **2.6 (Minor) blockedTags residual shapes.** Beyond the documented
  exclusions (stub snippets, GTM-delivered tags): a tag whose library
  loads from a non-matching URL after a redirect, or whose global is set
  on a **namespaced** object the extractor doesn't read, presents as
  script-only → "present but not running" even though it ran under a
  different name. The 'likely' wording covers this; the GTM variant is
  honestly caveated in code (renamed dataLayer can mimic a silent
  container).
- **2.7 (Minor) Stack fingerprint soft spots** (stack-data.js): the
  dataset is admirably conservative (most entries need a distinctive
  global at confidence 100). Residual risks: jQuery's script patterns
  (`jquery.min.js`, `jquery.js`) miss the most common versioned filename
  (`jquery-3.7.1.min.js`) — usually rescued by the code.jquery.com host
  signal or the global, but a self-hosted versioned file with the global
  suppressed (noConflict) under-reports; select2/slick/fancybox rely on
  generic-word script substrings + class-based DOM signals (script 70 +
  dom 60-70) — a page with an unrelated `slick.js` carousel fork plus
  the class could false-positive. Both are edge-grade, not systemic.
- **2.8 (Minor) Payload validation depends on capture timing.** GA4
  purchase params are parsed from the resource log; a purchase completed
  in a **previous page view** (thank-you page reached before the audit,
  log already rolled) yields no purchase event to validate — the UI's
  "look complete" empty state is scoped to observed events, which keeps
  it honest, but first-time users may read it as "purchases are fine."

## 3. Store-readiness

- **3.1 (Important) Privacy policy coverage.** Per instructions the live
  policy was not fetched. What it MUST say vs what exists: the v2-era
  policy covers the audit + walk. v3.x added behaviours a store reviewer
  (and the user) must find in the policy: audit **history stored in local
  storage** (incl. what an entry contains — see §6.1), the **live
  watcher** (page interaction observation, session-only), **white-label
  branding + reminders + theme** in local storage, **history export/
  import by file**, and the **side panel / context menu** surfaces.
  STORE-LISTING's declarations already describe all of this correctly —
  the policy page must be brought to the same text before submission,
  and the pack's "to be hosted" line replaced with the real URL.
- **3.2 (Minor) Manifest is submission-clean.** MV3, version 3.1.0, name
  ≤ limits, description 128 chars (≤132, suite-asserted), icons
  16/32/48/128 present, no host_permissions, optional host permissions
  justified in the pack, single-purpose statement written. The
  description text itself should be swapped for the pack's short
  description at submission (§1.2).
- **3.3 (Important) Missing/stale store assets, precisely:**
  - Screenshots: plan exists (7) but is v2-era (§1.4) and **none have
    been captured** (owner-Chrome step). A v3 submission needs at least:
    side-panel workspace with tech stack, quality/health section, live
    watcher or walk matrix, dark mode — plus the existing popup shots.
  - Small promo tile 440×280: **not created** (pack says generatable
    from icons/generate-icons.mjs at submission).
  - Marquee promo tile 1400×560: not mentioned in the pack at all
    (optional, but it's the only large-format discovery surface).
  - Privacy policy URL field: blocked on §3.1.
  - Developer account: $5 registration untouched (owner-hand, by design).
- **3.4 (Minor) Category choice** (Developer Tools) and the
  profiling+auditing single-purpose framing are defensible and already
  written into the pack — good, because "technology profiler" +
  "marketing auditor" is exactly the kind of dual-purpose a reviewer
  probes.

## 4. UX gaps

- **4.1 (Important) Popup height.** popup.css fixes width 380px; the
  results now stack **eleven** sections (tags, blocked, stack, score,
  payload, consent, dedup, can't-see, watch, history, unidentified —
  popup.html section ids) plus walk UI. Chrome caps popup height
  (~600px), so a first-time user sees the score and the first tags and
  must scroll a long, dense column for everything else; the panel is
  where the product actually breathes, yet the path there is one button
  mid-scroll or a right-click the user must already know about. The
  first-run experience undersells v3.
- **4.2 (Minor) Panel discoverability.** background.js deliberately
  keeps the toolbar click on the popup (`openPanelOnActionClick:
  false`) — the right call — but nothing in the popup's *initial*
  (pre-audit) state mentions the panel; the "Open side panel" button
  appears with results. A one-line hint in the empty state would fix
  discovery cheaply.
- **4.3 (Minor) Restricted-page errors are handled** — popup.js:571 and
  panel.js:459 show the plain "can't be audited — browser pages
  (chrome://), the Web Store…" message, and `isAuditableUrl` gates
  http/https/file. file:// audits will still fail at injection without
  the "allow access to file URLs" toggle; the error text doesn't name
  that case. Minor.
- **4.4 (Minor) Walk × watcher interplay.** Both can be started on the
  same tab; they use separate session keys (`syncopsWalk`,
  `pa_live_events`) and separate bridges/markers, and the watcher only
  *wraps* `dataLayer.push` (appends still happen), so there's no data
  corruption path found. The gaps are experiential: navigating during a
  walk silently kills the watcher (page load destroys it) with no
  "watch stopped" signal, and starting a walk doesn't warn that a watch
  is running. Low risk, worth one line of UI state each.
- **4.5 (Minor) Dark mode** is variable-driven in popup.css/panel.css
  (full light + dark palettes at :root) and persisted; report stays
  light by design (print). Residual: `--faint` (#94a3b8 on white,
  ~2.9:1) is used for small helper text in light mode — below WCAG AA
  for 11px text.
- **4.6 (Minor) Accessibility basics.** Body text runs 11.5–12.5px with
  10.5px mono for IDs/evidence — small but consistent with the genre;
  `focus` styling appears once in popup.css and **zero** times in
  panel.css/report.css, so keyboard focus is browser-default in the
  panel. Buttons are real buttons (good); icon-only theme toggle relies
  on its glyph. No aria labels were audited in depth — flagging the
  focus-visible gap as the concrete item.

## 5. Code health

- **5.1 (Important) Duplication popup.js ↔ panel.js.** **34 functions
  share names** across the two files (computeBlocked, buildFixToggle,
  renderChannelRow, VALIDATOR_LINKS — verified byte-identical today —
  history/reminder/theme helpers, and more). This already bit once
  during the build (severity mapping had to be re-aligned; the walk ID
  adapter needed a parent-side reconciliation). Every future fix must
  be made twice, and the suites can't catch divergence in panel.js
  (see 5.2). A shared `ui-common.js` is the single highest-leverage
  refactor before the codebase grows again.
- **5.2 (Important) Test coverage holes.** The five suites exercise
  signatures/detector/matrix/quality/stack/watcher/watch-bridge and
  read popup.js as *text* for assertions. **panel.js, report.js and
  background.js are referenced by no test at all** (grep-verified) —
  their rendering, the report's history-index path, and the context
  menu wiring are verified only by hand. popup.js logic (consent-test
  state machine, history rendering) is likewise untested beyond string
  presence.
- **5.3 (Minor) profiler/ duplication.** Root stack-data.js /
  stack-matcher.js are **byte-identical** to profiler/ today (sha256
  verified in this audit) — but nothing enforces it: no test compares
  them, and the bench tooling loads the profiler/ copy while the
  product ships the root copy. First silent edit to either creates
  drift between "researched" and "shipped" datasets. Either delete
  profiler/ copies from the repo or add a hash-equality check.
- **5.4 (Minor) Sizes.** popup.js 1,702 lines / 63.5 KB and panel.js
  1,213 / 44.9 KB are the maintenance hot spots; quality.js 1,127
  lines is well-sectioned. detector.js grew 634 → 1,084 lines across
  v3 while staying additive — its header comments remain accurate.
  No dead code of consequence was found; the v1 `channels` compat view
  is still load-bearing (popup renders from it), not dead.
- **5.5 (Minor) Repo hygiene.** Four release ZIPs (v2.0.0–v3.1.0,
  ~300 KB total) sit in the project root alongside the source; they're
  release artifacts, not source — harmless, but they invite stale-ZIP
  confusion (the root ZIP is not the deliverable; the GitHub asset is).

## 6. Security / privacy

- **6.1 (Important) History payload exposure.** popup.js:1437 saves
  `audit: lastResult` **whole** into `pa_history` (chrome.storage.local,
  cap 50) — and the audit object includes `eventParams` with real
  parameter *values* (detector-capped: ≤40 keys, strings ≤120 chars).
  If a store's events carry an email, phone or user_data — exactly what
  the PII scan hunts — those values persist on disk, render into the
  report page when a history entry is viewed, and leave the browser in
  the panel's **history export JSON**. Nothing is transmitted (the
  zero-network claim holds), and it's the user's own machine — but it
  contradicts the plain reading of "values never shown or stored"
  (README.md:52-54, STORE-LISTING long description) and turns the
  export file into a PII-bearing artifact a freelancer might email to a
  client. Fix direction: strip or hash eventParams values before
  history save (keep keys + presence flags — diffs and validation
  summaries don't need raw values), and say so in the policy.
- **6.2 (Clean) Injection surface.** No `innerHTML` in shipped JS;
  popup/panel/report render page-derived strings via textContent
  helpers throughout (spot-checked in all three renderers). Detector
  runs in MAIN world by necessity and only *reads*; watcher modifies
  only `dataLayer.push` wrapping on the watched page, user-started.
- **6.3 (Clean) Bridges.** walk-bridge.js and watch-bridge.js both
  validate same-window source, origin, marker and payload shape before
  touching storage (walk-bridge.js:53-71, watch-bridge.js:41+);
  watch-bridge caps entries (300) and stores names only. The consent
  baseline and live events live in session storage and die with the
  browser, as the listing claims.
- **6.4 (Minor) Export files generally.** CSV/JSON audit exports and
  the copied text report contain pixel IDs, URLs and event params of
  the audited store — normal for the genre, but the export buttons
  carry no "this file contains your store's tracking details" hint.
  One line in the export row would match the product's honesty brand.
- **6.5 (Minor) stackCtx cookie handling** reads cookie *names* only
  (test-proven in run-stack-checks) — clean, and worth saying so in
  the policy since "cookies" is a word reviewers grep for.

---

## Prioritized improvements

**P0 — before store submission**
1. Update the live privacy policy to the v3.x behaviours (§3.1) and put
   its real URL in STORE-LISTING.md, replacing the "to be hosted" line.
2. Strip/hash eventParams values in history saves + history export
   (§6.1); align README/listing PII wording with what storage does.
3. Fix README's "carries your name, not ours" (§1.1) and sync the
   manifest description with the pack's short description (§1.2).
4. Re-shoot the screenshot set for v3: add side-panel/profiler, quality
   sections, walk matrix on the panel, dark mode (§1.4/§3.3); generate
   the 440×280 promo tile.
5. Re-scope the two unfair health-score deductions (§2.4) — they're
   user-visible claims about a store's competence; shipping them as-is
   to the Store invites the first bad review to be a correctness one.

**P1 — v3.2**
6. Extract `ui-common.js` for the 34 duplicated popup/panel functions
   (§5.1); add smoke tests for panel.js, report.js, background.js
   (§5.2), even if only render-against-fixture checks.
7. PII phone-rule tightening (§2.3): field-name priors + format
   requirements before flagging.
8. Consent decode: prefer the *latest* gcs/gcd in the log (or decode
   both default and current when they differ) and say which (§2.2).
9. Resource-buffer mitigation (§2.1): raise the timing buffer at
   injection time where possible and note snapshot timing in the UI
   ("audited at HH:MM — tags that load later won't appear; use Watch").
10. Popup first-run: panel hint in the empty state + a condensed
    results summary so the 380px column stops hiding v3 (§4.1/§4.2);
    profiler/ hash-equality check or removal (§5.3).

**P2 — later**
11. Focus-visible styles in panel/report CSS; `--faint` contrast bump
    in light mode (§4.5/§4.6).
12. Watch/walk mutual-state notes ("watch stopped — page navigated")
    (§4.4); file:// error text naming the file-access toggle (§4.3).
13. idConsistency wording for by-design multi-pixel setups (§2.5);
    jQuery versioned-filename pattern + slick/select2 signal review
    (§2.7); export-row sensitivity hint (§6.4); marquee promo tile
    (§3.3); move release ZIPs out of the repo root (§5.5).

*End of audit. All findings are evidence-tied to the files above; where
a behaviour could not be verified from the code (the live privacy
policy's current text), the report says what it must contain rather
than asserting what it does.*
