# SyncOps Pixel Auditor — Page Content Pack v2

**Handoff package for:** SyncOps Studio chat (site owner / integrator)
**Design authority:** HQ's approved distribution design, main chat, 4 Dec 2026, 18:22 —
“one page, two install channels, one switch”.
**Supersedes:** `EXTENSIONS-HUB-AND-PIXEL-AUDITOR-PAGE-SPEC.md` (v1 spec) **§1 route decision
and §7 store-slot spec only.** Everything else in v1 that does not conflict with this pack
(coverage facts, permission wording, honesty law, feed discipline) still stands and is
restated here where the page needs it, so this pack can be integrated on its own.
**Prepared from:** `~/workspace/syncops-pixel-auditor/` — `README.md`,
`store/STORE-LISTING.md`, `manifest.json` (v2.0.0, Manifest V3), `popup.html` / `popup.js`,
`test/OWNER-TEST.md`, and the v1 spec.
**Status of this package:** Content + spec only. **Do NOT treat this file as a site push.**
The SyncOps Studio chat integrates it into the site repo, builds, verifies, and pushes
under the standing announce–wait–fire approval protocol.
**Do not push to the SyncOps site repo from the Pixel Auditor chat.**

---

## 0. What changed from the v1 spec — and what should happen to `/tools/pixel-auditor`

### 0.1 The changes, in one list

| # | v1 spec said | v2 (HQ design, 4 Dec 18:22) says |
|---|---|---|
| 1 | Canonical product page = `/tools/pixel-auditor`, upgraded in place; `/extensions/pixel-auditor` = 301 redirect to it | **Canonical page = the single extension page at `/extensions/pixel-auditor`.** There is one extension page, and it lives under `/extensions/` |
| 2 | Store button slot renders *nothing* while pre-store; no visible store placeholder | The page carries **both install routes permanently**. Pre-store, the store route shows an honest, non-clickable state chip — **“Store listing in preparation”** — never a dead link, never a fake button. The ZIP route is the live one |
| 3 | Store flip = `status` + `storeUrl` in a data file | Store flip = **one console-managed switch**, and it is **data, not code**: per-extension console fields `store_status` (`pre-store` / `in-review` / `live`), `store_url`, `current_version`, `zip_url` (§2) |
| 4 | Download area + launch-list capture, launch promise to be decided | **The download is never gated behind an email.** An optional “email me install help + update alerts” capture sits *beside* the download; the launch list evolves into the updates list (§3.4) |
| 5 | Page order: hero → banner → what it does → coverage → … → install near the end | Page order is now fixed by HQ (§4): Hero → **Install (the heart, second)** → Use it → Update → Remove → Troubleshooting → Honest limits + privacy → Order door |
| 6 | Popup had no version/update link | The popup now carries a small version line — **“v2.0.0 — check for updates”** — linking back to `/extensions/pixel-auditor`. Already in the extension build (§8, integrator note); the page is its target, so the page must show the current version (§8, Update) |

The v1 hub at `/extensions` is **unchanged** by this pack: the hub stays, and its Pixel
Auditor card now points its Details link at the card record's detail URL, which becomes
`/extensions/pixel-auditor` (update the v1 §2.3 record's `detailUrl` accordingly).

### 0.2 Recommendation ⭐ — what happens to the already-live `/tools/pixel-auditor`

> **This is the integrator's / SyncOps Studio chat's call, flagged here for an explicit
> decision — it is not decided by this pack.** The recommendation below is the Pixel
> Auditor chat's best advice; if HQ or the owner amends it in main chat, the amended line wins.

**Recommended: Option A — move, 301, and carry the source scan across.**

1. Build the new page at `/extensions/pixel-auditor` to this pack.
2. In the **same push**, 301 `/tools/pixel-auditor` → `/extensions/pixel-auditor`.
3. **Preserve the quick source scan** from the old page as a labelled sub-block *inside*
   Section 3 (Use it) of the new page — copy in §6.3 — keeping its **verbatim source-only
   label**, its “Found / Not found in the source” finding labels, and its **never-scored**
   rule. It fits inside Section 3 without breaking HQ's section order: the scan is a way
   *in* (check a site before installing anything), the extension audit is the real use.
4. **Preserve the lead capture**, repurposed as the updates-list capture (§3.4) — do not
   strand the existing `pixel-auditor-launch` list or the one-announcement promise already
   made to it (see §3.4 for the honest fulfilment wording).
5. In the same push, repoint everything that referenced the old URL: sitemap (remove
   `/tools/pixel-auditor`, add `/extensions/pixel-auditor`), internal links and the Tools
   mega-menu entry, the hub card, `services.json`, `llms.txt`, `llms-full.txt` (§11).

**Why A:** HQ's design says *one* extension page. Two full pages (Tools + Extensions)
would duplicate the coverage table, install steps and screenshots — the exact
duplicate-content and AI-crawler-confusion problem v1 §1 warned about, now with the
canonical explicitly chosen by HQ. A 301 carries the old URL's sitemap/links history to
the new canonical instead of splitting it. The only genuinely valuable thing that exists
*only* on the old page is the source scan, and it survives the move as a sub-block.

**Options considered and not recommended:**

- **B — Keep both pages live.** Rejected: two canonicals for one extension; violates the
  “one page” design directly.
- **C — Keep `/tools/pixel-auditor` as a scan-only tool page** (strip it to just the source
  scan, link out to the extension page). Defensible *only* if the SyncOps chat judges the
  scan to be a standalone tool in its own right, with its own canonical, its own title/meta
  that never mention it being the extension's page, and a prominent link to
  `/extensions/pixel-auditor`. It is more surface to maintain and it blurs the one-page
  design; take it only as a deliberate decision, never by drift (i.e. never by simply
  forgetting to redirect).

**Either way:** `/privacy/pixel-auditor` does not move and does not change. Both options
link to it.

---

## 1. The one honesty law (unchanged, governs every line below)

Before Chrome Web Store approval, installation is **Developer mode → Load unpacked**.
It takes about a minute and the steps are simple, but it is **never** one-click.
Never write “Add to Chrome”, “Install in one click”, or any copy that implies a Web Store
listing exists, anywhere the `store_status` is not `live` — including meta descriptions,
JSON-LD, `llms.txt`, and button labels. No invented ratings, review counts, install
counts, or user numbers anywhere on the page, in any state. None exist.

---

## 2. The switch — console-managed data, not code

### 2.1 Console fields (per extension — names exactly as HQ specified)

| Field | Type | Pixel Auditor value today | Meaning |
|---|---|---|---|
| `store_status` | `'pre-store' \| 'in-review' \| 'live'` | `'pre-store'` | Which install route leads, and what the store route shows |
| `store_url` | string \| null | `null` | The live Chrome Web Store listing URL. Null until the listing is public |
| `current_version` | string | `'2.0.0'` | Matches `manifest.json` `version`. Shown in Hero, Install and Update sections — always read from this field, never hard-coded in copy |
| `zip_url` | string | *(GitHub Release v2.0.0 asset URL — §3.2, verify live before use)* | The canonical direct-download ZIP. The same file the GitHub Release serves |

The rest of the extension's record (slug, name, tagline, icon, privacy URL, hub data)
follows the v1 §2 data model; where v1 field names differ (`status`, `storeUrl`,
`downloadUrl`, `version`), the integrator maps them onto the four console fields above —
**these four are the source of truth for install state**, and the hub card, this page,
and the feeds (§11) all read from them. One edit flips every surface.

### 2.2 Rendering rules by `store_status`

| `store_status` | Store route shows | ZIP route shows | Primary action |
|---|---|---|---|
| `pre-store` | Non-clickable chip: **“Store listing in preparation”** + one line: the listing is being prepared; the direct download works today | **Download the extension (.zip)** button + the 5 install steps (§6) | ZIP download |
| `in-review` | Non-clickable chip: **“Store listing in review”** + one line: submitted to Google, awaiting approval; the direct download works today | Same as pre-store | ZIP download |
| `live` | **Add to Chrome** button → `store_url` (one click, auto-updates) | ZIP remains, demoted to secondary, labelled the **“beta / direct”** route, steps below it | Add to Chrome |

Hard rules, all states:

- The chip is a **chip** — visually a status label, never styled as a button, never an
  `<a>`, never focusable, never greyed-out-button styling that implies it can be clicked.
- Both routes are **always rendered**. Nothing about the store route disappears pre-store;
  nothing about the ZIP route disappears post-store.
- The flip to `live` is **data-only**: set `store_status: 'live'`, set `store_url`,
  rebuild. No page redesign, no copy rewrite beyond the pre-written state variants in
  this pack (§5.4). Test the flip in a local build with a dummy `store_url` before the
  real day (acceptance criterion 9, §12).
- `current_version` appears wherever a version is shown. If the popup's version line and
  the page's `current_version` ever disagree, the page is wrong by definition — the
  manifest is the truth and the console field must be corrected to match it.

---

## 3. The canonical ZIP, the download, and the email rule

### 3.1 One file, two doors

- There is **one** installable file: the v2.0.0 ZIP with **`manifest.json` at the ZIP
  root** (alongside `popup.html` / `popup.css` / `popup.js` / `signatures.js` /
  `matrix.js` / `detector.js` / `walk-bridge.js` / `icons/`).
- The **GitHub Release v2.0.0 asset** and the **website download button** serve that
  identical file — the site button either links the Release asset directly (preferred:
  one source of truth, zero drift) or mirrors the identical bytes on the site.
- If mirrored: record the SHA-256 in the GitHub Release notes and verify the site copy
  matches before the page goes live. Two different ZIPs under one version number is a
  release defect.
- `zip_url` (§2.1) is whichever of those two URLs the button uses.

### 3.2 Verify, never construct

> ⚠️ The integrator must verify the exact live GitHub Release asset URL and filename at
> integration time (repo `iadeshchandra/syncops-pixel-auditor`, tag `v2.0.0` — the
> briefed release plan; see v1 Appendix A). If the asset filename differs from any
> expectation, use the live asset URL verbatim. **Never guess or construct a URL.**
> Do not ship the download button before the Release asset is verified live — a button
> to a 404 is worse than no button.

### 3.3 The download is never gated

- The download button is a direct link to `zip_url`. No form, no modal, no
  “enter your email to download”, no delay timer, no interstitial. Trust is the funnel;
  the order door (§12) is the money path, not email ransom.

### 3.4 The optional email capture — beside, never in front

Paste-ready block (sits **beside** the download button / under the install steps —
never blocking them):

> **Want a hand, and a heads-up when this gets easier?**
> Leave your email and we'll send the install steps in writing, plus one email when a
> new version is released and one when the one-click Chrome Web Store listing goes
> live. That's all — no newsletter, no sequence.
>
> [ Email address ] [ Email me install help + update alerts ]

Rules for the integrator:

- This is the existing launch list **evolving into the updates list**, per HQ. Keep the
  capture on this page; the list's promise is now exactly what the block above says, so
  the sends must match it: install-help email, update alerts, store-live announcement.
- The list already captured under source `pixel-auditor-launch` was promised one
  announcement. The honest fulfilment: that announcement tells the list the download is
  available now (manual install, link to this page) and that one final note will come
  when the Store listing is live. Integrator + owner settle the exact send at integration;
  **the page copy must match what will actually be sent.**
- Keep or migrate the lead source deliberately (staying on `pixel-auditor-launch` is
  acceptable; if a new source such as an updates-list source is introduced, note it in
  the console so the two are never confused). Never silently rename the promise.
- When `store_status` flips to `live`, this block's store-live sentence is retired and
  the block becomes update-alerts only — pre-written variant:

> **Want update alerts?**
> Leave your email and we'll send one email when a new version of Pixel Auditor is
> released. That's all — no newsletter, no sequence. (Store installs update
> automatically; alerts matter most if you installed the direct download.)

---

## 4. Page map — the eight sections, in HQ's order

Route: **`/extensions/pixel-auditor`** (canonical). Sections render in exactly this order.
Copy blocks are numbered V2-1… and are paste-ready; `{current_version}` and `{zip_url}`
are read from the console fields (§2.1), never typed into the copy at integration.

| # | Section | Blocks | Screenshots |
|---|---|---|---|
| 1 | Hero — what it does, 33-platform coverage, real screenshots | V2-1, V2-2 | §9, Shots H-1, H-2 |
| 2 | Install — the heart; both routes, the switch, the steps | V2-3 … V2-7 | §9, Shots I-1 … I-5 |
| 3 | Use it — 3 steps + funnel walk (+ preserved source scan, if Option A) | V2-8, V2-9, V2-10 | §9, Shots U-1 … U-3 |
| 4 | Update | V2-11 | — |
| 5 | Remove | V2-12 | — |
| 6 | Troubleshooting — the three real ones | V2-13 | — |
| 7 | Honest limits + privacy (+ permissions, GitHub, privacy links) | V2-14, V2-15, V2-16 | — |
| 8 | The order door — Deep Test | V2-17 | — |

---

## 5. Section 1 — Hero

#### Block V2-1 — Hero (paste-ready)

> # SyncOps Pixel Auditor
>
> **See which pixels and tags are really on your page — in one click.**
>
> Pixel Auditor inspects the page you are looking at, in your own browser, and reports
> the browser tags that are actually installed — across 33 known signatures, with exact
> IDs, duplicates flagged, and the events each tag genuinely saw. Then it walks your
> whole funnel and shows you the coverage matrix.
>
> Free · Chrome · v{current_version} · No account, no sign-up, nothing collected.
>
> [ Primary install action — per §2.2 state ] · [ How to install it ↓ ] (→ Section 2)

Primary install action by state — `pre-store` / `in-review`: **Download the extension
(.zip)** → `zip_url`. `live`: **Add to Chrome** → `store_url`. The hero never shows the
chip; the chip lives in the Install section where the two routes are explained (§6).

#### Block V2-2 — Coverage (directly under the hero; facts from README + STORE-LISTING)

Render as a table or grouped list. Counts: **14 + 7 + 1 + 5 + 3 + 3 = 33.**
Google Tag Manager is shown as an **infrastructure row, not counted** in the 33.

| Family | Count | Signatures |
|---|---|---|
| Ad platforms | 14 | Meta (fbq) · Google Ads & GA4 (gtag) · TikTok (ttq) · Pinterest (pintrk) · Snapchat (snaptr) · Reddit (rdt) · Bing UET / Microsoft Ads (uetq) · X / Twitter · LinkedIn Insight · Quora · Taboola · Outbrain · Criteo · Amazon Ads |
| Analytics | 7 | Segment · Adobe Analytics / Launch · Matomo · Plausible · Mixpanel · Amplitude · Heap |
| Tag managers | 1 | Tealium — **plus Google Tag Manager containers, detected as infrastructure (not counted in the 33)** |
| Experience & CRM | 5 | Klaviyo · Microsoft Clarity · Hotjar · FullStory · HubSpot |
| Consent | 3 | OneTrust · Cookiebot · Usercentrics |
| Chat | 3 | Tawk.to · Intercom · Crisp |
| **Total** | **33** | |

Page note to render under the table (paste-ready):

> Google Tag Manager is the container other tags load through, so the auditor reports
> it as infrastructure — which containers are present, and whether the dataLayer
> exists — rather than counting it as a tag in the 33.

Hero screenshots: Shots H-1 and H-2 (§9) sit in or directly under this section. If the
real captures do not exist yet, this section ships **without** them — never with
placeholders (§9.1).

---

## 6. Section 2 — Install (the heart of the page)

### 6.1 Browser-aware behaviour (integrator spec)

- Detect, client-side, whether the visitor is on **desktop Chrome** (Chrome/Chromium on
  a non-mobile device; a desktop user-agent and no mobile/tablet form factor).
- **If desktop Chrome:** render both routes normally (Block V2-3 + the state variant).
- **If not** (phone, tablet, or a non-Chrome browser): the install buttons and steps
  **give way to** Block V2-4 — the buttons are replaced, not merely annotated. The rest
  of the page (Use it, limits, privacy, order door) still renders in full; only the
  install action changes. The download link itself may remain as a plain text link
  under the note for someone fetching the file to a computer later — never as a button
  implying it can be installed on the phone.

#### Block V2-4 — Not-on-desktop-Chrome note (paste-ready, verbatim substance)

> **Open this page in Chrome on a computer to install — Chrome extensions don't run
> on phones.**
> Pixel Auditor is a Chrome extension, and Chrome extensions only run in Chrome on a
> computer (Windows, Mac, Linux, Chromebook). If you're reading this on a phone or in
> another browser, open this same page in desktop Chrome when you're at a computer —
> installing takes about a minute from there.

### 6.2 The two routes (render both, always)

#### Block V2-3 — Two routes intro (paste-ready)

> ## Install Pixel Auditor
>
> There are two ways to install this extension. Both install the **same extension** —
> the difference is only how it gets into Chrome, and how it updates.
>
> **Chrome Web Store** — the stable route. One-click install, and Chrome updates the
> extension automatically.
>
> **Direct download** — the route that works today. You download a .zip file and load
> it using Chrome's Developer mode. It takes about a minute, the steps are below, and
> updates are manual (Section 4 explains). This stays available after the Store listing
> opens, as the beta / direct route.

### 6.3 State variants for the store route (render exactly one, per §2.2)

#### Block V2-5a — `pre-store` (paste-ready)

> ### Chrome Web Store
>
> [ chip: **Store listing in preparation** ]
>
> The Web Store listing is being prepared. When it is approved, this is where the
> one-click **Add to Chrome** button will appear — we won't show you a button that
> isn't real. Until then, the direct download below is the way in, and it works today.

#### Block V2-5b — `in-review` (paste-ready)

> ### Chrome Web Store
>
> [ chip: **Store listing in review** ]
>
> The listing has been submitted to Google and is awaiting approval. When it goes
> live, this is where the one-click **Add to Chrome** button will appear. Until then,
> the direct download below is the way in, and it works today.

#### Block V2-5c — `live` (paste-ready; do not render in any other state)

> ### Chrome Web Store
>
> [ **Add to Chrome** ] → (`store_url`)
>
> One click, straight from the Chrome Web Store — and Chrome keeps this install
> updated automatically.

### 6.4 The direct route + the five steps (pre-store primary; post-store secondary)

#### Block V2-6 — Direct download steps, `pre-store` / `in-review` variant (paste-ready)

> ### Direct download — install it today, in about a minute
>
> [ **Download the extension (.zip)** ] → (`zip_url`) — v{current_version} · Free · Chrome
>
> No email needed, no account — the download starts when you click. Installing uses
> Chrome's Developer mode, and it is exactly these five steps:
>
> **1. Download the ZIP and unzip it.**
> You get one folder. Keep it somewhere it can stay — Chrome loads the extension from
> this folder, so don't delete or move it afterwards.
>
> **2. Open `chrome://extensions`**
> Type or paste `chrome://extensions` into Chrome's address bar and press Enter.
>
> **3. Turn on Developer mode (top-right)**
> Use the **Developer mode** toggle at the top right of that page.
>
> **4. Click “Load unpacked” and select the folder that contains `manifest.json`**
> The **Load unpacked** button appears once Developer mode is on. In the folder
> picker, select the unzipped folder — the one that contains `manifest.json`.
>
> **5. Pin the icon**
> Click the puzzle-piece icon on Chrome's toolbar, then the pin next to **SyncOps
> Pixel Auditor**, so it's always one click away.
>
> That's it — open any page and click **Audit this page** (Section 3 shows how).
> Stuck on one of these steps? Section 6 (Troubleshooting) covers the three things
> that actually go wrong.
>
> *(Optional, beside this section — never in front of the button: Block §3.4 email capture.)*

Each numbered step carries **one line of instruction** (the bold line above is that
line; the sentence under it is supporting text) and **one screenshot** (§9, Shots
I-1…I-5, placed beside its step).

#### Block V2-7 — Direct route, `live` variant (paste-ready; replaces V2-6's heading/framing only — the five steps stay identical)

> ### Direct download — the beta / direct route
>
> Prefer not to use the Store, or testing a build? The same extension is available as
> a direct download. Installing it uses Chrome's Developer mode — five steps, about a
> minute — and updates are manual (Section 4).
>
> [ **Download the extension (.zip)** ] → (`zip_url`) — v{current_version} · Free · Chrome
>
> *(Steps 1–5 render here, identical to Block V2-6.)*

**ZIP identity note (render as one small line under the download button, all states):**

> This is the same file as the GitHub Release for v{current_version} — one canonical
> ZIP, served from both places.

---

## 7. Section 3 — Use it

#### Block V2-8 — Audit a page: 3 steps (paste-ready)

> ## Use it — audit any page in 3 steps
>
> **1. Open any page** — your store, a product page, a checkout, any site you want to check.
>
> **2. Click the Pixel Auditor icon** on Chrome's toolbar (you pinned it in step 5 of
> the install — it's the green pulse).
>
> **3. Click “Audit this page.”**
>
> You get the result on the spot:
>
> - **Found or missing** for every known tag, so coverage is visible at a glance
> - **The exact pixel and container IDs** installed — GA4 and Google Ads IDs reported
>   separately, never lumped together
> - **The standard events observed on the page** — PageView, ViewContent, AddToCart,
>   InitiateCheckout, AddPaymentInfo, Purchase, Lead, CompleteRegistration, Search —
>   only the ones that genuinely fired
> - **Warnings that matter** — the same pixel installed twice (a common cause of
>   double-counted conversions), or several different pixels on one channel
> - **Unidentified third-party scripts**, listed by hostname — loaded by the page but
>   not in our signature library. We list them; we never guess what they are.
> - **Which signals proved each tag** — the page globals a library sets, the script
>   URLs it loads from, and the requests in the page's own resource log, combined —
>   so a pixel is caught even when a tag manager wraps its global, and every result
>   names the signals that proved it.
>
> One click on **Copy audit report** copies the whole audit as plain text, ready to
> send to your developer or your tracking specialist.

#### Block V2-9 — The funnel walk, short form (paste-ready)

> ### The funnel walk — the whole journey, not one page
>
> A single page is only one step. In the popup's **Funnel walk** box:
>
> **1.** Type a domain and click **Start funnel walk**. Chrome asks for permission for
> **that domain only** — allow it.
>
> **2.** Walk the funnel like a buyer: home, product, cart, checkout. Every page is
> audited as it loads.
>
> **3.** Click **Stop & build report**.
>
> You get a **coverage matrix — platforms × funnel events** — showing exactly which
> platform saw your AddToCart, and which never saw your Purchase. A platform with no
> tick under Purchase is optimising blind at the exact step that matters; this matrix
> is how you find that out in minutes.
>
> Stopping the walk removes the recording scripts and the domain permission. Steps
> you did not visit are not audited — and the report says so. The walk report copies
> as plain text too, matrix included.

#### Block V2-10 — Preserved source scan (ONLY if §0.2 Option A is adopted; sub-block at the end of this section)

> ### No extension handy? Run a quick source scan
>
> *(The site's existing source-scan tool renders here, unchanged, carrying its
> existing verbatim source-only label, with findings labelled “Found / Not found in
> the source” and never scored. Integrator: lift the component and its label from the
> current `/tools/pixel-auditor` build exactly as they are — do not rewrite the label
> from this pack. One framing line may precede it:)*
>
> A source scan reads a page's code from the outside. The extension (above) audits
> the real page in a real browser. If the two ever disagree, the extension is the one
> that saw the page as your visitors do.

---

## 8. Section 4 — Update

#### Block V2-11 — Update (paste-ready)

> ## Updating Pixel Auditor
>
> **Current version: v{current_version}**
>
> How updates reach you depends on how you installed:
>
> - **From the Chrome Web Store:** nothing to do — Chrome updates the extension
>   automatically.
> - **From the direct download:** direct installs **don't auto-update**. When a new
>   version is released, updating takes a minute:
>
>   **1.** Download the new ZIP (the button in Section 2 always serves the current
>   version) and unzip it.
>
>   **2.** Open `chrome://extensions` and remove the old install — click **Remove**
>   on the SyncOps Pixel Auditor card.
>
>   **3.** Click **Load unpacked** and select the new folder — the one that contains
>   `manifest.json`.
>
> **How do you know a new version exists?** The extension itself tells you where to
> look: the popup carries a small version line — **“v{current_version} — check for
> updates”** — that links back to this page. If the version shown here is higher than
> the one in your popup, an update is waiting. (Left your email in Section 2? You'll
> also get one email when a new version is released.)

**Integrator / extension-side note (not page copy):** the popup version line is
**already in the extension build** — `popup.html` carries
`v2.0.0 — check for updates` and `popup.js` points it at
`https://syncopsstudio.web.app/extensions/pixel-auditor`, i.e. this page. That is one
more reason this route must be the canonical: the shipped extension already links
here. No extension change is requested by this pack; the Pixel Auditor chat owns the
popup and its checks.

---

## 9. Section 5 — Remove

#### Block V2-12 — Remove (paste-ready — this is the whole section, one line)

> ## Removing it
>
> To remove Pixel Auditor, open `chrome://extensions`, find **SyncOps Pixel Auditor**,
> and click **Remove** — it collected nothing while it was installed, so there is
> nothing left behind to clean up.

---

## 10. Section 6 — Troubleshooting (exactly the three real ones)

#### Block V2-13 — Troubleshooting (paste-ready)

> ## Troubleshooting
>
> Three things actually go wrong with a direct install. Here they are:
>
> ### 1. The folder won't select — or Chrome says the folder is invalid
>
> You picked the wrong folder. **Load unpacked** needs the folder that *contains*
> `manifest.json` — not the .zip file itself, and not a folder one level above or
> below it. Unzip the download first, open the unzipped folder, and check you can see
> `manifest.json` inside it; then select *that* folder.
>
> ### 2. Chrome shows a Developer-mode extension warning when it starts
>
> That's normal for direct installs. Chrome reminds you that an extension loaded
> through Developer mode is installed — it is not an error, and nothing is wrong with
> the extension. You can dismiss it. **The Chrome Web Store version doesn't show
> this warning** — one more reason the Store route becomes the main one once its
> listing is live.
>
> ### 3. There is no Developer mode toggle
>
> You're not on desktop Chrome. The toggle exists only in Chrome on a computer — it
> isn't there on a phone or tablet, and on a **managed work computer** your IT admin
> may have switched Developer mode off entirely. Use a personal computer, or — once
> its listing is live — install from the Chrome Web Store instead, which needs no
> Developer mode.

No further troubleshooting entries ship in this section. If a fourth genuine, recurring
problem is proven in real use, it is added deliberately — the section is not padded
with hypotheticals.

---

## 11. Section 7 — Honest limits + privacy

#### Block V2-14 — What it cannot see (paste-ready; full section weight — mirrors the popup's own honesty section)

> ## What this audit can and cannot see
>
> This auditor sees **browser-side pixels** on the page — in a single-page audit, and
> on the pages you visit during a funnel walk.
>
> The server-side half — **Conversions API — cannot be seen from a browser.** It is
> verified inside each platform's own test tools. Any tool that claims to confirm
> your CAPI from a browser scan is guessing; this one tells you so on its face.
>
> It also cannot see pixels inside cross-origin iframes, or events that fire after
> you click Audit. Events listed are the ones observed during your visit or walk —
> steps you did not visit are not audited.

#### Block V2-15 — Privacy (paste-ready)

> ## Private by design
>
> Audits run only when you click. Funnel-walk recordings live in your browser's
> session storage, on your machine only, and disappear when you stop the walk or
> close the browser. **No data is collected, nothing is sent anywhere** — the
> extension makes no network calls at all — and there is nothing to sign up for.
>
> [ Read the full privacy policy → ] (`/privacy/pixel-auditor`)

#### Block V2-16 — Permissions, plainly + read the code (paste-ready)

Permissions table — matches `manifest.json` exactly (MV3 · permissions `activeTab`,
`scripting`, `storage` · `optional_host_permissions` http/https, runtime-requested
only · **no standing `host_permissions`**):

| Permission | Why the extension needs it |
|---|---|
| `activeTab` | Temporary access to the one tab you are viewing, only after you open the popup and click “Audit this page”. No standing access to any site. |
| `scripting` | Two user-triggered uses: injecting the read-only detector into the active tab for a single-page audit; and, during a funnel walk, registering that same detector for the one domain you typed — and unregistering it when the walk stops. Nothing is modified on any page. |
| `storage` | Session storage only: holds funnel-walk state and per-page summaries while a walk records, so the popup can show progress and build the matrix. Cleared when the walk stops or the browser closes. Nothing is transmitted. |
| Host access (optional, per-domain) | Held by default: **none**. A funnel walk requests access to only the domain you typed, and removes that permission when the walk stops or is discarded. |

> ### Read the code yourself
>
> Don't take our word for any of this — the extension's full source is public:
>
> [ **SyncOps Pixel Auditor on GitHub** ] → *(GitHub repo URL — integrator: verify the
> live repo URL at integration time, per §3.2's verify-never-construct rule; the
> briefed repo is `iadeshchandra/syncops-pixel-auditor`)*
>
> Every line that runs in your browser ships inside the download — there is no remote
> code. The same repository carries the release this page's download serves.

---

## 12. Section 8 — The order door

#### Block V2-17 — Deep Test bridge (paste-ready)

> ## Want the server-side half checked properly?
>
> Pixel Auditor covers the browser side, honestly and for free. The server-side half —
> Conversions API — can't be seen from a browser at all; checking it properly means
> verifying it inside each platform's own test tools, as a structured audit, with the
> findings in writing. That is the Deep Test.
>
> If your audit showed pixels missing, duplicated, or blind at Purchase — or you
> simply want both halves verified — start there:
>
> [ **Get the server-side half checked → Deep Test** ] → `/services/deep-test`

(The destination is the site's Deep Test service page — the same destination the
extension's own popup button uses: `https://syncopsstudio.web.app/services/deep-test`.
Use the site's canonical URL form at integration; do not invent a path.)

---

## 13. Screenshot list — install steps, hero, and use sections

### 13.1 Capture rules (apply to every shot)

- **Real captures only.** Every shot is a real capture of the real extension in the
  owner's real Chrome, loaded unpacked, after the owner's load test. **No gallery
  ships without real captures** — no fabricated screenshots, no design-software
  mock-ups of the popup, no stock imagery standing in for the product.
- If some shots exist and others don't, ship the sections *without* the missing
  images (layout must not break or show empty frames) and add them in a follow-up
  push. An absent screenshot is honest; a fake one is not.
- Size: **1280×800** (the Web Store size — capture once, use on the store listing and
  this page). Web format: WebP for the page; keep PNG masters for the store upload.
- Test fixtures are the extension's own pages: `test/fixture.html`,
  `test/fixture-network.html`, `test/fixture-ga4-gtm.html`. All IDs in fixtures are
  **fake/sample** — captions must say so wherever fixture IDs are visible.
- Install-step shots are taken on a clean Chrome profile where possible, so the
  Developer mode toggle and Load unpacked button look the way a first-time installer
  sees them.

### 13.2 The list

| # | File (web) | Placement | Subject — exactly what must be visible | Alt text | Caption (paste-ready) |
|---|---|---|---|---|---|
| H-1 | `pixel-auditor-hero-full-result.webp` | Section 1 (hero) | `test/fixture.html` audited: “7 of 7 channels found”, all seven rows with IDs, events and signal chips | “Pixel Auditor popup showing all seven core channels found on a test page, with pixel IDs, events and detection signals” | “Every core channel on one page — found, with its ID and the events it saw. Test page with sample IDs.” |
| H-2 | `pixel-auditor-hero-coverage-matrix.webp` | Section 1 (hero, beside/below H-1) or Section 3 | Finished walk report on a real store funnel: platforms × events grid with ✓ and — cells + legend | “Pixel Auditor funnel-walk coverage matrix — platforms as rows, funnel events as columns, ticks where each platform saw each event” | “The coverage matrix: which platform saw your AddToCart — and which never saw your Purchase.” |
| I-1 | `pixel-auditor-install-1-download-unzip.webp` | Section 2, Step 1 | The downloaded ZIP and the unzipped folder beside it, with `manifest.json` visible inside the folder | “The downloaded Pixel Auditor ZIP unzipped, showing the folder that contains manifest.json” | “Step 1 — Download the ZIP and unzip it. The folder you'll select is the one containing manifest.json.” |
| I-2 | `pixel-auditor-install-2-extensions-page.webp` | Section 2, Step 2 | Chrome at `chrome://extensions`, address bar showing the URL | “Chrome's extensions page, opened by typing chrome://extensions in the address bar” | “Step 2 — Open chrome://extensions in Chrome's address bar.” |
| I-3 | `pixel-auditor-install-3-developer-mode.webp` | Section 2, Step 3 | The **Developer mode** toggle at the top right of `chrome://extensions`, switched on | “The Developer mode toggle at the top right of Chrome's extensions page, switched on” | “Step 3 — Turn on Developer mode, top-right.” |
| I-4 | `pixel-auditor-install-4-load-unpacked.webp` | Section 2, Step 4 | The **Load unpacked** button (visible after Developer mode) and/or the folder picker with the unzipped folder selected | “Clicking Load unpacked and selecting the unzipped Pixel Auditor folder” | “Step 4 — Click “Load unpacked” and select the folder that contains manifest.json.” |
| I-5 | `pixel-auditor-install-5-pin-icon.webp` | Section 2, Step 5 | Chrome's puzzle-piece extensions menu open, the pin next to SyncOps Pixel Auditor being clicked / the pulse icon pinned on the toolbar | “Pinning the SyncOps Pixel Auditor icon to Chrome's toolbar from the extensions menu” | “Step 5 — Pin the icon, so the auditor is always one click away.” |
| U-1 | `pixel-auditor-use-duplicate-warning.webp` | Section 3 (Block V2-8) | `test/fixture.html` audited, Meta row showing the amber “installed twice” warning | “Pixel Auditor warning that the same Meta pixel is installed twice on the page” | “The same pixel installed twice — a common cause of double-counted conversions — flagged on the spot. Test page with sample IDs.” |
| U-2 | `pixel-auditor-use-beacon-only.webp` | Section 3 (Block V2-8) | `test/fixture-network.html` audited: pixels found from the resource log alone, only the `network` chip lit; “Also found on this page” groups; unidentified-scripts section | “Pixel Auditor detecting pixels from network beacons alone, plus other tags found and unidentified scripts listed by hostname” | “No page global? Beacons in the page's own resource log still prove these pixels fired.” |
| U-3 | `pixel-auditor-use-walk-recording.webp` | Section 3 (Block V2-9) | Popup mid-walk on `syncopsstudio.web.app`: “Recording on syncopsstudio.web.app — 3 pages captured” + page list | “Pixel Auditor popup recording a funnel walk, showing three pages captured so far” | “Walking a funnel: every page is audited as it loads, on that domain only.” |
| U-4 | `pixel-auditor-use-copied-report.webp` | Section 3 (Block V2-8 or V2-9) — optional, recommended | Popup beside a text editor with the pasted plain-text walk report: matrix table + honesty line visible | “The plain-text audit report copied from Pixel Auditor, pasted into a text editor” | “One click copies the whole audit as plain text — ready to send to your developer.” |

Plus, already existing: the store icon, `icons/icon128.png` (128 px) — reuse as the
page's product icon and the hub card icon.

---

## 14. SEO, feeds, and sitemap (v2 deltas from v1 §9–§10)

House rules from v1 still apply: canonical/OG/sitemap discipline as on existing pages;
counts and claims in meta must match the page body and the console data; **no invented
ratings, review counts, install counts, or user numbers anywhere — including inside
JSON-LD** (no `aggregateRating`, no `interactionCount` — none exist).

### 14.1 This page — `/extensions/pixel-auditor`

- **Canonical:** `https://syncopsstudio.web.app/extensions/pixel-auditor` (new — this
  replaces the v1 canonical).
- **Title:** `SyncOps Pixel Auditor — Chrome Extension | SyncOps Studio` (trim to house
  pattern if needed; keep “Chrome Extension” — it is the search intent).
- **Meta description (paste-ready, ~158 chars):**
  > Free Chrome extension that audits 33 pixel & tag signatures on any page — IDs, duplicates, events — plus a funnel-walk coverage matrix. Collects no data.
- **JSON-LD:** `SoftwareApplication`, derived from the console record:
  - `operatingSystem`: “Chrome” · `applicationCategory`: “DeveloperApplication”
  - `softwareVersion`: from `current_version` — never hard-code
  - `downloadUrl`: `zip_url` · `url`: the canonical above
  - `offers.price`: `"0"`, `priceCurrency`: `"USD"` — it is free; that is a fact
  - When `store_status` flips to `live`, `store_url` may be added as the install URL
    per current schema guidance at that time. While pre-store, **no store URL appears
    anywhere in the JSON-LD** — there is none.
  - **No** `aggregateRating` / `review`.
- **BreadcrumbList:** Home → Extensions → Pixel Auditor (the page's parent is now the
  hub, not Tools — this replaces v1 §9.2's breadcrumb).
- **Prerender:** follow the site's body-prerender pattern so crawlers receive full body
  content, not the empty shell (the Soft-404 lesson); verify with the same live-test
  method used for `/case-studies`. The coverage table (V2-2) and the matrix must be
  real HTML, not images.

### 14.2 Hub — `/extensions`

Unchanged from v1 §9.1, with one edit: the `ItemList` entry for Pixel Auditor now uses
`url: "https://syncopsstudio.web.app/extensions/pixel-auditor"`.

### 14.3 `services.json`

Additive only (v1 §10.1 stands — a top-level `extensions` array, so the services count
stays truthful). The Pixel Auditor object, updated for v2 fields:

```json
"extensions": [
  {
    "name": "SyncOps Pixel Auditor",
    "slug": "pixel-auditor",
    "type": "chrome-extension",
    "version": "2.0.0",
    "price": "Free",
    "store_status": "pre-store",
    "url": "https://syncopsstudio.web.app/extensions/pixel-auditor",
    "hub": "https://syncopsstudio.web.app/extensions",
    "zip_url": "<verified GitHub Release v2.0.0 asset URL — §3.2>",
    "store_url": null,
    "privacyUrl": "https://syncopsstudio.web.app/privacy/pixel-auditor",
    "description": "Chrome extension that audits the browser pixels and tags on a page against 33 known signatures — found or missing, exact IDs, duplicate warnings, events observed — and records a funnel walk into a platforms × funnel-events coverage matrix. Runs locally; collects no data. Browser-side only: it cannot verify server-side Conversions API, and says so."
  }
]
```

On the store flip, `store_status` and `store_url` change here in the same edit as the
console record (§2.2). One flip, everywhere.

### 14.4 `llms.txt` / `llms-full.txt`

- `llms.txt` — replace the v1 §10.2 Pixel Auditor entry's URL with the new canonical,
  keeping the mandatory pre-store clause verbatim in substance:

```markdown
- [SyncOps Pixel Auditor](https://syncopsstudio.web.app/extensions/pixel-auditor): Free Chrome extension (v2.0.0) that audits 33 pixel/tag signatures on any page — IDs, duplicates, events — plus a funnel-walk coverage matrix. Pre-store: direct .zip download with manual Developer-mode (Load unpacked) install; not yet in the Chrome Web Store. Browser-side only — cannot verify Conversions API. Privacy: https://syncopsstudio.web.app/privacy/pixel-auditor
```

The **“not yet in the Chrome Web Store”** clause must be present while
`store_status` is not `live`, so AI assistants quoting the file cannot hallucinate a
store listing. Remove it in the same edit that flips the status.

- `llms-full.txt` — mirror the page's factual content under the new canonical URL:
  what it does (V2-8), the coverage table (V2-2), the funnel walk (V2-9), the honesty
  block (V2-14) **in full** (do not truncate the CAPI limitation out — it is the fact
  AI readers most need), privacy (V2-15), and the install reality (manual, pre-store)
  in one explicit paragraph.

### 14.5 Sitemap

- **Add** `/extensions/pixel-auditor` (priority in line with other product/tool pages).
- **Remove** `/tools/pixel-auditor` in the same push as its 301 (§0.2) — a redirected
  URL never stays in the sitemap.
- `/extensions` hub entry per v1 §10.4, unchanged.

---

## 15. Integration checklist & acceptance criteria

### 15.1 Integrator checklist

- [ ] **Decide §0.2** (`/tools/pixel-auditor`: Option A recommended) — SyncOps Studio
      chat / HQ call, recorded before the build starts.
- [ ] Console record carries the four switch fields (§2.1); `zip_url` verified live
      per §3.2 before the download button ships.
- [ ] Page built at `/extensions/pixel-auditor` with sections in §4 order; copy blocks
      V2-1…V2-17 placed; state variant matching `store_status` rendered (today: V2-5a).
- [ ] Browser-aware install behaviour (§6.1) implemented and tested in desktop Chrome,
      a mobile viewport, and a non-Chrome browser.
- [ ] Download is a direct link — no gate; email capture (§3.4) sits beside it.
- [ ] If Option A: source scan lifted verbatim (label intact) into Block V2-10;
      301 live; sitemap/internal links/hub card repointed (§14.5, §0.2).
- [ ] Hub card `detailUrl` updated to `/extensions/pixel-auditor`.
- [ ] Screenshots: sections ship without missing images; gallery/shots added only when
      real 1280×800 captures exist (§13).
- [ ] SEO/feeds per §14; prerender verified for the new route.
- [ ] Build gates as per house practice (typecheck, build, prerender route count,
      sitemap count) before any push; push only under the standing approval protocol;
      verify the live flip with a cache-busted read.

### 15.2 Acceptance criteria (all must be true on the live site)

1. `/extensions/pixel-auditor` renders the eight sections in §4 order, with
   `current_version` shown as v2.0.0 in Hero, Install and Update.
2. While `store_status` is `pre-store`: the store route shows the non-clickable chip
   **“Store listing in preparation”**; the words “Add to Chrome” appear **nowhere** on
   the page (including meta and JSON-LD); the ZIP download is the primary action.
3. The download button serves the **identical ZIP** as the GitHub Release v2.0.0 asset
   (same filename; if mirrored, same SHA-256), and clicking it starts the download
   with no form, modal, or email requirement in between.
4. On a phone or non-Chrome browser, the install buttons are replaced by Block V2-4's
   note; on desktop Chrome, the five steps (Block V2-6) render with the
   `manifest.json` wording in step 4.
5. The Update section states that direct installs don't auto-update and gives the
   download → remove → load-unpacked sequence; the Remove section is the single line
   of Block V2-12; Troubleshooting contains **exactly three** entries (Block V2-13).
6. The honesty section (V2-14) is present at full section weight — the words
   “Conversions API — cannot be seen from a browser” (or the block's exact equivalent)
   appear on the page — and the privacy section links `/privacy/pixel-auditor`.
7. Coverage reads 33 signatures / 6 families with the V2-2 breakdown, and GTM is
   described as infrastructure, not counted.
8. If Option A was adopted: `/tools/pixel-auditor` returns a 301 to
   `/extensions/pixel-auditor`, is absent from the sitemap, and the source scan works
   on the new page with its source-only label intact and no score rendered.
9. Simulating the store flip (set `store_status: 'live'` + a dummy `store_url` in a
   local build) makes **Add to Chrome** the primary action in Hero and Install, demotes
   the ZIP to the “beta / direct” route (Block V2-7 framing), and changes **no other
   code** — then the test values are reverted before pushing.
10. No ratings, review counts, install counts, or testimonials for the extension
    appear anywhere on the page or in its structured data (none exist yet).

---

## 16. Open dependencies (none block writing the page; each blocks only its item)

| Item | Owner | Blocks |
|---|---|---|
| `/tools/pixel-auditor` decision (§0.2 — Option A recommended) | SyncOps Studio chat / HQ | The redirect, sitemap change, and Block V2-10 only |
| GitHub repo + Release v2.0.0 live; exact asset URL + filename confirmed | Pixel Auditor chat (parallel workstream) | `zip_url` value and the download button (§3) |
| GitHub repo public URL confirmed live | Pixel Auditor chat (same workstream) | The repo link in Block V2-16 |
| Real 1280×800 screenshots (§13 — 10 shots) | Owner's Chrome, after his load test | Screenshot placement only; sections ship without them |
| Chrome Web Store developer registration ($5) + submission | Owner-hand only | Nothing here — the `live` flip (§2.2) happens after approval |
| Updates-list send wording (install-help + announcement, §3.4) | SyncOps Studio chat + owner | The emails, not the page |
| Popup version line | **Done** — already in the extension build, pointing at this page (§8 note) | Nothing |

---

## Appendix A — Source traceability (where every fact in this pack came from)

| Fact | Source |
|---|---|
| One page at `/extensions/pixel-auditor`; two permanent install routes; console switch fields `store_status` / `store_url` / `current_version` / `zip_url`; section order 1–8; browser-aware note wording; update/remove/troubleshooting substance; download never email-gated | HQ approved distribution design, main chat, 4 Dec 2026 18:22 (this pack's brief) |
| Name, version 2.0.0, MV3, description, permissions, optional host permissions | `manifest.json` |
| 33 signatures + family lists, three-signal detection, unidentified-by-hostname, funnel walk + matrix, privacy model (session storage, no network calls) | `README.md`, `store/STORE-LISTING.md` |
| Per-tag reporting, 9 standard events, permission justifications, fixture-based screenshot subjects | `store/STORE-LISTING.md`, v1 spec §5 |
| Popup honesty wording, Deep Test CTA destination (`/services/deep-test`), tagline, footer line | `popup.html` |
| Popup version line “v2.0.0 — check for updates” → `https://syncopsstudio.web.app/extensions/pixel-auditor` | `popup.html` + `popup.js` (verified in the build for this pack) |
| Load-unpacked mechanics, per-domain walk permission behaviour, walk teardown | `test/OWNER-TEST.md`, `README.md` |
| Existing live routes `/tools/pixel-auditor` + `/privacy/pixel-auditor`, launch-list source `pixel-auditor-launch`, source-scan label/scope | Prior live build (2026-12-02, commit `44dc95c`) as carried in the v1 spec |
| GitHub repo name `iadeshchandra/syncops-pixel-auditor`, tag `v2.0.0` | Briefed release plan — **integrator must verify live URLs at integration time (§3.2)** |

*End of content pack v2.*
