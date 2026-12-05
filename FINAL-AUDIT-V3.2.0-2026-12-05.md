# FINAL AUDIT — SyncOps Pixel Auditor v3.2.0 (2026-12-05)
Reputation audit: the extension must WORK and give CORRECT data, or it
damages the owner's name. Read-only; no files modified except this report.
Suites re-run by the auditor: run-checks 129 · run-quality-checks 66 ·
run-stack-checks 24 · run-wave2-checks 63 · run-v31-checks 36 ·
run-v311-checks 40 · run-features-checks 35 = **393/393 green**.
No-network scan over all shipped JS: **clean** (no fetch/XHR/WebSocket/
sendBeacon/EventSource/eval/new Function). Method: code read + execution
of the real engines in Node against synthetic fixtures; every "proven"
finding below was executed, not read from comments. Two findings rest on
external behaviour not verifiable here (fbq/ttq queue draining — vendor
file fetch was 403-blocked; exact Chrome buffer size) and are flagged as
such.

## VERDICT: DO NOT SUBMIT — fix the P0 list first

The product is well-built and honest in intent, and 393 checks pass — but
the audit found **wrong verdicts a real store will act on** and **one broken
privacy promise**. All are fixable without redesign; none needs architecture.
The blocking list is short (5 items, §1). After P0, the remaining items are
P1/P2 and the extension is submittable.

## 1. P0 — blocking (fix before submission)

| # | Finding | Evidence | Fix |
|---|---|---|---|
| P0-1 | **Shopify checkout/thank-you: all 7 channels "NOT FOUND" while the same page scores 100 "Strong".** On extensibility checkout, pixels run in a sandboxed Web Pixels iframe no MAIN-world audit can see. The popup lists every channel as missing (`popup.js:473`), the printable report says "Core channels not found: Meta, Google Ads & GA4, …" (`report.js:162`), yet the empty audit scores 100. `shopifyCheck` exists but renders **only in the side panel** (`panel.js:939`); `popup.js` never calls it. A store owner will "fix" this by adding duplicate theme pixels — or conclude the tool is broken. | `popup.js:395-404,473`; `report.js:160-162`; `panel.js:934-960` | Add `checkoutSandbox` detection (URL pattern or Web Pixels signal); suppress the NOT FOUND list for ad platforms on such pages and render a Web Pixels explainer; call `shopifyCheck` in the popup too; exclude sandbox pages from the silent rule and walk matrix. |
| P0-2 | **Consent decode misreads current Google traffic.** `decodeGcd` requires a `^11` prefix, but real 2026 traffic uses `13…` → `present:false`, "No Consent Mode signals seen". Its letter map knows only `t`/`p`; `q`/`r`/`u`/`v`/`m`/`n` all decode to `unset` — the most common post-Accept state (`11r1r1r1r5`) reads as all-"not seen", and a reject reads as "not seen" instead of denied. Proven in Node. | `quality.js:270-283` | Accept prefix `1[13]`; map `{t,v,r,n}→granted`, `{p,q,u,m}→denied`, `{l}→unset`; take the **last** `gcs`/`gcd` in `gaRequests` (flag when first≠last); case-insensitive `gcs`; `-`→"not required". |
| P0-3 | **`pa_last_audit` persists the RAW audit on disk** in both UIs (`popup.js:1610`, `panel.js:539`), on **every** audit render — raw `eventParams` values (emails, phones, order totals) and full `gaRequests` URLs in `chrome.storage.local`. The v3.1.1 claim "only stripped copies are stored" is false while this key exists, and the v3.1.1 suite never asserts on it (0 hits), which is how it shipped green. No UI renders values and no export reads the key — disk persistence, not exfiltration — but the privacy promise is broken. | `popup.js:1606-1611`; `panel.js:535-543`; `popup.js:419`; `panel.js:527` | Route both `saveLastAudit` through `storedAuditCopy` (one line each); add a `pa_last_audit` assertion to `run-v311-checks.mjs`. |
| P0-4 | **"Purchase and checkout payloads look complete on this page"** shows whenever `issues` is empty — including a homepage audit where **zero** purchases were observed. The most misleading sentence in the product. | `popup.html:72`; `panel.html:63`; `report.html:73`; `popup.js:1237` | Show only when ≥1 purchase/checkout event was observed; otherwise "No purchase or checkout event was observed on this page — nothing to validate yet. Audit the thank-you page after a test order." |
| P0-5 | **Two v3.1.1 fairness holes.** (a) A consent-held stub pixel (global + queued ID, library held — the exact shape v3.1.1 protects) is accused of **"fired while denied"** (−5) plus silent (−5) = 90, because `decodeConsent` excludes only `blockedTags()` shapes, not stub-held tags with `network===false && events===[]`. (b) A blocked tag still loses −5 "silent" (`quality.js:437` has no blocked exclusion); the v3.1.1 "blocked-only → 100" test passes only because its fixture sets `eventCapable:false`, a shape the real detector never emits (`detector.js:1001` sets it from `eventSources`). | `quality.js:320-340` vs `990-1002`; `quality.js:437`; `test/run-v311-checks.mjs:182-186` | In `decodeConsent`, exclude any tag with `network===false && events.length===0` from `firedWhileDenied` (only observed firing counts). In `healthScore`, exclude `blockedTags()` from the silent rule. Fix the fixture to `eventCapable:true`. |

## 2. Reputation-risk register (condensed; full detail in §4)

| # | Risk | Likelihood | Harm | Evidence |
|---|---|---|---|---|
| R6 | Resource-timing buffer (150 entries) evicts late beacons; no mitigation, no truncation flag; `gaRequests` capped at 50, first-value-wins (a `gcs` on the 51st collect is invisible) | High | High | `detector.js:93-108,704-707`; zero `setResourceBufferSize` in repo |
| R7 | Queue-drain exposure: Meta/TikTok IDs+events exist only in stub queues; a drained post-load queue yields no IDs/events, −5, no payload validation. *Structural exposure + stub semantics — needs one live-browser confirmation (vendor file fetch was 403-blocked).* | High* | High | `detector.js` extractors read queues only |
| R8 | PII phone regex: false positives on order numbers, UUIDs, ISBNs, SKUs (`ORD-20261205-123456` → "phone"); false negatives on `+1 (555) 123-4567` and `555.123.4567`; `piiScan` never scans `gaRequests` or deep arrays | High | Med | `quality.js:828-875` (proven in Node) |
| R9 | Consent first-request-wins (grant-after-deny shows denied); `dataLayer` consent never read; lowercase `gcs` rejected | Med | High | `quality.js:286-290` |
| R10 | Health holes: checkout-only tags penalised on homepage audits; Google-present-but-no-request-yet −10; US/no-consent-required stores −10; unidentified-hosts >3 → −4 | Med | Med | `quality.js:418-452,437` |
| R11 | Payload validation ANY-bad-wins (good+bad in either order both error); `"$99.00"` → MISSING_VALUE; free $0 purchase → ZERO_VALUE error | Med | Med | `quality.js:186-192` |
| R12 | Stack false positives: single-signal-100 (24 globals incl. `Vue` alone, unanchored `/WordPress/` meta — "Not WordPress at all" → WordPress@100, `#__next` → Next.js + implied React); theme-implies-plugin (Flatsome → WooCommerce@100); **version cross-contamination proven** (Vue reported as v3.7.1 — jQuery's version) | Med | Med | `stack-matcher.js:45,363,394-412`; `stack-data.js:77,178,190,293-303` |
| R13 | `blockedTags` false negatives (failed/blocked fetch still logs a resource entry — status discarded) and false positives (page-scoped GTM, renamed dataLayer, lazy tags) | Med | Med | `quality.js:1004-1090`; `detector.js:93-108` |
| R14 | Walk/watcher: SPA steps unaudited; A→B→A double-counted; watcher dies silently on navigation/auto-stop; bridge read-modify-write race loses burst events; watcher covers only dataLayer/fbq/ttq, unlabeled | Med | Med | `popup.js:669-674,1103-1130`; `watch-bridge.js:30-50` |
| R15 | `idConsistency` blind to pixel dropout on a step (Meta present on home, absent on checkout → result `[]`, walk still prints "✓ Same IDs"); "Multiple pixels — fine if intentional" carries "remove one" fix steps | Med | Med | `quality.js:735-780`; `popup.js:919,978-990` |
| R16 | Event order destroyed (funnel re-sort hides purchase-before-add-to-cart); `dataLayerLog` has no timestamps, cap 100; matrix ✓ hides per-page absence | Med | Med | `detector.js:72-77` |
| R17 | Single-audit one-shot timing: tags loading after the click, consent-gated tags, interaction-injected tags missed; fast walk navigation drops pages | High | Med | `detector.js:1066-1084`; `popup.js:536-570,669-674` |

**Fix order (reputation first):** P0-1 + P0-4 + P0-2 → P0-5 → R6 + R7 (R7 after live-browser confirmation) → R8 + R12 → R9–R11, R13–R17. R6/R8/R12 are P1 (before submission recommended); R9–R11, R13–R17 are P2 (v3.2.x).

## 3. v3.1.1 + v3.2.0 verification (proven from code + tests)

- **Stripping (except P0-3): PROVEN.** 15 of 17 `chrome.storage.*.set` sites verified stripped or value-free (history, report payload, consent baseline all via `storedAuditCopy` → `stripParamsForStore`; shape format `'<value>'` / `'<N items>'`, recursive; `en`/`gcs`/`gcd` survive verbatim; stored audits re-decode consent, re-validate and diff cleanly). All export paths are value-free (CSV/JSON never serialise `eventParams`/`gaRequests`; history export re-strips, so even pre-3.1.1 entries are neutralised on export).
- **Health-score re-scoping: PROVEN** for the canonical shapes. Google-scoping of the −10 (tag, channel, or GTM container) is real; `firedWhileDenied` filtering lives once in `decodeConsent` and all three consumers (popup, panel, report) inherit it. Manifest description == store summary byte-for-byte, both 131 chars.
- **v3.2.0 scaffold: PROVEN.** `features.js` carries zero plan/pricing/tier data (grep: no plan names, prices, currencies, `pro`/`agency`/`premium`/`tier`); `has()` fails open in the order entitlement → config → default true; all three guards (`popup.js:654` startWalk, `popup.js:1501` openClientReport, `panel.js:414` exportHistory) cannot trigger with enforcement off; no shipped UI calls the test-only hooks; nothing user-visible changes.
- **Security: PROVEN.** Zero `innerHTML`/`outerHTML`/`document.write`/`eval`/`new Function` in shipped JS (one hit is a comment); all rendering via `textContent`; report renders stored data as literal text (hostile values cannot inject); walk permission is requested scoped (domain + www/apex twin) and removed on stop/discard/failure — **except** one should-fix: no startup reconcile, so a browser close mid-walk leaves the grant lingering (scripts don't persist, only the grant). Features scaffold has no network/DOM/chrome APIs, is never injected into pages, has no message listener — unreachable from a malicious page. Storage inventory complete (6 local keys, 4 session keys; no `storage.sync`; no device/entitlement data stored).
- **Clean bill where earned:** signature matcher (subdomain rules, `file.php` basenames, Segment corroboration) and stack threshold behave as documented — most naive substring false positives (own `my-jquery.js`, imgix-only, slick-alone) correctly return nothing; bridges validate origin/marker/shape; `idConsistency` language itself is neutral; consent footnotes scope the decode to Google requests.

## 4. Correctness detail (summary; mechanisms proven in Node)

- **Detector timing:** one snapshot, no re-poll — tags loading after the click (consent-accept loads GTM, lazy chat/pixel, interaction-injected tags) are invisible and reported as not found; nothing labels them "not yet loaded".
- **Consent (beyond P0-2):** first-request-wins means grant-after-deny shows denied; `dataLayer` consent never read; `G1--` ("not required", US traffic) renders as "not seen".
- **Blocked tags:** failed/blocked fetches still log resource entries (status discarded), so genuinely blocked tags can be missed; page-scoped GTM (tags only on checkout) is reported "present but not running — likely blocked" on the homepage.
- **Payloads:** observation dedupe is by `sigId|event|code`, so one bad observation condemns a good twin; `"$99.00"` fails `parseFloat` → MISSING_VALUE; a free $0 purchase is flagged ZERO_VALUE.
- **Stack:** single-signal-100 entries, theme-implies-plugin chains, and version cross-contamination (see R12) are the residual false-positive surface; `implies` renders at confidence 100 with no `excludes` anywhere in the dataset.
- **Walk/watcher:** SPA route changes produce no new audit; A→B→A double-counts; watcher dies silently on navigation/auto-stop; bridge read-modify-write race loses burst events; watcher covers dataLayer/fbq/ttq only, unlabeled.
- **Event order:** funnel re-sort destroys observed order (purchase-before-add-to-cart displays correctly); `dataLayerLog` has no timestamps and a 100-entry cap.

## 5. Feature completeness — the utility map

| Feature | Where | User job it serves | Evidence |
|---|---|---|---|
| 33-tag detection, triple-signal (globals + scripts + resource log), exact IDs | Popup, panel, report | "Which tags run here, and whose are they?" | run-checks 129 |
| 261-tech profiler with evidence + confidence | Popup (preview), panel | "What is this store built on?" | run-stack-checks 24 |
| Blocked third state + silent-GTM flag | Popup, panel, report | "Is it installed but not running?" | run-v31-checks 36 |
| Funnel Walk (platforms × 9 events, cross-page ID consistency) | Popup, panel | "Does tracking survive the whole journey?" | run-wave2-checks 63 |
| Live event watcher (dataLayer/fbq/ttq) | Popup, panel | "What fires when I click?" | run-wave2-checks 63 |
| Purchase/checkout payload validation (value/currency/items/txn id) | Popup, panel, report | "Is my revenue data complete?" | run-quality-checks 66 |
| Consent Mode v2 decode + reject-all guided test | Popup, panel, report | "Is consent actually enforced?" | run-quality-checks 66 |
| Health score + published rubric + fix library | Popup, panel, report | "How bad is it, and what do I do?" | run-quality-checks 66 |
| PII scanner (field name + kind only) | Popup, panel | "Am I leaking customer data?" | run-quality-checks 66 |
| History + before/after diff, CSV/JSON export | Panel | "Did the fix work?" | run-checks 129 |
| White-label client report (user's name, studio footer) | Report page | "Show my client the proof" | run-checks 129 |
| dataLayer timeline, Enhanced Conversions, JSON-LD sanity, Shopify era check | Panel | "Deepen the diagnosis" | run-wave2-checks 63 |
| Dark mode, reminders, walk templates, validator deep links | Popup, panel | "Use it daily" | run-checks 129 |
| Feature-flag scaffold (enforcement off, fail-open) | features.js | Future console-controlled plans | run-features-checks 35 |

**Top 5 utility gaps a paying user would feel first** (from BEST-IN-SECTOR-PLAN P1/P2):
1. **Shopify "not observable" verdicts (P0-1) — a credibility gap, not a nice-to-have.** The single most common paid-audit page.
2. **Evidence-per-finding drawer** — every verdict expandable to its signals (the standard serious tools are moving to).
3. **Non-Google consent enforcement + post-interaction re-watch** — consent is half the product's promise and today it is Google-only, first-state-only.
4. **Published accuracy corpus** — versioned ground-truth demo pages with expected verdicts; no incumbent publishes one, and it is the trust asset that justifies charging.
5. **CAPI dedup assistant + GTM fix snippets** — the bridge from "you have a problem" to "here is the fix", which is what turns a free auditor into a paid one.

## 6. Why users will pay — honest assessment

**Commercial-value features (the ones that justify money):** payload validation (it guards revenue), consent truth (it guards legal exposure), the blocked third state, cross-page ID consistency, and history/diff (proof the fix worked). These answer questions that cost real money — that is the paid layer's spine, and it is exactly what no free rival offers in one place.
**Free-goodwill features:** the profiler, the audit itself, the white-label report, dark mode, reminders. They earn installs, reviews and distribution; gating them would destroy the funnel.
**The honest ceiling:** nothing in this product can verify server-side CAPI from a browser, and the store listing says so. The paid story must stay "we prove the client side is right and hand you the server-side proof path (Deep Test)", never "we verify CAPI". The moment the tool claims what it cannot see, the reputation it sells on is spent.

## 7. Rename note (owner decision, 2026-12-05 — arrived during this audit)

The owner renamed the extension **Pixel Lens** (store title "Pixel Lens — Tag
& Tracking Auditor") because two other "Pixel Auditor" extensions already
exist on the Web Store (Ratan Jha v3.x and Jesper Åström) — ours would have
been the third. TagScope and PixelProbe were checked and are also taken.
The rename ships as **v3.3.0**; the repo rename to `syncops-pixel-lens` is
pending. This audit's verdict is name-independent and stands as written.
Two consequences for the release plan: (1) the store listing's title line
("Pixel Checker & Tag Auditor — SyncOps Pixel Auditor…") is now stale and
must be rewritten to the Pixel Lens title before submission; (2) the P0 fixes
in §1 should ride **inside v3.3.0** rather than as a separate v3.2.1, so the
rename and the correctness fixes land as one clean release — do not ship a
renamed build that still contains the Shopify "NOT FOUND" and consent-decode
defects.

## 8. Scope limitation (must be closed before submission)

Three dimensions of the requested audit were **not completed in this pass** and must be audited separately before submission: claims-vs-code for all public text (README, store listing, privacy-policy required text), store-readiness (manifest/assets/checklist), and failure modes on real pages (restricted pages, CSP, denied permissions, no-tag pages). This report covers correctness, v3.1.1/v3.2.0 verification, security/privacy, and the utility map only. Do not treat this as a complete submission audit.
