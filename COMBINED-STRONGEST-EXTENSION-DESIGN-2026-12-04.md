# The Strongest Extension — Combined Profiler + Pixel Auditor Design

Owner commission, 4 Dec 2026: combine Wappalyzer's technology profiling
with Pixel Auditor's deep tracking audit into one strongest extension.
Design grounded in deep web research (41 KB report, 7 questions, sourced)
plus our shipped v2.0.0 architecture. Research folder:
`~/workspace/research_notes/combined-profiler-auditor-architecture-20261204-1445/`

## The answer in one line

**Yes, it can be combined — as one signal-collection layer feeding two
engines.** The profiler and the auditor read the same page evidence; the
auditor is simply the profiler's marketing tags taken to full depth
(IDs, events, duplicates, funnel matrix). One extension, one click, two
answers: *what this site is built with* + *whether its money-tracking works*.

## What the research settled

1. **How Wappalyzer works:** regex fingerprints over collected signals —
   JS globals, script URLs, DOM selectors, meta tags, cookies, headers,
   CSS, URL patterns — with per-pattern `\;confidence:N` (detections need
   combined confidence ≥ 100) and `\;version:\1` capture groups for version
   extraction, plus `implies / requires / excludes` relations between
   technologies. Commercial dataset: 8,236 techs / 106 categories.
   Open fork (enthec/webappanalyzer): 7,647 techs, community-maintained.
2. **The licensing wall (the one real blocker):** Wappalyzer went
   closed/commercial in Aug 2023 (SaaS $250/mo+). The open datasets are
   **GPL-3.0** — a *closed* commercial extension cannot safely vendor them.
   One source claims the fork's data is CC BY-SA 4.0 instead; sources
   conflict, so the LICENSE file itself must be read before any use.
   Clean paths: (a) open the extension under GPL, (b) author original
   fingerprints, (c) buy Wappalyzer's commercial data licence.
3. **MV3 rules:** bundling a multi-MB fingerprint database is allowed;
   updates via store releases are the only zero-risk route. Remotely
   fetched regex data sits on a policy grey line (an interpreter running
   fetched patterns) — and our zero-network law forbids it anyway.
   **Bundle only, version-stamped in the UI.**
4. **Performance is engineering, not luck:** no published extension
   benchmarks exist (a prototype benchmark is a required first build step).
   The proven pattern: per-signal inverted indexes (script patterns tested
   only against the page's actual script URLs, cookie patterns only
   against present cookie names), literal-substring pre-filters before any
   regex runs, `requires`-gating to prune long tails, pre-compiled regexes
   cached in the side panel (never re-parsed in the popup or per tab),
   per-tab result cache, expensive tiers (full DOM/HTML scans) only as
   fallback.
5. **Permissions ladder (the privacy design):**
   - **Tier 0 (install):** `activeTab + scripting + storage` — JS globals,
     DOM/meta, script + resource URLs, non-HttpOnly cookie names. This
     already covers the *entire* current auditor and most profiler signals.
     No host permissions, no install warning.
   - **Tier 1 (optional opt-in):** `cookies` + per-site host — HttpOnly
     cookie fingerprints.
   - **Tier 2 (optional opt-in):** `webRequest` + host — response-header
     fingerprints (Server, X-Powered-By, CDN). Most review-sensitive;
     feature-gated, never install-time. (declarativeNetRequest canNOT
     read headers at all — never request it for profiling.)
   - Store truth: reading page content forces "Website content" + "Web
     history" privacy declarations even with zero transmission. Zero
     network buys the strongest answers and fastest review — not an
     exemption. Our privacy policy page updates accordingly at submission.
6. **What can never be combined in:** lead lists, reverse lookup ("sites
   using X"), company enrichment, history timelines, change alerts on
   sites you don't visit — all need crawling + a backend + collection.
   Architecturally impossible under our law; promising them would be
   deceptive-functionality risk at store review. We beat the incumbents
   where a local tool *can* win: per-page depth, free local CSV/JSON
   export (they paywall it), funnel matrix, zero-data privacy.

## The combined product — "SyncOps Auditor" v3 shape

### One collection, two engines
```
Click → collect ONE signal bundle from the page:
  globals present · script URLs · resource-log URLs · DOM/meta snapshot
  · cookie names · (Tier 1/2, if opted in: all cookies / headers)
        ├─► Profiler engine  → tech stack by category, with confidence
        │                      + the evidence that proved each one
        └─► Auditor engine   → the existing 33-tag depth: IDs, events,
                               duplicates, warnings (unchanged)
Walk mode → same bundle per page → matrix (unchanged) + per-page tech
```

### Profiler scope — our categories first, not their 7,647
Author **original fingerprints** (clean-room, from public docs and
observed signals) in the Wappalyzer *schema* (same fields, same
confidence semantics — the shape is a standard, the data is ours):
- **Round 1 (~350–500 techs):** what a store owner's world is made of —
  ecommerce platforms & builders (Shopify, WooCommerce, Magento, Wix,
  Squarespace, BigCommerce…), CMS (WordPress + top themes/plugins à la
  WhatRuns' differentiator), payment (Stripe, PayPal, bKash/Nagad where
  detectable, Klarna…), shipping/fulfilment widgets, chat & support,
  reviews/loyalty apps, popups/forms, consent, CRM/marketing (our 33
  live here too, as the deep end of this family), frameworks/libraries
  with real client footprints (React, Vue, jQuery, Tailwind…), CDN/hosting
  signals available at Tier 0.
- Growth per release, driven by the unidentified-scripts list our auditor
  already produces — our own field data says what to fingerprint next.

### UI
- **Side panel** replaces the popup as the main surface (matrices and
  category lists outgrow a popup; Meta's own tool moved to a side panel).
  Popup stays as the quick-launch.
- Results in two stacked answers: **Tracking health** (today's view) and
  **Site stack** (categories, confidence-backed, evidence line under each
  detection — "proved by: script s.pinimg.com/ct + global pintrk").
- Light/dark toggle (borrowed from Wappalyzer), dataset version stamp
  ("Stack signatures: 512 · build 2026-12"), CSV + JSON export beside Copy
  report, "changed since your last visit" from local history only.
- Blind spots labelled in-product, as always: server-side invisible,
  absence ≠ not installed, versions are best-effort leads.

### What stays untouched
The auditor's laws: zero network (test-enforced), honesty block, Deep
Test door, per-domain walk permissions with teardown, no fake scores
(confidence is *evidence strength*, shown as the signals that fired —
never a health grade).

## Build order (each step verified before the next)

1. **Benchmark prototype** — index + matcher over a ~500-tech sample
   dataset on 20 real pages; measure ms/page and panel latency. Kill or
   redesign here if the numbers are bad — before any product code.
2. **Dataset round 1** — author ~350–500 original fingerprints + schema
   validator + matcher unit tests (checks grow from 128).
3. **Profiler engine + side panel** on the existing collection layer;
   auditor flows regression-checked at 128/128 throughout.
4. **Exports, themes, local history/diff.**
5. **Tier 1/2 opt-ins** (cookies, headers) — only if round 1 leaves real
   gaps only those tiers can close; each is its own store-review story.
6. Ships as the next major version on the same rails already built:
   GitHub Release → console version publish → store update.

## The one owner decision

Dataset path: **(A) ⭐ author our own fingerprints** — full ownership,
zero licence risk, grows with our own field data; slower to breadth.
(B) GPL-open the whole extension and vendor the 7,647-tech fork — instant
breadth, but the extension (incl. today's auditor code) becomes GPL
copyleft forever. (C) Buy Wappalyzer commercial data — $250/mo-class
spend against the $0 law; not recommended.
