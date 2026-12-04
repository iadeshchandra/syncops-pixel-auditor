# SyncOps Pixel Auditor — Chrome Web Store listing pack (v3.1.1, submission-ready)

Prepared for the owner's store submission. **Not submitted.** Publishing needs
the owner's $5 one-time Chrome Web Store developer registration on his own
Google account — that step is his, and nothing in this pack has been uploaded
anywhere.

This pack replaces the v3 pack in full. It was rewritten against the internal
audit (`AUDIT-V3.1-2026-12-04.md`) and the best-in-sector plan
(`BEST-IN-SECTOR-PLAN-2026-12-04.md`, P0 items 4–10): single-purpose framing
throughout, an anti-keyword-spam pass (no bare lists of platforms or
technologies anywhere — see the verification note at the end), Limited
Use-correct privacy wording ("reads locally, transmits nothing" — never
"handles no data"), and the final asset checklist.

**Sync note:** at submission, the manifest `description` field must be set to
the Summary below (the v3.1.0 manifest still carries the older v2 text; the
swap is part of the v3.1.1 code pack).

---

## 1. Title (dashboard "Title" field — 69 of 75 characters)

> **Pixel Checker & Tag Auditor — SyncOps Pixel Auditor: Events & Consent**

Keyword-first: it leads with the phrases users type ("pixel checker", "tag
auditor"), carries the product name, and ends with the two checks that
separate this tool from a presence-only helper. No platform brand names in
the title — no implied endorsement, no keyword stuffing.

## 2. Summary (dashboard "Summary" field — 131 of 132 characters)

> One click shows which tracking tags a page really runs and whether their events and consent are right — read locally, nothing sent.

One natural sentence. It is also the text the manifest description must
carry (see the sync note above).

## 3. Detailed description (dashboard "Description" field)

> See what is really tracking your page — and whether it works.
>
> SyncOps Pixel Auditor does one job: it helps you understand a page's
> tracking and the technology behind it. Open any page, click Audit, and it
> inspects that page in your own browser — which marketing and analytics
> tags are installed, whether they are actually running, and whether the
> events and consent signals they produce are correct.
>
> WHAT THE AUDIT SHOWS
>
> The tags that are actually there. The auditor recognises the widely used
> advertising, analytics, consent and chat tools — including the major ad
> platforms, such as Meta, Google, TikTok and Pinterest — and reports the
> exact tag and container IDs it finds. Detection combines three signals:
> the globals a library sets, the scripts it loads, and the requests
> visible in the page's own resource log. Every result names the signals
> that proved it.
>
> Whether they are running. A tag whose script sits on the page but which
> never fired — stopped by an ad blocker, held back by consent, or failed
> to load — is reported as "present but not running" and is never counted
> as found. A silent tag manager container is flagged the same way.
>
> Duplicates. The same tag installed twice, or several different tags on
> one channel, are flagged — a common cause of double-counted conversions.
>
> The events observed. Standard funnel events — a product view, an add to
> cart, a purchase and the steps between — are shown only when they
> genuinely fired on the page. Scripts the auditor does not recognise are
> listed by hostname as unidentified; it lists them and never guesses what
> they are.
>
> BEYOND "IS IT THERE" — IS IT WORKING?
>
> Purchase and checkout payloads are checked for the fields revenue
> depends on: items, value, currency and transaction ID.
>
> Consent Mode v2 signals are decoded into plain granted/denied states,
> and a guided reject-all test shows what kept firing after a visitor
> rejected cookies.
>
> A health score grades the page's tracking against a rubric that is
> published in full inside the extension — every deduction is listed,
> never a mystery number. Plain-language explainers and step-by-step fixes
> accompany the findings.
>
> A live watcher streams events while you use the page, catching
> add-to-cart and coupon moments that a page-load snapshot cannot see.
>
> If an event parameter looks like personal data — an email address, for
> example — the finding names the field only. Values are never shown.
>
> THE FUNNEL WALK
>
> Type a domain, grant permission for that domain only, and walk the
> journey the way a buyer would: home, product, cart, checkout. Each page
> is audited as it loads, and the final coverage view shows which
> platforms saw each step and which missed it. The walk also checks that
> the same tag IDs appear on every page — a different ID at checkout
> quietly splits a store's data, and the report flags it. Stopping the
> walk removes the recording scripts and the domain permission. Steps you
> did not visit are not audited, and the report says so.
>
> THE TECHNOLOGY BEHIND THE TAGS
>
> Alongside the results, the side panel profiles the technology the page
> is built with — the store platform, the consent tool, the tag manager
> and the other systems behind the tags — each with the evidence that
> proved it and a confidence score. Knowing which system owns a tag is
> part of understanding the tracking, so the profile is presented as
> context for the audit, inside the same report.
>
> PROOF YOU CAN KEEP
>
> Audits are saved in your browser, so you can re-audit after a fix and
> see a before/after diff of exactly what changed. Export to CSV or JSON,
> or open a client-ready report that carries your own name at the top —
> with a small "generated with SyncOps Pixel Auditor" credit in the
> footer — and save it as a PDF. Optional re-check reminders are checked
> when you open the extension: a reminder, never monitoring. Every found
> platform links to that platform's own official test tool.
>
> WHAT IT HONESTLY CANNOT SEE
>
> This is a browser-side audit. Server-side tracking — Conversions API and
> similar — happens away from the browser and cannot be verified from a
> page. The extension says so on its face, and its "what we can't see"
> view lists exactly which parts of a setup it could not check. If you
> want that half verified properly, SyncOps Studio offers a separate paid
> Deep Test service on its website. The extension is complete and fully
> functional without it. There are no referral codes and no affiliate
> links anywhere in this extension or in its reports.
>
> PRIVACY — READ LOCALLY, SENT NOWHERE
>
> The extension reads the page you ask it to audit, locally, in your
> browser, at the moment you click. It transmits nothing: there is no
> server, no analytics and no account. Audit results, saved history,
> reminders and settings are stored only in your browser's storage, on
> your device, until you delete them. When an audit is saved to history,
> event parameter values are stripped first — field names and shapes are
> kept, values are not stored. The live watcher and the funnel walk keep
> their working data in session storage, which the browser clears when it
> closes. You can verify all of this yourself: the package ships with no
> network code, its tag and technology definitions are data files inside
> the package (updated only through store releases), and the permission
> list below is complete.
>
> PERMISSIONS, IN PLAIN WORDS
>
> activeTab — temporary access to the one tab you are viewing, only after
> you open the extension and click Audit. No standing access to any site.
>
> scripting — runs the read-only inspection in that tab when you click.
> It changes nothing on the page.
>
> storage — keeps your audit history, reminders and settings in your
> browser, and holds walk and watch data in session storage until the
> browser closes.
>
> sidePanel — the workspace panel. It opens only when you ask it to; it
> never opens by itself.
>
> contextMenus — adds a single right-click entry, "Audit this page".
>
> Optional site access — the extension holds no standing access to any
> website. If you start a funnel walk, Chrome asks for access to the one
> domain you typed (plus its www/apex twin); that access is removed when
> the walk stops.
>
> FREE, FROM SYNCOPS STUDIO
>
> SyncOps Pixel Auditor is free: no account, and no feature locked behind
> a payment. It is built by SyncOps Studio, a tracking and analytics
> practice. If you choose to buy a service from the studio's website,
> SyncOps Studio — not Google — is the seller.
>
> Support and the full permission list: https://syncopsstudio.web.app

## 4. Category, language, audience (dashboard fields)

- **Category:** Developer Tools (fallback: Productivity)
- **Language:** English
- **Audience:** store owners, media buyers, and tracking/analytics
  implementers who need to know what is actually installed on a page — and
  across a whole funnel — before trusting its numbers.

## 5. Single-purpose statement (dashboard field — exact text, 891 of 1,000 characters)

> SyncOps Pixel Auditor has one purpose: to help the user understand the
> tracking on a page they are viewing — which marketing and analytics tags
> are installed, whether those tags are actually running, and whether the
> events and consent signals they produce are correct. Every feature serves
> that single audit: payload validation, consent decoding, blocked-tag
> detection, the cross-page funnel walk and ID-consistency check, local
> history with before/after diffs, and report export are steps and outputs
> of the same audit. The technology profile shown alongside the results is
> part of the same inspection: it identifies the systems that own and
> generate the tags found — for example the store platform or consent tool
> in use — so the user can understand where a tag comes from. The extension
> reads the current page locally in the user's browser, only when the user
> asks, and transmits nothing.

Framing rules that keep this true (from the best-in-sector plan, item 4):
profiling is always presented as context that identifies who owns the tags,
never as a standalone prospecting tool; no lead-generation, prospecting or
"discover companies using X" language may appear in the listing, the
product, or the studio pages that describe the extension.

## 6. Per-permission justifications (dashboard wording, feature-named)

| Permission | Justification (paste-ready) |
|---|---|
| `activeTab` | Grants temporary access to the one tab the user is viewing, only after the user opens the popup and clicks "Audit this page". No standing access to any site. |
| `scripting` | Two user-triggered uses: (1) inject the read-only detector into the active tab for a single-page audit; (2) during a funnel walk, register that same detector as a content script for the ONE domain the user typed, and unregister it when the walk stops. Nothing is modified on any page, and no remote code is ever fetched or run — every definition ships inside the package as data. |
| `storage` | Two local-only uses. `chrome.storage.session`: the funnel-walk state and per-page audit summaries while a walk is recording (so the popup can show progress and build the coverage report), the live-watch event stream (event names only), and the consent-test baseline — cleared when the walk stops or the browser closes. `chrome.storage.local`: the user's own saved audit history (with event parameter values stripped before storage), client-report payloads, re-check reminders, white-label branding and theme choice — stored only on the user's device so the user can diff audits over time and export their own reports. No sync, nothing transmitted, ever. |
| `sidePanel` | The full workspace lives in the side panel at the user's request: it opens only when the user clicks "Open side panel" in the popup or the right-click "Audit this page" entry. It never opens automatically and does not hijack navigation. It runs the same user-triggered audit as the popup and shows the technology profile, quality sections, live events and history. It reads no page the user has not asked to audit. |
| `contextMenus` | Adds a single right-click entry, "Audit this page", which opens the side-panel workspace for the page the user right-clicked. No other menu items, no background reading of pages. |
| Host access — `optional_host_permissions` (http/https) | No host permission is held by default. When the user starts a funnel walk, the extension requests access to **only the domain they typed** (plus its www/apex twin) via `chrome.permissions.request`, registers the audit scripts for that domain alone, and **removes the permission when the walk stops or is discarded**. The feature that requires it is named: the cross-page funnel walk and its ID-consistency check. |

No `host_permissions` are requested in the manifest. No `webRequest`, no
`tabs`, no `cookies`. The background service worker only wires the side
panel and the context-menu entry — it holds no state and makes no network
calls. The extension has no remote code — every line ships inside the
package, and the signature/fingerprint definitions are data only.

## 7. Privacy Practices declarations (dashboard "Privacy practices" tab)

**Privacy policy URL:** https://syncopsstudio.web.app/privacy/pixel-auditor
(the page must carry the v3.x text in `store/PRIVACY-POLICY-REQUIRED-TEXT.md`
before submission — see the submission checklist).

**Data types handled** (the extension reads these locally to run the audit;
under the User Data Policy, local-only handling is still handling, so they
are declared — none of it is transmitted off the device):

| Dashboard data type | Declared? | What it is here |
|---|---|---|
| Website content | **Yes** | The audited page's scripts, page globals and resource-log entries, read locally at the moment the user clicks Audit, to identify tags and events. |
| Web history | **Yes** | The URL of a page the user chooses to audit becomes part of that audit's result and, if the user saves it, of the locally stored history entry. No browsing history is browsed or recorded beyond pages the user explicitly audits or walks. |
| User activity | **Yes** | During a user-started live watch, the names of tracking events fired as the user interacts with the page (for example an add-to-cart event name) — names only, never values — held in session storage and cleared when the browser closes. |
| Personally identifiable information | No | The audit never asks for or reads identity data. If a page's own event parameters contain personal data, the finding reports the field name only; values are never shown, and are stripped before anything is saved to history. |
| Health / financial / authentication / personal communications / location / other | No | Not read, not handled. |

**The three data-use certifications (certify all three in the dashboard):**

1. ✅ I do not sell user data to third parties.
2. ✅ I do not use or transfer user data for purposes unrelated to my
   item's single purpose.
3. ✅ I do not use or transfer user data to determine creditworthiness or
   for lending purposes.

**Transfer statement (for the form's free-text fields):** user data is not
transferred to any third party — it is not transferred anywhere. Everything
the extension reads is processed in the user's browser; saved items remain
in the browser's local storage until the user deletes them.

**Limited Use website statement:** the verbatim statement required on the
developer's website is in `store/PRIVACY-POLICY-REQUIRED-TEXT.md` §3
(hosting is a site step, via the SyncOps chat).

## 8. Asset checklist (final — all captures pending the owner's Chrome sitting)

Store icon 128 px: ✅ already in the package (`icons/icon128.png`).

| # | Asset | Spec | Shot content | Capture notes | Status |
|---|---|---|---|---|---|
| S1 | Screenshot 1 | 1280×800 | **Audit results with the blocked state** — a results view showing found tags with IDs and signals, plus one tag marked "present but not running". This is the hero shot: the core action and its result. | Use the test fixture pages (sample IDs) or the studio site; annotate with a short caption bar naming what each marked element is. No real client store, no real customer data. | ⏳ pending owner capture |
| S2 | Screenshot 2 | 1280×800 | **Payload validator** — a purchase/checkout payload check with the fields (items, value, currency, transaction ID) shown passing or failing. | Fixture purchase page preferred so every field is visible at once; annotate the failing field if one is shown. | ⏳ pending owner capture |
| S3 | Screenshot 3 | 1280×800 | **Consent decode** — Consent Mode states decoded to granted/denied, or the reject-all test result showing what kept firing. | Capture after a reject-all run on a fixture or the studio site; annotate the denied-but-fired row — it is the shot reviewers and users remember. | ⏳ pending owner capture |
| S4 | Screenshot 4 | 1280×800 | **Profiler in the side panel** — the workspace panel open beside a page, technology profile with evidence and confidence next to the audit summary. | Shows the one-job framing visually: profile as context inside the audit workspace, never as a standalone prospecting screen. | ⏳ pending owner capture |
| S5 | Screenshot 5 | 1280×800 | **White-label client report** — the printable report with a sample business name in the header and the small generated-with footer credit visible. | Use a sample name (e.g. "Sample Store"), never a real client's; this shot sells the proof workflow to freelancers and agencies. | ⏳ pending owner capture |
| T1 | Small promo tile | 440×280 | The pulse mark + product name on the brand ground. | Build from `icons/` stock at submission; listings without the tile are shown after those with it — treat as required, not optional. | ⏳ pending creation |
| M1 | Marquee promo tile | 1400×560 | Wide brand banner: mark, name, one-line promise ("See what is really tracking your page — and whether it works."). | Same stock as T1; the only large-format discovery surface. | ⏳ pending creation |
| V1 | Demo video (optional) | YouTube | A short walkthrough: audit a page, see a blocked tag, decode consent, export the report. | Optional but recommended; upload unlisted/public on the studio channel and paste the URL into the dashboard. No real client data on screen. | ⏳ pending owner capture |

Screenshot rules for the sitting: exactly 1280×800, taken from the owner's
Chrome with the submitted build loaded; annotations are short caption bars,
not marketing slides; sample/fixture data wherever a real store's IDs would
otherwise show.

## 9. Review engine (post-launch discipline — read before submitting)

- **Recent reviews are the ranking signal now.** The Featured badge is
  being retired (Aug 2026 changes); recent-review velocity carries the
  quality signal. The engine is service, not tricks: answer every review,
  fix what is true, thank what is kind.
- **48-hour reply discipline:** every store review gets a reply within 48
  hours, in the studio's voice — plain, specific, no defensiveness.
- **Never gated, never incentivized.** No "rate us to unlock", no rewards,
  no review prompts shown only to happy users — all of that is review
  manipulation under the Program Policies and can end the listing.
- **⚠️ Product dependency (v3.2, does NOT exist yet — do not claim it):** a
  tasteful "rate us" link shown after a successful report export is a
  planned v3.2 product change. It is not in v3.1.x, it must not be
  mentioned in the listing until it ships, and when it ships it must be a
  plain link offered to every user equally — never a gate on the export
  itself.

## 10. The publishing step (owner-hand, not done here)

1. Register a Chrome Web Store developer account on the owner's Google
   account: **$5 one-time registration fee** (Google's charge, paid by the
   owner on Google's page — never through chat).
2. Zip the extension folder (manifest.json at the zip root, alongside all
   shipped files and `icons/`).
3. Work through `store/SUBMISSION-CHECKLIST.md` in order — it lists every
   dashboard field, asset and declaration with its status.
4. Expect Google to scrutinise the optional host permissions and the
   `scripting` registration — the justification table in §6 is written for
   exactly those questions; the design (no standing host access, per-domain
   runtime grants, removal on stop) is the answer.
5. Review typically takes a few days.

**Status: listing pack rewritten and ready for v3.1.1; developer
registration and submission are the owner's steps, deliberately not
started.**

---

## Verification note (anti-spam pass, counted 4 Dec 2026)

Title + summary + detailed description were counted as one text:

- **No bare lists.** The previous pack's bulleted catalogue of all 33 tag
  names in six families is deleted. Platforms are named once, inside one
  natural sentence ("…such as Meta, Google, TikTok and Pinterest").
- **Platform/brand keyword counts:** Meta 1 · TikTok 1 · Pinterest 1 ·
  Google 2 (one is "not Google — is the seller") · Snapchat 0 · Reddit 0 ·
  Shopify 0 · Wappalyzer 0. All far under the "unnatural repetition more
  than 5 times" line in the Program Policies.
- The remaining repeated words are the product's own subject in natural
  prose — "pixel" 5 (including the product name itself), "consent" 7,
  "tag" 9, "audit" 11 across a ~1,100-word description. That is the topic
  being described, not stuffing: no keyword-stuffed phrases, no comma lists
  of search terms, no claims of rank or endorsement.
- **No lead-generation language** anywhere in the listing: no
  "prospecting", "find companies", "leads", or similar. The technology
  profile is framed only as context for the audit (§3, §5).
- **Funnel hygiene:** the Deep Test is described as a separate paid service
  sold by SyncOps Studio on its own website; the extension is stated to be
  complete without it; the pack states in the description itself that no
  referral codes or affiliate links exist in the extension or its reports.
