# Pixel Auditor — Everything That Exists & Everything Added (ledger, 4 Dec 2026, 20:40 +06)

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
