# Pixel Lens — Everything That Exists & Everything Added (ledger, 4 Dec 2026, 20:40 +06)

> **Rename (5 Dec 2026, owner pick):** "Pixel Auditor" → **Pixel Lens**, store title "Pixel Lens — Tag & Tracking Auditor". Reason: two other "Pixel Auditor" extensions already on the Chrome Web Store (Ratan Jha v2.7.6 + Jesper Åström) — ours would have been the third. TagScope and PixelProbe were checked and are also taken. Entries below dated 4 Dec use the former name; they are history and kept as written. Ships as v3.3.0. Repo rename to syncops-pixel-lens pending.

Status key: **LIVE** = on the public site · **BUILT** = in the extension code, checks pass · **READY** = prepared package, waiting on integration/owner · **PENDING** = not done yet.

## A. Extension core (v2.0.0, built 2 Dec) — BUILT, 128/128 checks

- 33-signature detection (Ad 14, Analytics 7, Tag manager 1, Experience & CRM 5, Consent 3, Chat 3) + GTM infrastructure row
- Triple-signal proof (global / script / network) with per-tag signal chips
- Exact IDs (GA4 vs Google Ads separated), 14 queue extractors, events mapped to the 9 standard funnel events for 11 readable platforms
- Duplicate-pixel + multiple-pixel warnings; unidentified scripts by hostname (max 15, never guessed)
- Coverage counts: core 7 channels + x-of-33 overall
- Funnel walk: per-domain permission (apex + www), session content scripts, compact page records in session storage, platforms × 9-events matrix (grid + aligned text), also-found list, full teardown on stop/discard
- Copyable plain-text reports (single-page + walk), honesty limitations inside every result object
- Deep Test doors in both report views
- Privacy architecture: no network calls (test-enforced), no standing host access, activeTab-only audits, textContent-only rendering
- Test suite: 128 checks, 5 layers, 3 fixtures; owner load-test runbook; store listing pack

## B. Added TODAY in the extension code — BUILT

- Popup footer version line: "v2.0.0 — check for updates" → /extensions/pixel-auditor (popup.html/css/js). Checks re-run after the change: 128/128.

## C. Added TODAY on the SyncOps site (by the SyncOps chat) — LIVE

- Scan-first funnel page at /tools/pixel-auditor (commit 1199fd6): scan as hero; found-vs-missing across the 33 signatures with the honest rule that only 12 can be judged from source — the rest say "Source scan can't see this", never fake "missing"; plain-words gap summary; service-line recommendation from the gaps; ORDER exit into the hire flow with the scan attached to the lead (source `pixel-auditor-scan`); extension launch-list exit
- Exits fix (commit 59536a9): both exit doors now also appear under the app-shell (no-verdict) and couldn't-read states, as shared components, honesty wording unchanged
- Real-store proof (honest, partial): Brooklinen + Gymshark = app-shell no-verdict; Allbirds = couldn't-read; re-proof after the exits fix was running at last report

## D. Added TODAY as prepared packages — READY (this chat)

- Dedicated extension chat (owns code/repo/content end-to-end)
- Distribution design: one page, two install channels (Store + direct ZIP), one console switch (store_status / store_url / current_version / zip_url); download never email-gated; mega menu record-driven, never hand-coded
- Extensions hub + page spec v1 (758 lines)
- Pixel Auditor page content pack v2 (849 lines): all 8 sections in order, 17 paste-ready copy blocks, 10-screenshot plan
- Console seed record (JSON, 6 blocks incl. store-listing mirror) + integrator notes — pours straight into the future Extensions tab; unknown links left null with notes, never guessed
- FEATURES-GAPS-AUDIT-2026-12-04.md and ARCHITECTURE.md (this folder)

## E. GitHub — DONE (4 Dec 21:05, fired with owner on screen)
- Repo LIVE + read-back verified: https://github.com/iadeshchandra/syncops-pixel-auditor (public, commit c84fa0f + icons commit; connector create_repository was 403, repo created empty via browser, code via connector push, icons via web upload)
- Release v2.0.0 LIVE + verified: https://github.com/iadeshchandra/syncops-pixel-auditor/releases/tag/v2.0.0 — asset syncops-pixel-auditor-v2.0.0.zip, GitHub-displayed sha256 matches ours (d7df1224…e25da3). Canonical zip_url + repo URL handed to SyncOps chat; seed record filled (zip_url, github_repo_url, changelog date 2026-12-04)
- Profiler step 1 DONE: benchmark prototype (≤~10 ms worst case at 7,500 techs, Node) + Round 1 dataset, 261 original fingerprints / 14 categories / zero overlap with the 33; real-data match 0.3–2.9 ms

## F2. Wave 1 / v2.1.0 — SHIPPED + verified (4 Dec 21:30)
- Pushed to repo main (commit 87478ca, remote manifest read-back = 2.1.0); Release v2.1.0 LIVE as Latest: https://github.com/iadeshchandra/syncops-pixel-auditor/releases/tag/v2.1.0 (GitHub-displayed asset sha256 == 218f99e6…cfe9). Seed record flipped to v2.1.0 zip_url + changelog; SyncOps chat notified to flip the site's download button.
- quality.js engine (validatePayloads / decodeConsent gcs+gcd / dedupReadiness / healthScore with literal RUBRIC / cantSeeChecklist / diffAudits / toCSV / toJSON) + detector param capture (9 extractors; Matomo/Plausible/X/LinkedIn/Hotjar honestly yield no params)
- Popup sections (score+rubric, payload, consent, dedup, can't-see, history+diff, exports) + white-label report.html (print→PDF)
- Suites: run-checks 129/129 (2 v2.0 assertions updated in place, walk-session protection kept scoped), run-quality-checks 66/66; hand spot-check: GA4 purchase missing currency/txn/items flagged exactly, consent all-denied decoded, score maths matches rubric
- ZIP built: syncops-pixel-auditor-v2.1.0.zip (51 KB, 17 files, manifest 2.1.0), sha256 218f99e6…cfe9

## F3. v3.0.0 COMPLETE — SHIPPED + verified (4 Dec 22:16)
- Everything built: profiler merged (detector stackCtx: 108 globals / 64 selectors / cookie names only), side panel + background.js (context menu), popup stack preview; Wave 2 all (watcher + bridge, ID consistency — adapter reconciled by parent, consent test, dup explainer, Shopify, signal-loss, gateway, PII, EC, JSON-LD, FIX_LIBRARY); Wave 3 + parked (journey templates, reminders, validator links, dark mode, history import/export); README + STORE-LISTING rewritten to v3.0.
- Integration by parent: run-checks assertions updated (permissions ×5, injection list, version), manifest 3.0.0. Suites: 129 + 66 + 24 + 63 = 282/282 green. No-network scan clean across all shipped JS.
- Pushed d564ff6 (remote manifest read-back 3.0.0); Release v3.0.0 LIVE as Latest, asset 104 KB, GitHub sha256 == 8c1d589b…b06. Seed record flipped; SyncOps chat notified (incl. profiler line for the page copy).

## F4. v3.1.0 — SHIPPED + verified (4 Dec 22:31)
- Blocked-state third state (quality.blockedTags/blockedSummary + detector scriptUrls; GTM silent-container flag; stub-snippet shape deliberately NOT flagged). Parent integration fix: blocked tags de-counted from found lists/coverage/text report in popup + panel (detector's found includes script-only presence — display layer now counts them once, as not-running).
- Credit pack: panel About block, popup services line, fix-list closing door, report footer credit.
- Suites 318/318 (129+66+24+63+36). Pushed 8c515a5; Release v3.1.0 LIVE as Latest (109 KB, sha256 583c3278…da6 GitHub-matched). Seed record flipped; SyncOps chat notified app-side only per owner's new routing rule (22:26).

## F. Still PENDING (nothing here is done until it says so)

- Extensions hub (/extensions) + /extensions/pixel-auditor page integration, and the console Extensions tab itself (SyncOps chat builds; seed record ready)
- 10–11 real screenshots (owner's Chrome, after load test)
- Owner load test → $5 Chrome Web Store developer registration → store submission (owner-hand gates)
- v2.1 improvements (from the gaps audit): persist last audit, why-it-matters lines, walk "capture now" for interaction events, Consent Mode readout, JSON export

## v3.1.1 — Privacy & Fairness (built 4 Dec, 358/358 checks)
- stripParamsForStore: history save, history export/import, client-report payload AND consent-test baseline all store stripped copies only (values → shape descriptors; GA consent codes preserved so stored audits still decode/validate/diff). Live view unchanged.
- Health score: Consent-Mode −10 only when Google tags/GTM present; blocked tags excluded from firedWhileDenied (decodeConsent-level fix — popup/panel/report all inherit).
- Manifest 3.1.1; description = store summary verbatim (131 chars).
- Listing/policy package rewritten: STORE-LISTING (single-purpose, anti-spam counted, title 69/75, justifications), PRIVACY-POLICY-REQUIRED-TEXT (+ verbatim Limited Use block for site), SUBMISSION-CHECKLIST Gates 0–5.
- BEST-IN-SECTOR-PLAN-2026-12-04.md holds the merged audit+research roadmap (P1: Shopify sandbox "not observable" verdicts, accuracy corpus, evidence drawer).
- v3.1.1 PUSHED 23:33 (commit 5b016f5, remote read-back verified) and RELEASED 23:34 as Latest: https://github.com/iadeshchandra/syncops-pixel-auditor/releases/tag/v3.1.1 — GitHub-displayed sha256 8b88eba5…fcabe == local. SyncOps chat notified app-side (record flip values only).

## v3.2.0 — Monetization scaffold (built 5 Dec, 387/387 checks)
- features.js: 25-flag registry (19 free = all current features; 6 pro candidates), ENFORCEMENT=false shipped, fail-open has() incl. unknown flags, cumulative plan ladder free⊂pro⊂agency, test-only hooks proven unused by shipped UI.
- Guards wired at startWalk (popup), openClientReport (popup), exportHistory (panel) — first-statement early returns, unreachable while enforcement off.
- Owner decision (5 Dec 00:07): stays FREE; system exists so price/feature control can be added from the console later. Design: MONETIZATION-SYSTEM-DESIGN-2026-12-05.md. Console Monetization section briefed to SyncOps chat (Part 1).
- OWNER CORRECTION 5 Dec 00:16: no hardcoded pro system. features.js REWORKED to design v2 (console-sovereign): 19 feature IDs only, no ladder/candidates/plan fields (grep-verified + source-level test assertions); has() resolves entitlement → console config → default TRUE, fail-open on 7 malformed-config shapes; arbitrary console plan names supported via config data. 393/393 checks (features suite now 35). SyncOps chat re-briefed (plans CRUD fully owner-defined, licenses manager, public config JSON, site pricing section).
- v3.2.0 PUSHED 5 Dec 00:26 (commit 2206dfa, remote read-back verified: version 3.2.0, zero hardcoded-plan traces in shipped features.js) and RELEASED as Latest: https://github.com/iadeshchandra/syncops-pixel-auditor/releases/tag/v3.2.0 — GitHub sha256 53eca004…06ad == local. Full console spec written (CONSOLE-SYSTEM-SPEC-2026-12-05.md) and briefed to SyncOps chat: multi-extension, ext_* collections fully separate from services data, console reports, hashed license keys. SyncOps chat notified app-side with flip values.

## v3.3.0 — Rename to Pixel Lens (built 5 Dec, rename only, no logic changes)
- Owner pick 5 Dec 13:56: "Pixel Lens" (verified clear on the store; TagScope + PixelProbe checked, both taken by competitors). Store title "Pixel Lens — Tag & Tracking Auditor" (35/75 chars). Brand line "Pixel Lens by SyncOps".
- manifest: name + default_title → "Pixel Lens", version 3.2.0 → 3.3.0; description unchanged (store summary verbatim, carries no name). Same 5 permissions, no host_permissions.
- Renamed in shipped code (popup/panel/report/background/features/quality/detector + all bridges, headers + credit lines + context-menu title + history export filename pixel-lens-history-*.json), manifest, README, ARCHITECTURE title, store pack (STORE-LISTING title/summary/single-purpose, PRIVACY-POLICY-REQUIRED-TEXT, SUBMISSION-CHECKLIST), CONSOLE-SYSTEM-SPEC current statements, OWNER-TEST + all 7 test suites (name assertion → "Pixel Lens", version assertions → 3.3.0), fixtures.
- Deliberately NOT renamed (see rename report): feature IDs + storage keys (stable keys), internal logic, FINAL-AUDIT-V3.2.0-2026-12-05.md (in-flight audit, untouched), dated 4 Dec design notes + AUDIT-V3.1 (history, rename note added), ADDED-LEDGER history entries, site-handoff/* (seed record slug pixel-auditor, /api/ext-config/pixel-auditor.json, /extensions/pixel-auditor, /privacy/pixel-auditor — all app-side, need a SyncOps-chat brief to move in the same window as the v3.3.0 push), popup EXTENSION_PAGE_URL now points at /extensions/pixel-lens (404s until the site page moves — same brief), GitHub repo URL in README (rename pending), old release ZIPs.
- NOT pushed, NO release created — push needs the owner's approval card (announce-wait-fire). ZIP built locally only.

## v3.3.0 — Final-audit P0 fixes (built 5 Dec, same release, 444/444 checks)
- All 5 P0s from FINAL-AUDIT-V3.2.0-2026-12-05.md fixed inside v3.3.0 (rename + fixes land as one clean release, per the audit §7). No rename changes beyond the rename above; FINAL-AUDIT file untouched.
- P0-1 Shopify sandbox: quality.js `checkoutSandbox()` (checkout URL + Shopify evidence: profiler match / Shopify global / Web Pixels URLs; URL alone never enough) + `shopifyCheck` now returns `checkoutSandbox`/`sandboxNote`/`sandboxSignals`. Popup calls shopifyCheck (new `renderShopify`, own section in popup.html) and on sandbox pages suppresses the NOT FOUND list + rewrites the coverage line and shows the Web Pixels explainer; panel does the same (renderSummary + missing list + renderShopify explainer); report.js suppresses "Core channels not found" + coverage line; plain-text report (buildReport) same. HealthScore skips the silent rule on sandbox pages; walk-bridge flags `checkoutSandbox` in the stored page record and matrix.js excludes sandbox pages from rows (kept in the page list, flagged; `sandboxPageCount` + text-matrix note).
- P0-2 Consent decode: `decodeGcd` accepts `1[13]` prefix, full letter map (granted t/v/r/n, denied p/q/u/m, unset l); `decodeConsent` takes the LAST gcs/gcd and flags first≠last; `decodeGcs` is case-insensitive and `-` decodes as "not required" (all three UIs' consentLabel render it).
- P0-3 `pa_last_audit`: both `saveLastAudit` (popup.js, panel.js) now store `storedAuditCopy(result)` — one line each. No raw write remains (grep-verified 0).
- P0-4 Payload line earned: new `Q.purchaseEventsObserved()` (purchase/add-to-cart/begin-checkout observations across both sources); all three renderPayloads show "look complete" only when ≥1 observed and no issues, else "No purchase or checkout event was observed on this page — nothing to validate yet…".
- P0-5 Fairness: decodeConsent excludes `network===false && events.length===0` stub-held tags from firedWhileDenied; healthScore silent rule excludes blockedTags(). Test fixture fixed: blockedMeta `eventCapable:false` → `true` (the real detector shape).
- Tests: +51 checks (run-checks 136, run-quality 94, run-v311 56; total 444/444). Every new check was proven fail-first against the pre-fix code (13 gcd/last-wins/gcs FAILs + TypeError on the absent new functions; 5 v311 FAILs on old quality.js; 12 wiring/pa_last_audit FAILs + 6 matrix/bridge FAILs on old UI files). One incident during fail-first: quality.js was overwritten with the old copy before its new version was saved elsewhere — reconstructed by re-applying the 8 edits from the backup and re-verified 94/94 + 56/56.
- Residuals (audit-prescribed scope, NOT fixed here): a consent-held stub still loses −5 silent (only the firedWhileDenied −5 was removed); the health score itself is not suppressed on sandbox pages (score 100 on an unobservable page remains possible — the NOT FOUND list + coverage are suppressed, which is the audit's stated acceptance criterion); no live-browser load test yet (owner-hand).
- ZIP rebuilt: syncops-pixel-lens-v3.3.0.zip, 27 files, 125,170 bytes, sha256 134cfa75d76ea68e29ca664f20c6de510d7003be25c79830bb0e67cb1ddaf9fd — supersedes the rename-only ZIP (873d016f…). Contents verified byte-identical to workspace. Manifest unchanged (Pixel Lens 3.3.0, same 5 permissions, no host_permissions); no-network scan clean.
- NOT pushed, NO release created — push needs the owner's approval card (announce-wait-fire).

## v3.3.1 — Pixel Lens logo ships (built 5 Dec, tag + lens + pixels)
- Owner picked the tag variant over the lens-on-square and over a third concept (pixel-check) — confirmed twice, 5 Dec 17:44 + 17:56. The mark: navy tag silhouette (pointed end, punched hole) + emerald lens + 2×2 pixel grid inside the lens. It replaces the SyncOps pulse mark, which the extension had borrowed from the studio's main logo — the extension now has its own mark.
- icons/icon16/32/48/128.png are the tag variant (128 sha256 5fb9730d…, 48 sha256 9d52a236…); icons/generate-icons.mjs rebuilds exactly these (fixed during the swap: it had still pointed at the candidate folder). popup.html + panel.html header SVGs aligned to the same tag + lens + pixels mark (report.html carries no brand mark). The pixel-check concept stays saved as a candidate (icons/check-variant/) — not shipped.
- Version bump only: manifest 3.3.0 → 3.3.1; version assertions in run-checks + run-features-checks → 3.3.1; store pack header → v3.3.1. No logic, permission, or feature changes.
- Tests: 444/444 green (136+94+24+63+36+56+35, re-run after the bump). ZIP: syncops-pixel-lens-v3.3.1.zip, 26 files, 126,077 bytes, sha256 7a6512b4cb715ae5db10f26b4b73a3ebd22fa9a41225f9aa394dcdbf024fc149 — contents verified byte-identical to workspace (manifest + popup.html + both icons diffed/cmp'd); manifest Pixel Lens 3.3.1, same 5 permissions; 0 pulse references in popup/panel.
- NOT pushed, NO release created — push needs the owner's approval card (announce-wait-fire). Site side (SyncOps chat): the /extensions page still reads "SyncOps Pixel Auditor" v3.2.0 with the pulse icon (owner screenshot 5 Dec 18:58) — flip to Pixel Lens v3.3.1 + new zip URL + new icon only after this release lands.
