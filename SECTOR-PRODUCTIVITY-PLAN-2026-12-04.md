# Sector Productivity Plan — from deep research, 4 Dec 2026

Full sourced report: ~/workspace/research_notes/pixel-auditor-sector-productivity-20261204-1514/report.md

## Headline finding
The gap in this sector is NOT more tag detection. Incumbents are single-vendor
(Meta/Google/TikTok helpers), browser-only with no client-ready output, and no
history. The winning moves are: payload quality, consent truth, and proof
(history/diff/export). Detection breadth is table stakes.

## Evidence highlights
- 23,367-site EU scan: 66.7% of GA/GTM sites had NO consent default; GA fired
  after Reject on 231 sites, Meta on 381 (bannerproof/dev.to).
- Consent Mode v2 enforcement (EEA/UK, Jul 2025) caused ~90% overnight drops
  in one documented case.
- Pixel-only signal loss 30–50% (Safari ITP / iOS ATT / ~30% blocker use) —
  a RANGE to cite, never a per-store number we fabricate.
- Shopify checkout extensibility: non-Plus auto-upgrade deadline 26 Aug 2026;
  /thank_you → /thank-you broke URL-based goals.
- Wappalyzer posts visited hostnames+tech to its servers by default — our
  collects-nothing law is the clearest differentiator in the market.
- Tag Inspector (~$14,950/yr class) locks free export — a G2 reviewer said the
  locked export blocked sharing with colleagues. Never paywall export.
- Meta Pixel Helper now requires Facebook login (Feb 2026) and is Meta-only.

## Build waves (all zero-backend, MV3-feasible unless noted)
### Wave 1 — v2.1 "Quality & Proof"
1. Purchase payload validator (items/value/currency/transaction_id per platform) — M
2. Consent Mode v2 decoder + pre-consent firing list (legal cookieless pings labelled) — M
3. Local history + before/after diff — M
4. White-label PDF/CSV/JSON export (print-page route; blob tabs break under MV3 CSP) — M
5. Health score with published rubric — S–M
6. "What we can't see" checklist → Deep Test door — S
7. Dedup-readiness: event_id presence check on browser events — S
### Wave 2 — v2.5 (owner-added top 3, this chat 2026-12-04 21:32)
W2-A. **Live event watcher** — keep listening after page load; events from clicks/interactions (add-to-cart, mini-cart, coupon) stream in live. The biggest capability jump left: most tracking bugs live in click moments a load snapshot can't see.
W2-B. **Cross-page ID consistency** — during Funnel Walk, verify every page carries the SAME pixel/property IDs; flag a checkout or builder page running a different Meta pixel / GA4 property (silent data split).
W2-C. **Reject-all consent test** — guided: record fires → user clicks banner "Reject all" → record again → diff shows what kept firing anyway (the exact leak the 23,367-site study exposed).
8. Duplicate-source explainer — M
9. Shopify checkout-extensibility check — S–M
10. Signal-loss risk indicator (cited range + observed risk factors only) — S
11. Google Tag Gateway detector (script-load domain) — S
12. Local PII-in-payload scanner (emails/phones leaking into event params) — M
13. One-click fix library (ships in-package; MV3 bans remote code) — M
### Wave 3
14. Guided multi-page walk (user-driven only; true crawl needs backend) — L
15. Re-check reminders + audit bundles (reminder, never fake monitoring) — S
16. Product JSON-LD sanity (AI-shopping readiness) — S

## Parked ideas (owner-reviewed 2026-12-04, not yet scheduled)
- dataLayer timeline (chronological push stream for GTM sites)
- Enhanced Conversions presence detection (hashed user-data signals in payload)
- Ad-blocker-active warning ("results may be incomplete on this browser")
- Platform validator deep links (Meta Test Events, GA4 DebugView…) beside each platform
- Dark mode (popup + side panel), right-click "Audit this page", history import/export as file

## Never build
Crowdsourced data collection (kills the differentiator) · fake scheduled
monitoring · "CAPI verified" claims · attribution/ROAS dashboards · auto-fix /
tag injection · login walls · AI-chatbot auditor (needs backend) · precise
per-store loss percentages.

## Caveats
Ratings/prices from aggregators, not live store pages — re-check before
external use. Server-side adoption figures conflict (60–70% "some" vs 19%
"full") — cite neither without scope. Consent-scan % is single-source
(mechanism corroborated).
