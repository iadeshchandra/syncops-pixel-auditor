# Competitor note — Wappalyzer (owner-shared link, 4 Dec 2026)

Chrome Web Store: Wappalyzer — Technology profiler
(id `gppongmhjkpfnbhagpmjfkannfbllamg`), by Wappalyzer Pty Ltd (Australia).

## What it is
A **technology profiler**: click it on any site and it names what the site
is built with — CMS, frameworks, ecommerce platform, JS libraries,
programming languages, analytics, marketing tools, payment processors,
CRM, CDN and more. **1,000+ technologies in dozens of categories.**
Business model behind it: technographic lead data (the extension is the
free top of a data business).

## Store facts (read from the live listing, 4 Dec 2026)
- Version 6.12.9, updated 26 Nov 2026 — a mature, actively maintained product
- Size **33.06 MiB** (our extension: ~90 KB of code — roughly 350× smaller)
- **32 languages** (ours: English only)
- Features named on the listing: **CSV export**, **light/dark mode toggle**
- Privacy disclosure: it handles **Website content** (declared: not sold,
  not used for unrelated purposes, not for creditworthiness). Our auditor
  handles *nothing* — no data category at all, no network calls.

## Wappalyzer vs Pixel Auditor — breadth vs depth
| | Wappalyzer | Pixel Auditor |
|---|---|---|
| Question answered | "What is this site built with?" | "Is this store's money-tracking actually working?" |
| Breadth | 1,000+ technologies, whole tech stack | 33 signatures, marketing/analytics stack only |
| Depth per tag | Presence (+ version sometimes) | Exact IDs, observed events, duplicate warnings, signal proof |
| Funnel view | None | Platforms × 9-events walk matrix |
| Honesty layer | None (no CAPI concept) | Limits printed on its face; Deep Test door |
| Export | CSV | Copy-text report (JSON export already in our v2.1 plan) |
| Data | Handles website content | Collects/transmits nothing, ever |
| Audience | Developers, sales/lead-gen | Store owners, media buyers, tracking specialists |

They are adjacent, not head-on: Wappalyzer would list "Meta Pixel: yes"
and stop. We start where it stops — which ID, which events, installed
twice?, did it see the Purchase?

## Worth borrowing (fits our laws)
1. **CSV export** — add beside JSON in v2.1's export step; store owners'
   developers live in spreadsheets. Still local-only, user-clicked.
2. **Light/dark toggle** — our popup is navy-only; a light theme is a small
   CSS-variables job. (Brand canon stays navy-first.)
3. **Languages** — already a v3 candidate; Wappalyzer's 32 shows the bar
   for a global store listing. BN/HI first for our audience.
4. **Category browsing shape** — their category list is a good model for
   how our hub page could one day group many extensions/tools.

## NOT worth copying
- **Breadth race (1,000+ tech signatures):** detecting WordPress/jQuery
  dilutes our wedge. Our unidentified-scripts list already gives the
  honest version of breadth for the tracking stack.
- **The data business:** any model that needs website-content collection
  breaks our zero-data law, which is a selling point, not a limitation.
- **33 MB weight:** our ~90 KB, no-dependency build is a floor-proof
  feature (weak machines, instant load). Keep it.
