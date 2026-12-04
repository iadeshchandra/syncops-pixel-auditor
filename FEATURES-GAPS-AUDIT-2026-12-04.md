# SyncOps Pixel Auditor v2.0.0 — Features, Gaps & Improvements

Verified 4 Dec 2026 against the shipped code. Automated checks: 128/128 passed (re-run today, incl. after the popup version-line change).

## Features (all live in the code today)

### Detection
- 33 tag signatures in 6 families — Ad platforms 14 (Meta, Google Ads & GA4, TikTok, Pinterest, Snapchat, Reddit, Bing UET, X/Twitter, LinkedIn Insight, Quora, Taboola, Outbrain, Criteo, Amazon Ads); Analytics 7 (Segment, Adobe Analytics/Launch, Matomo, Plausible, Mixpanel, Amplitude, Heap); Tag manager 1 (Tealium); Experience & CRM 5 (Klaviyo, Microsoft Clarity, Hotjar, FullStory, HubSpot); Consent 3 (OneTrust, Cookiebot, Usercentrics); Chat 3 (Tawk.to, Intercom, Crisp). Plus Google Tag Manager containers as a separate infrastructure row (container IDs + dataLayer presence).
- Triple-signal proof per tag: page global + loader script + the page's own resource log (beacon requests). Each result shows which signals proved it (chips). A pixel is caught even if a tag manager wraps its global, or it exists only as a fired beacon.
- Exact IDs, separated properly: GA4 vs Google Ads IDs never lumped; per-platform pixel/container/site IDs extracted from globals, scripts and beacon URLs.
- Events observed, mapped to 9 standard funnel events (PageView, ViewContent, AddToCart, InitiateCheckout, AddPaymentInfo, Purchase, Lead, CompleteRegistration, Search) for the platforms whose queues can be read (Meta, Google, TikTok, Pinterest, Snapchat, Reddit, Bing, Klaviyo, Matomo, Segment, Plausible). X events are opaque IDs and are honestly never mapped.
- Warnings: same pixel installed twice (double-counting risk); multiple different pixels on one channel.
- Unidentified third-party scripts listed by hostname only — never guessed.
- Coverage counts: core 7 channels + overall "x of 33 known tags".

### Funnel walk
- Type a domain → Chrome asks permission for that domain only (+ www twin) → walk home/product/cart/checkout in one tab; every page auto-audited on load into session storage.
- Final report: platforms × 9-events coverage matrix (on-screen grid + aligned plain-text table), pages visited with per-page finds, also-found non-event tags.
- Stop/discard unregisters the scripts and removes the domain permission. Recordings live in chrome.storage.session only and die with the browser session.

### Reporting & funnel doors
- One-click copy of a plain-text audit report (single page and walk versions), with the honesty line built in.
- Deep Test door in both reports ("Get the server-side half checked" → /services/deep-test).
- Popup footer: studio line + "v2.0.0 — check for updates" → /extensions/pixel-auditor (added 4 Dec).

### Privacy & safety design
- No network calls anywhere; nothing collected, nothing transmitted; no analytics; no accounts.
- Minimal permissions: activeTab + scripting + storage. NO standing host access (host access exists only as optional permissions, granted per-domain at walk time and removed on stop).
- Audits run only on user click. Page-supplied strings render via textContent (no injection from audited pages). No background service worker, no remote code.

## Gaps — product (things it cannot do today)

1. **Server-side is invisible — by physics, stated on its face.** No CAPI verification, no event_id deduplication check, no server event quality. The Deep Test is the bridge, not a fix inside the extension.
2. **Cross-origin iframes are invisible** — pixels inside embedded checkouts/widgets on other domains are missed.
3. **Point-in-time only.** Single-page audit sees events fired up to the click; events after the click are not seen. In a walk, capture happens on page load — interaction events that fire without a page load (e.g. an AJAX AddToCart) can be missed.
4. **GTM is a black box beyond the container ID.** It does not list which tags fire inside a container, their triggers, or Consent Mode state.
5. **Presence, not quality, for most tags.** For ~22 of 33 signatures it proves existence (+ID) but does not validate event parameters (value, currency, item IDs), consent state (ad_storage/analytics_storage), or firing counts beyond duplicate-init warnings.
6. **No memory.** Single-page results vanish when the popup closes; walk data dies with the session. No history, no before/after compare, no re-audit diff.
7. **No export except copy-text.** No PDF/CSV/JSON download, no shareable link, no saved reports.
8. **Popup-only surface.** The popup closes when the user clicks the page; no side-panel or full-tab mode for long reports/matrices.
9. **English only, Chrome-desktop only.** No localisation; no Firefox build; Edge untested (MV3 zip may load, not verified or claimed).
10. **No guidance layer.** Findings are factual, but there is no severity ranking, no "fix this first" order, and no per-finding fix instructions (deliberately no fake score — but prioritised plain-words guidance is possible without inventing a score).

## Gaps — distribution & proof (state on 4 Dec 2026)

- Not yet installed in a real Chrome (owner load test pending — runbook ready).
- GitHub repo + Release ZIP not yet live (prepared; fires with the owner at his screen).
- Chrome Web Store: not registered ($5, owner's hand), not submitted; listing pack ready.
- Screenshots: none captured yet (10 specified; all wait on the owner's Chrome).
- Site: /extensions hub + /extensions/pixel-auditor page not yet integrated (content pack v2 + console seed record prepared and handed over).
- Testing: 128 automated checks are fixture/unit level (Node vm + stubs). No real-browser end-to-end tests, no CI, and walk behaviour (permission prompt, content-script registration, storage.session) is only owner-test provable today.

## Improvements — recommended order

### v2.1 (small, high value)
- Persist the last single-page audit in session storage so closing the popup doesn't lose it.
- Per-finding plain-words "why it matters + what to check" line for the top warnings (duplicate pixel, missing Purchase in walk, unidentified hosts) — guidance without a score.
- Walk: also re-capture on SPA route changes / a "capture this page now" button during a walk, so interaction events aren't missed.
- Consent Mode readout for Google tags (ad_storage, ad_user_data, ad_personalization, analytics_storage states) when gtag is present.
- JSON export next to Copy report (same data, machine-readable for developers).

### v2.5
- GTM container inventory: list dataLayer event names observed + which known platforms fired *through* the container during the walk.
- Event-parameter spot checks for Purchase (value/currency present?) on readable queues.
- Side-panel mode for walk reports and matrices.
- Saved audit history (local only) + diff between two audits of the same page.

### v3 candidates
- Firefox/Edge builds from the same source (after store launch proves demand).
- Localisation of the popup (EN first shipped; BN/HI later, matching SyncOps' audience).
- Optional, off-by-default, user-triggered "send this report to SyncOps" deep link that pre-fills the Deep Test order with the report attached (the funnel door, productised — still zero silent transmission).
