# Best-in-Sector Plan — merged verdict, 4 Dec 2026

Sources: AUDIT-V3.1-2026-12-04.md (internal audit, 318/318 checks green) +
deep research round 2 (~/workspace/research_notes/pixel-auditor-best-in-sector-round2-20261204-1641/report.md).

## Where we already lead
- Zero-network / collects-nothing is REAL and test-enforced (incumbents phone home; Meta's own tool is 2.0/5 with ~3M users).
- Depth nobody free offers: payload validation, consent decode, blocked third state, cross-page ID consistency, history+diff, white-label reports.
- Published health-score rubric; per-detection evidence.

## P0 — before store submission
### Code (v3.1.1)
1. Strip eventParams VALUES before history save/export (keep field names + shapes) — privacy promise alignment.
2. Health-score re-scope: no Consent-Mode deduction when no Google tags present; blocked tags can't count as "fired while denied".
3. Manifest description refresh (still v2 text); README fixes ("carries your name, not ours" is now false — footer credit; walk permission wording; suite table).
### Listing & policy package
4. Single-purpose rewrite: ONE job framing — "understand a page's tracking and the technology behind it"; profiling = context for tag ownership. NO lead-gen/prospecting language anywhere (two-purpose removal risk).
5. Anti-keyword-spam pass: never list 33 tags / 261 techs as a keyword list in the listing; natural sentences only; ≤5 repeats of any keyword.
6. Keyword-first title (75 chars) + 132-char summary written for search.
7. Privacy package: policy updated for v3 behaviours (history, watcher, panel, reminders, import/export); dashboard wording "reads locally, transmits nothing" (local processing still counts as handling under Limited Use — never claim "handles no data"); 3 data-use certifications; verbatim Limited Use statement hosted on the studio site (SyncOps chat hosts; extension chat supplies text).
8. Permission justifications per permission, feature-named (cross-page walk for optional host perms; sidePanel never auto-opens — it doesn't).
9. Asset set: 5× 1280×800 annotated screenshots (v3 features, from owner's Chrome), 440×280 promo tile, 1400×560 marquee, short YouTube demo. Listings without the tile rank after those with it.
10. Funnel hygiene: Deep Test/services CTAs are fine (own service, user action); NO referral codes anywhere in extension or reports (affiliate rules, enforced Jun 2025).

## P1 — v3.2 product
11. **Shopify sandbox-aware verdicts (CRITICAL)**: on extensibility checkout/thank-you, custom pixels run in a sandbox invisible to page tools — verdict must be "not observable from the page" not "missing". (Google Tag Assistant falsely reports NO tags there — the sector's #1 false-negative trap; Plus scripts sunset 28 Aug 2025, non-Plus 26 Aug 2026.)
12. Evidence-per-finding drawer (every verdict expandable to its signals — matches Trackingplan's "two independent evidences" standard).
13. Consent: non-Google enforcement view (Consent Mode governs Google tags only) + post-interaction re-watch (consent state after banner interaction, not just first code in log — also fixes audit's first-gcs/gcd issue).
14. Consent report scope language (Nov 2026 Reject-All wiretap suits — reports must state what was observed, where, and its limits).
15. CAPI dedup assistant (deepen event_id guidance toward the paid audit).
16. ui-common.js extraction (popup/panel share 34 functions; diverged once) + smoke tests for panel/report/background (currently zero test coverage).
17. PII phone-rule tightening (order numbers/SKUs false-positive as phones); resource-timing buffer mitigation (raise/observe early beacons); latest-state consent decode.
18. Published accuracy corpus: versioned ground-truth demo pages + expected verdicts — NO incumbent publishes one; open trust gap.
19. Review engine (never gated/incentivized — policy): a tasteful in-product "rate us" link after a successful export; reply to reviews within 48h. Featured badge sunsets Aug 2026; recent-review velocity is the quality signal now.

## P2 — later
20. DE/FR/ES listing localization; GTM fix snippets; MCP/AI export that preserves zero-network (local/user-key only); focus/contrast fixes (light-mode faint text ~2.9:1); popup first-run/panel discovery (panel is where the product breathes; popup is 11 sections deep).

## Kill risks
Single-purpose removal post-launch · Shopify false negatives destroying agency trust · blocked-vs-absent confusion (mitigated v3.1) · consent "PASS" liability · Google tag→GTM container changes (Nov 2026–Jan 2027) · ANY analytics/AI call-home would erase the zero-network moat — never add one.

## Competition notes
New free entrants exist (Alioramus — 15 platforms/100 checks; Fluxito — 22 platforms; open-source ai-tag-debugger). Do NOT compete on catalogue size (BuiltWith ~127k techs, Wappalyzer Pro $250/mo). Win on depth + honesty + proof.
Analyzify's "99% accuracy" is unsubstantiated — never reuse such claims.
