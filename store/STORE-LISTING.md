# SyncOps Pixel Auditor — Chrome Web Store listing pack (v3)

Prepared for the owner's store submission. **Not submitted.** Publishing needs
the owner's $5 one-time Chrome Web Store developer registration on his own
Google account (see the last section) — that step is his, and nothing in this
pack has been uploaded anywhere.

---

## Listing name

**SyncOps Pixel Auditor**

## Short description (132 characters max — keep the manifest description in step with this at submission)

> Audit pixels, tags & tech stack — 33 tracking signatures, 260+ technologies, payload & consent checks, funnel-walk coverage.

## Long description

> **See which pixels and tags are really on your page — in one click.**
>
> SyncOps Pixel Auditor inspects the page you are looking at and reports the
> browser tags that are actually installed, across 33 known signatures in six
> families:
>
> - **Ad platforms** — Meta (fbq), Google Ads & GA4 (gtag), TikTok (ttq),
>   Pinterest (pintrk), Snapchat (snaptr), Reddit (rdt), Bing UET (uetq),
>   X/Twitter, LinkedIn Insight, Quora, Taboola, Outbrain, Criteo, Amazon Ads
> - **Analytics** — Segment, Adobe Analytics / Launch, Matomo, Plausible,
>   Mixpanel, Amplitude, Heap
> - **Tag managers** — Google Tag Manager containers, Tealium
> - **Experience & CRM** — Klaviyo, Microsoft Clarity, Hotjar, FullStory,
>   HubSpot
> - **Consent** — OneTrust, Cookiebot, Usercentrics
> - **Chat** — Tawk.to, Intercom, Crisp
>
> Detection combines three signals — the page globals a library sets, the
> script URLs it loads from, and the requests visible in the page's own
> resource log — so a pixel is caught even when a tag manager wraps its
> global. Every result shows which signals proved it.
>
> For every tag it shows:
>
> - **Found or missing**, so you can see your coverage at a glance
> - **The exact pixel and container IDs** installed — GA4 and Google Ads IDs
>   are reported separately, never lumped together
> - **The standard events observed on the page** — PageView, ViewContent,
>   AddToCart, InitiateCheckout, AddPaymentInfo, Purchase, Lead,
>   CompleteRegistration, Search — only the ones that genuinely fired
> - **Warnings that matter**: the same pixel installed twice (a common cause
>   of double-counted conversions), or several different pixels on one
>   channel
> - **Unidentified third-party scripts**, listed by hostname — loaded by the
>   page but not in our signature library. We list them; we never guess
>   what they are.
>
> **New — the funnel walk.** Type a domain, grant permission for that domain
> only, and walk the funnel like a buyer: home, product, cart, checkout.
> Every page is audited as it loads, and at the end you get a **coverage
> matrix — platforms × funnel events** — showing exactly which platform saw
> your AddToCart and which never saw your Purchase. Stopping the walk
> removes the recording scripts and the domain permission. Steps you did
> not visit are not audited, and the report says so. Journey templates
> (Ecommerce or Lead-gen) guide the walk with an expected-steps checklist,
> and the walk verifies the **same pixel IDs appear on every page** — a
> different ID on checkout is a silent data split, and the report flags it.
>
> **Past "is it there" to "is it working" — quality & proof.** Purchase and
> checkout payloads are validated (items, value, currency, transaction ID —
> the fields revenue depends on). Consent Mode v2 signals are decoded into
> plain granted/denied states, with a guided **reject-all consent test**:
> record what fires, reject cookies on the site, and see what kept firing
> anyway. A **health score with a published rubric** lists every deduction.
> Dedup-readiness shows whether an event_id is even present. A **live event
> watcher** streams events while you use the page — add-to-cart and coupon
> moments a page-load snapshot can't see. Findings come with plain-language
> explainers and step-by-step fixes, plus checks for Shopify's checkout
> changeover, Google Tag Gateway, signal-loss risk factors, personal data
> leaking into event parameters (field names only — values are never shown
> or stored), Enhanced Conversions and product structured data.
>
> **The tech stack, alongside the tracking.** The side panel — the full
> workspace, one click or right-click "Audit this page" away — also
> profiles the site's technology: **260+ technologies** (ecommerce
> platforms, WordPress themes and plugins, payments, reviews, frameworks
> and more) from our own fingerprint dataset, each with the evidence that
> proved it and a confidence score. One page, one click: what it's built
> with, and whether its tracking works.
>
> **Proof you can hand to a client.** Audits are saved locally with
> before/after diffs — re-audit a store and see exactly what changed.
> Export CSV or JSON, or open the **white-label client report** with your
> own name on it and save it as a PDF. Re-check reminders (checked when you
> open the extension — a reminder, never monitoring) nudge you to re-audit
> in 7 or 30 days, and every found platform links to its own official test
> tool. Light and dark themes included.
>
> One click copies a plain-text audit report — single page or full walk —
> that you can send to your developer or your tracking specialist.
>
> **What this auditor honestly cannot do:** it sees browser-side pixels only.
> The server-side half — Conversions API — cannot be seen from a browser; it
> is verified inside each platform's own test tools. The auditor says so on
> its face, and points you to a Deep Test if you want that half checked
> properly.
>
> **Private by design:** audits run only when you click. Funnel-walk
> recordings live in your browser's session storage, on your machine only,
> and disappear when you stop the walk or close the browser. Saved audit
> history, reports, reminders and settings live only in your browser's
> local storage, on your device — they are never transmitted anywhere. No
> data is collected, nothing is sent anywhere, and there is nothing to
> sign up for.
>
> Built by SyncOps Studio — a server-side tracking practice. You hire the
> architect, not a server.

## Category & audience (for the submission form)

- Category: **Developer Tools** (fallback: Productivity)
- Language: English
- Audience: store owners, media buyers, and tracking/analytics implementers
  who need to know what is actually installed on a page — and across a whole
  funnel — before trusting its numbers.
- **Single purpose (for the submission form):** to help the user understand
  a page's tracking and technology — auditing the browser pixels, tags and
  tech stack on the page they are viewing, and reporting what is actually
  installed and whether it is working. Profiling and auditing are one
  purpose: one inspection of the current page, one report.

## Privacy declarations (to enter in the store's privacy form — they match the build exactly)

- **Does the extension collect user data?** No data is collected or
  transmitted. Audits run locally in the user's browser. Two kinds of the
  user's own data are written down, both **only on the user's own machine
  and never transmitted**: (1) the funnel-walk recording, kept in the
  browser's **session storage** so the popup can show progress and build
  the final report — deleted when the walk is stopped or discarded, and
  the browser clears session storage when it closes; (2) the user's saved
  audit history, client reports, re-check reminders, white-label branding
  and theme choice, kept in the browser's **local storage** so the user
  can diff audits over time and export their own reports — the user can
  delete them at any time, and history can be exported/imported as a file
  by the user alone. The extension has no server and no analytics.
- **Data sold to third parties:** No — nothing leaves the machine.
- **Data transferred to third parties:** No.
- **Data used for purposes unrelated to the item's core functionality:** No.
- **Data used to determine creditworthiness or for lending:** No.
- **Privacy policy URL:** to be hosted on the studio site before submission
  (a one-page statement of the lines above). *Owner/studio step at
  submission time — flagged here so it is not forgotten.*

## Permission justifications (the store asks for each one)

| Permission | Justification |
|---|---|
| `activeTab` | Grants temporary access to the one tab the user is viewing, only after the user opens the popup and clicks "Audit this page". No standing access to any site. |
| `scripting` | Two user-triggered uses: (1) inject the read-only detector into the active tab for a single-page audit; (2) during a funnel walk, register that same detector as a content script for the ONE domain the user typed, and unregister it when the walk stops. Nothing is modified on any page. |
| `storage` | Two local-only uses. `chrome.storage.session`: the funnel-walk state and per-page audit summaries while a walk is recording (so the popup can show progress and build the coverage-matrix report), the live-watch event stream, and the consent-test baseline — cleared when the walk stops or the browser closes. `chrome.storage.local`: the user's own saved audit history, client-report payloads, re-check reminders, white-label branding and theme choice — stored only on the user's device so they can diff audits and export their own reports. No sync, nothing transmitted, ever. |
| `sidePanel` | The full workspace lives in the side panel at the user's request: it opens only when the user clicks "Open side panel" in the popup, the toolbar action, or the right-click "Audit this page" entry. It runs the same user-triggered audit as the popup and shows the tech-stack profile, quality sections, live events and history. It reads no page the user has not asked to audit. |
| `contextMenus` | Adds a single right-click entry, "Audit this page", which opens the side-panel workspace for the page the user right-clicked. No other menu items, no background reading of pages. |
| Host access — `optional_host_permissions` (http/https) | No host permission is held by default. When the user starts a funnel walk, the extension requests access to **only the domain they typed** (plus its www/apex twin) via `chrome.permissions.request`, registers the audit scripts for that domain alone, and **removes the permission when the walk stops or is discarded**. |

No `host_permissions` are requested in the manifest. No `webRequest`. The
background service worker only wires the side panel and the context-menu
entry — it holds no state and makes no network calls. The extension has no
remote code — every line ships inside the package.

## Screenshot plan (7 shots, 1280×800, taken from the owner's Chrome after loading unpacked)

1. **The full result** — `test/fixture.html` audited: "7 of 7 channels found",
   all seven rows with IDs, events and signal chips visible. (Fake IDs,
   stated in the caption: "Test page with sample IDs".)
2. **The duplicate warning** — same fixture, scrolled to the Meta row showing
   the amber "installed twice" warning.
3. **Beacon-only detection** — `test/fixture-network.html` audited: pixels
   found from the resource log alone with only the `network` chip lit, the
   "Also found on this page" groups, and the unidentified-scripts section.
4. **The honest middle** — `test/fixture-ga4-gtm.html` audited: "1 of 7
   channels found", the Not found group, and the GTM infrastructure row.
5. **The funnel walk recording** — popup mid-walk on the studio site:
   "Recording on syncopsstudio.web.app — 3 pages captured" with the page
   list.
6. **The coverage matrix** — the finished walk report on a real store
   funnel: platforms × events grid with ✓ and — cells and the legend.
7. **The copied report** — the popup beside a text editor showing the pasted
   plain-text walk report, matrix table and honesty line visible.

Plus the store icon (128 px, already in `icons/icon128.png`) and, if wanted,
a 440×280 small promo tile from the same pulse mark — can be generated from
`icons/generate-icons.mjs` stock when submitting.

## The publishing step (owner-hand, not done here)

1. Register a Chrome Web Store developer account on the owner's Google
   account: **$5 one-time registration fee** (Google's charge, paid by the
   owner on Google's page — never through chat).
2. Zip the extension folder (manifest.json at the zip root, alongside
   popup.html / popup.css / popup.js / panel.html / panel.css / panel.js /
   report.html / report.css / report.js / background.js / signatures.js /
   quality.js / stack-data.js / stack-matcher.js / matrix.js / detector.js /
   walk-bridge.js / watcher.js / watch-bridge.js / icons/).
3. Create the listing with the texts above, upload the 7 screenshots, fill
   the privacy form with the declarations above, and submit for review.
   Expect Google to scrutinise the optional host permissions and the
   `scripting` registration — the justification table above is written for
   exactly those questions; the design (no standing host access, per-domain
   runtime grants, removal on stop) is the answer.
4. Review typically takes a few days.

**Status: listing pack ready for v3; developer registration and submission
are the owner's steps, deliberately not started.**
