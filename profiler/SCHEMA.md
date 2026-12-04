# SyncOps Stack Profiler — Fingerprint Schema

For dataset authors. The profiler dataset (`stack-data.js`, an array of
fingerprints) is **authored by SyncOps, clean-room, from public
documentation and observed page behaviour** — never copied from
Wappalyzer, webappanalyzer, or any other dataset (those are GPL /
commercial; see `../COMBINED-STRONGEST-EXTENSION-DESIGN-2026-12-04.md`).
The *shape* follows the industry-standard fingerprint form so the data
stays portable; every pattern in it is ours.

Matcher: `stack-matcher.js` (`SyncOpsStack`). Benchmark + correctness:
`bench.mjs`.

---

## The fingerprint

```js
{
  id: 'wordpress',                 // required. Stable, lowercase, unique.
                                   // Never rename a shipped id — implies /
                                   // excludes and saved results refer to it.
  name: 'WordPress',               // required. Display name.
  category: 'CMS',                 // required. One of the house categories
                                   // (below).
  website: 'https://wordpress.org',// optional. The technology's home page.

  signals: {                       // at least ONE signal is required —
                                   // see the admission rule below.
    globals: ['wp'],                       // window globals the library sets
    scriptPatterns: ['wp-content'],        // literal substrings of <script src> URLs
    resourceHosts: ['s.w.org'],            // endpoints, rules below
    meta: { generator: 'WordPress' },      // meta name -> regex source
    cookies: ['wordpress_logged_in'],      // substrings of cookie NAMES
    dom: ['.wp-block']                     // CSS selectors that must exist
  },

  confidence: {                    // per-signal-TYPE weight, 0–100.
    global: 100, script: 80,       // A type fires at most once per tech,
    resource: 60, meta: 90,        // however many of its patterns match.
    cookie: 70, dom: 50            // Combined >= 100 reports the tech.
  },                               // (Reported value is capped at 100.)

  version: {                       // optional. Capture a version string.
    from: 'script',                // 'script' (search script URLs) or
                                   // 'global' (search collected global VALUES —
                                   // only works when the collector supplies
                                   // ctx.globalValues; prefer 'script').
    pattern: 'ver=([0-9.]+)',      // regex source
    group: 1                       // capture group holding the version
  },

  implies: ['php'],                // optional. If this tech is reported,
                                   // these are reported too (confidence 100,
                                   // evidence "implied by <id>").
  excludes: ['ghost-cms']          // optional. If this tech is reported,
                                   // these are dropped even if they fired.
}
```

## Signal rules

- **globals** — exact names, tested as a presence set (no regex). Use the
  global the library *itself* sets, not one a theme might set.
- **scriptPatterns** — **literal substrings, not regexes.** They are
  matched case-sensitively against script URLs, after a literal-token
  pre-filter (the pattern's longest alphanumeric run must occur in the
  page's URL text). Write the most specific substring you can:
  `cdn.shopify.com/shopifycloud` beats `shopify`.
- **resourceHosts** — same rules as the auditor's `signatures.js`:
  `'host'` matches the host or any subdomain; `'host/path'` additionally
  requires the path to equal or continue below the entry's path;
  `'file.php'` matches the URL path's basename (self-hosted endpoints).
- **meta** — map of meta `name` → **regex source** (case-insensitive).
  The workhorse is `generator`; values are page-controlled, so a meta
  signal alone should rarely reach 100 (see confidence guidance).
- **cookies** — substrings of cookie **names only** (never values — the
  Tier-0 collector cannot and must not read values beyond names visible
  to the page). HttpOnly cookies are invisible at Tier 0; a cookie
  fingerprint that only exists as HttpOnly belongs to the Tier-1 design,
  not this dataset.
- **dom** — CSS selectors that must exist in the page. Selectors are
  matched as exact strings against the collector's snapshot list, so use
  selectors a collector can cheaply enumerate (classes/ids/data-attributes
  of signature elements), not deep combinator chains.

## Confidence guidance

Combined confidence is **evidence strength**, shown to the user as the
signals that fired — never a health score. Set weights by how *specific*
the signal is, not how common the tech is:

| Weight | Meaning | Examples |
|---|---|---|
| 100 | This signal alone is proof | A uniquely-named global (`Shopify`), a vendor-only loader host |
| 80–90 | Near-proof; one corroboration is still welcome | A specific script path, a `generator` meta naming the tech |
| 50–70 | Strong hint, must combine | A resource endpoint shared by a product family, a distinctive cookie name |
| 30–50 | Weak hint, never sufficient in pairs of its own kind alone | A generic DOM class, a short script substring |

Rules of thumb:
- A tech must be reachable to 100 by its *realistic* signal combination
  on a typical site. If the only path to 100 requires signals that rarely
  co-occur, the fingerprint is decorative — fix the weights or drop it.
- Generic globals need corroboration: if a global name could plausibly
  be set by unrelated code (the auditor's Segment lesson), keep its
  weight below 100 and let script/resource signals carry it over.
- Two weak signals from the *same* underlying cause are not independent
  evidence. Don't double-count one loader as both a script and a
  resource hit at full weight — that is what the defaults already
  temper (script 80 + resource 60 only just clears the bar together).

Defaults when a `confidence` key is absent but the fingerprint uses that
signal type: `global 100 · script 80 · resource 60 · meta 90 · cookie 70
· dom 50`. Prefer writing the full object — explicit weights are reviewable.

## Evidence rules

Every detection carries the evidence that proved it, and the UI prints
it verbatim ("proved by: …"). Therefore:

- Evidence is generated by the matcher from the actual matched pattern
  and the actual page value (`script: wp-content in https://…`,
  `meta generator ~ /WordPress/`, `implied by woocommerce`). Authors
  don't write evidence strings — but a pattern that would read badly or
  misleadingly as evidence is a bad pattern.
- A detection whose evidence you would not defend to the site's owner
  does not ship. If you can't say *why* the matcher fired, the
  fingerprint is too loose.
- Versions are best-effort leads, labelled as such in the UI. A version
  regex must be anchored to this tech's own URLs/globals — a stray
  `ver=` anywhere on the page must never become this tech's version.

## The admission rule (same law as signatures.js)

**A fingerprint is only admitted if it is detectable by at least one
REAL signal** — a global the library sets, a script it loads, an
endpoint it fires to, a meta it emits, a cookie name it writes, or a
DOM marker it renders. No decorative entries, no entries whose only
signal is "sites like this usually run X", and no server-side-only
technologies (databases, silent backends) — they have no page footprint
and claiming them would be fabrication. Absence of a detection means
"not seen on this page", never "not installed" — the product says so
on its face, and the dataset must never be written as if it could
prove a negative.

## Categories (house list, round 1)

`CMS` · `Ecommerce` · `Site builders` · `JavaScript libraries` ·
`Frameworks` · `Analytics` · `Ad platforms` · `Tag managers` ·
`Payments` · `CRM & marketing` · `Experience & CRM` · `Consent` ·
`Chat & support` · `Reviews & loyalty` · `Forms & popups` ·
`CDN & hosting` · `Other`

(The auditor's 33 tags live in `Analytics` / `Ad platforms` /
`Tag managers` / `Experience & CRM` / `Consent` / `Chat & support` —
in the combined product they are this dataset's deep end, with their
own extractors in `detector.js`.)

## Authoring checklist

1. Signals verified against the vendor's real loader/docs — from
   observation or documentation, never from another dataset.
2. At least one signal; a realistic path to confidence 100.
3. Weights follow the guidance table; generic globals corroborated.
4. Version regex (if any) anchored to this tech's own signals.
5. `implies` only for true subset relations (WooCommerce → WordPress),
   `excludes` only for genuinely mutually-exclusive detections.
6. Add a fixture expectation to the matcher tests when the tech is
   load-bearing (top-100 by expected prevalence).
