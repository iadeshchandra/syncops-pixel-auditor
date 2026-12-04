# SyncOps Extensions Hub + Pixel Auditor Page — Content & Integration Spec

**Handoff package for:** SyncOps Studio chat (site owner / integrator)
**Prepared from:** `~/workspace/syncops-pixel-auditor/` — `README.md`, `store/STORE-LISTING.md`, `manifest.json` (v2.0.0, Manifest V3), `popup.html`
**Status of this package:** Content + spec only. **Do NOT treat this file as a site push.** The SyncOps Studio chat integrates it into the site repo, builds, verifies, and pushes under the standing announce–wait–fire approval protocol.
**Do not push to the SyncOps site repo from the Pixel Auditor chat.**

---

## 0. TL;DR — what is being asked, in one page

| # | Deliverable | Route | New or upgrade? |
|---|---|---|---|
| 1 | Extensions hub | `/extensions` | **NEW page** |
| 2 | Pixel Auditor product page | `/tools/pixel-auditor` (canonical — already live) | **UPGRADE in place** — see §1 decision |
| 3 | Alias for hub-card deep links | `/extensions/pixel-auditor` | **301 redirect → `/tools/pixel-auditor`** — no duplicate page |
| 4 | Privacy policy | `/privacy/pixel-auditor` (already live) | **No change** — link to it from hub + product page |
| 5 | Canonical download | GitHub Release v2.0.0 ZIP (same file the site button serves) | **One ZIP, two doors** — see §6 |
| 6 | Reserved store button spot | On the upgraded product page, in the install section | **Reserved, hidden/placeholder until `storeUrl` is set** — see §7 |
| 7 | Machine-readable feeds | `services.json`, `llms.txt`, `llms-full.txt`, `sitemap.xml` | **Additive entries only** — see §10 |

**The one honesty law that governs every line of copy in this package:**
Before Chrome Web Store approval, installation is **Developer mode → Load unpacked**.
It takes about a minute and the steps are simple, but it is **never** one-click.
Never write “Add to Chrome”, “Install in one click”, “Install now” (as a store claim),
or any copy that implies a Web Store listing exists, until the listing is actually live
and `storeUrl` is set in the data file (§2, §7).

---

## 1. Route decision — upgrade `/tools/pixel-auditor` in place; do NOT build a second product page

### Recommendation ⭐

**Keep `/tools/pixel-auditor` as the one canonical Pixel Auditor page and upgrade it in place.
Create the hub at `/extensions`. Make `/extensions/pixel-auditor` a 301 redirect to `/tools/pixel-auditor`.**

### Why

1. **It is already live and proven.** `/tools/pixel-auditor` shipped 2026-12-02 (commit `44dc95c`):
   the 33-signature coverage panel, the quick source scan (source-only label, never scored),
   the honest pre-launch install area, and the launch-list lead capture
   (source `pixel-auditor-launch`) are all live and proof-passed. Rebuilding at a new URL
   throws away working, verified code.
2. **SEO / discoverability.** The URL is already in the sitemap, already linked from the
   Tools menu and internal pages, and is the URL the launch-list announcement will point to.
   Moving it splits signals and risks a Soft-404 / redirect chain for zero user benefit.
3. **Duplicate content.** A second full product page at `/extensions/pixel-auditor` with the
   same coverage tables, install steps, and screenshots would compete with the first in
   search and confuse AI crawlers reading `llms.txt` / `services.json` — exactly the
   discoverability system SyncOps has invested in.
4. **The hub does not need child pages to work.** A hub is an index. Its cards can link to
   wherever each extension’s canonical page lives (`detailUrl` field, §2). Future extensions
   that have no `/tools/…` page can use `/extensions/<slug>` as their canonical page —
   the data model supports both from day one.
5. **User mental model is preserved.** Visitors who learned “Pixel Auditor is a tool”
   keep finding it under Tools; visitors browsing “what extensions does SyncOps make?”
   find it under Extensions. Both doors, one room.

### What the integrator does

- [ ] Add route `/extensions` (hub, §3).
- [ ] Upgrade `/tools/pixel-auditor` in place with the new sections in §4–§8
      (download + honest install steps replace the current “in final testing” placeholder;
      coverage, funnel walk, screenshots, honesty, privacy sections per spec).
      **Preserve** the existing quick source scan and its verbatim source-only label,
      and **preserve** the launch-list capture until the download goes live —
      then the launch list becomes the “store launch announcement” list (see §6.4).
- [ ] Add a 301 redirect `/extensions/pixel-auditor` → `/tools/pixel-auditor`.
- [ ] Add `/extensions` to: header/footer navigation (see §11), `sitemap.xml`,
      `services.json`, `llms.txt`, `llms-full.txt` (§10).
- [ ] Do **not** change `/privacy/pixel-auditor`. Only link to it.

### If the integrator disagrees

If a future design requires every extension to live under `/extensions/<slug>`,
migrate **all** extensions at once, 301 the old URLs, update canonicals, sitemap,
`services.json` and `llms.txt` in the same push — never run two canonical product
pages for one extension in parallel.

---

## 2. Hub data model — one data array drives the hub, the cards, and the store-button state

### 2.1 Principle

Every extension is **one record in one data array**. Adding a future extension =
adding one record + one canonical detail page. No hub markup changes, no card
components changes. The hub, the product-page install section, and the feeds
(`services.json`) all read from this record — a status change (e.g. Web Store
approval) is a **one-line data edit**, not a page rebuild.

Proposed location in the site repo (integrator may adapt to existing conventions;
keep it a single typed data file, counted/derived — never hand-duplicated in JSX):

```text
src/data/extensions.ts        ← proposed; follow the site's existing data-file pattern
                              (tools.ts is the model to mirror)
```

### 2.2 TypeScript type

```ts
export type ExtensionStatus = 'live' | 'pre-store' | 'coming-soon';

export interface SyncOpsExtension {
  /** URL slug, unique, kebab-case. Hub card anchor + default detail path segment. */
  slug: string;
  /** Display name, e.g. "SyncOps Pixel Auditor". */
  name: string;
  /** One line, ≤ 90 chars. Used on the hub card, meta fallback, and feeds. */
  tagline: string;
  /** Icon path (site asset) or icon slug. 128×128 PNG minimum; the extension's own icon128. */
  icon: string;
  /** Alt text for the icon. */
  iconAlt: string;
  /**
   * Distribution status — drives ALL install copy and buttons. Never infer from storeUrl alone.
   *  - 'live'         → in the Chrome Web Store; store button is primary.
   *  - 'pre-store'    → downloadable ZIP + Developer-mode install; NO store button, NO one-click copy.
   *  - 'coming-soon'  → no download, no store button; notify/launch-list capture only.
   */
  status: ExtensionStatus;
  /** Chrome Web Store listing URL. null until the listing is live and public. */
  storeUrl: string | null;
  /**
   * Canonical download URL for the installable ZIP (pre-store door).
   * For Pixel Auditor this MUST be the same file as the GitHub Release v2.0.0 asset (§6).
   * null when status is 'coming-soon', or when a live store listing fully replaces direct download
   * (keep it set alongside the store button if direct download stays offered — see §7).
   */
  downloadUrl: string | null;
  /** Privacy policy URL (site-relative). Every extension gets one before any public download. */
  privacyUrl: string;
  /** Extension version, matching manifest.json `version`. e.g. "2.0.0". */
  version: string;
  /** Canonical detail page on this site. May live under /tools/… or /extensions/… — hub links here. */
  detailUrl: string;
  /** Short card description for the hub, 1–2 sentences, ≤ 200 chars. */
  cardDescription: string;
  /** Bullet highlights for the hub card, 3 max. Facts only — no invented metrics. */
  highlights: string[];
  /** Browser(s) supported. Pixel Auditor: Chrome only (MV3). Never imply Edge/Firefox unless tested. */
  browsers: string[];
  /** Price label. Pixel Auditor: "Free". */
  priceLabel: string;
  /** Sort order on the hub (ascending). Live/pre-store first, coming-soon last. */
  order: number;
}
```

### 2.3 The Pixel Auditor record (paste-ready)

```ts
{
  slug: 'pixel-auditor',
  name: 'SyncOps Pixel Auditor',
  tagline: 'See which pixels and tags are really on a page — and across the whole funnel.',
  icon: '/images/extensions/pixel-auditor-icon128.png',
  iconAlt: 'SyncOps Pixel Auditor icon — emerald pulse on deep navy',
  status: 'pre-store',
  storeUrl: null,
  downloadUrl: 'https://github.com/iadeshchandra/syncops-pixel-auditor/releases/download/v2.0.0/syncops-pixel-auditor-v2.0.0.zip',
  privacyUrl: '/privacy/pixel-auditor',
  version: '2.0.0',
  detailUrl: '/tools/pixel-auditor',
  cardDescription:
    'Audits the page in front of you against 33 known tag signatures — found or missing, exact IDs, duplicates, events seen — plus a funnel-walk coverage matrix. Runs locally. Collects nothing.',
  highlights: [
    '33 tag signatures in 6 families',
    'Funnel-walk platforms × events matrix',
    'No data collected — nothing leaves your browser',
  ],
  browsers: ['Chrome'],
  priceLabel: 'Free',
  order: 1,
}
```

> ⚠️ **Integrator must verify the exact GitHub Release asset URL at integration time**
> against the live Release (repo `iadeshchandra/syncops-pixel-auditor`, tag `v2.0.0`).
> If the asset filename differs, use the live asset URL verbatim — never guess or
> construct a URL. If the site prefers to self-host the ZIP, mirror the **identical file**
> (same bytes / same SHA-256 as the Release asset) and point `downloadUrl` at the site
> copy; note the checksum in the release notes so the two doors are provably one file (§6).

### 2.4 Rendering rules by status (hub card + detail page share these)

| Status | Primary button | Secondary | Forbidden |
|---|---|---|---|
| `live` (`storeUrl` set) | **Add to Chrome** → `storeUrl` (Web Store badge/button, §7) | Download ZIP → `downloadUrl` (only if direct download stays offered, labelled as the manual/developer option) | Claiming the ZIP is one-click |
| `pre-store` (`storeUrl: null`, `downloadUrl` set) | **Download the extension (.zip)** → `downloadUrl` | “How to install it” anchor → install steps on the detail page | “Add to Chrome”, “Install in one click”, any Web Store badge, any fake disabled store button that looks installable |
| `coming-soon` (both null) | **Join the launch list** → lead capture (source per extension) | Link to detail/announcement section if one exists | Any download button, any install steps presented as currently working |

Additional rules:

- The hub card shows a small status chip with **honest wording**:
  `live` → “In the Chrome Web Store” · `pre-store` → “Available now — manual install (about a minute)” · `coming-soon` → “In development”.
- Version is shown on the card and detail page (`v2.0.0`). Bump it in this one file on every release; never hard-code it in page copy.
- If `storeUrl` is `null`, render **nothing** in the reserved store-button spot on the live page (no empty box, no “coming soon” fake button) — the reservation is in the layout/component, not visible placeholder chrome. See §7.

---

## 3. The hub page — `/extensions`

### 3.1 Purpose

One index page for **all current and future SyncOps Chrome extensions**. Launch state:
exactly one real card (Pixel Auditor, `pre-store`). The grid, data model, and empty-state
logic must already support N extensions so the second extension is a data edit.

### 3.2 Page structure (top → bottom)

1. **Hero** — H1 + intro copy (§3.3, Block H-1) + one honest line about how SyncOps extensions work (local, private, free).
2. **Extension grid** — cards rendered from the data array (§2), sorted by `order`, filtered to all statuses. Card anatomy in §3.4.
3. **How installation works** — short explainer with the two doors (Web Store when live; Developer-mode download before that). Copy Block H-2. This section is what makes the pre-store model honest at hub level, not just on the product page.
4. **Privacy principle strip** — one short section: SyncOps extensions run locally and collect nothing, each with its own privacy page. Copy Block H-3.
5. **Need the server-side half?** — bridge to services: extensions see the browser side; the Deep Test checks the server side. Copy Block H-4 + link to the Deep Test service page (use the site's existing canonical Deep Test URL at integration time — do not invent a path).
6. **Footer** (site standard).

### 3.3 Hub copy blocks (paste-ready)

#### Block H-1 — Hero

> # SyncOps Extensions
>
> Free Chrome extensions from SyncOps Studio — small, honest tools that show you what your tracking is actually doing.
>
> Every SyncOps extension runs locally in your browser, collects no data, and says plainly what it can and cannot see. No account, no sign-up, nothing sent anywhere.

#### Block H-2 — How installation works

> ## Two ways in — and we label which is which
>
> When an extension is in the Chrome Web Store, its card shows an **Add to Chrome** button and installation is one click.
>
> Before store approval, an extension is offered as a direct download instead. Installing it means turning on Chrome's Developer mode and choosing **Load unpacked** — about a minute, with step-by-step instructions on the extension's page. We never dress that up as one-click: if a card does not show an Add to Chrome button, it is not in the Store yet.

#### Block H-3 — Privacy principle

> ## Private by design
>
> SyncOps extensions are built to inspect, not to collect. They run on your machine, hold no account, and transmit nothing. Each extension has its own plain-language privacy page, linked from its card — what it accesses, what it stores locally, and for how long.

#### Block H-4 — Server-side bridge

> ## An extension sees the browser side. The server side needs a different check.
>
> Browser pixels are only half of modern tracking. The server-side half — Conversions API — cannot be seen from a browser at all; it is verified inside each platform's own test tools and with a structured audit. That is what the SyncOps Deep Test is for.

Button: **See the Deep Test** → (existing Deep Test service page URL)

### 3.4 Hub card anatomy

```text
┌─────────────────────────────────────────────┐
│ [icon 64px]  Name                    vX.Y.Z │
│              Tagline                        │
│ [status chip]                               │
│ Card description (1–2 sentences)            │
│ • Highlight 1                               │
│ • Highlight 2                               │
│ • Highlight 3                               │
│ Free · Chrome                               │
│ [ Primary button per §2.4 ]                 │
│ Details → (detailUrl)   Privacy (privacyUrl)│
└─────────────────────────────────────────────┘
```

- The whole card is **not** one big link (buttons inside must stay independently focusable/clickable).
- `Details →` links to `detailUrl`. For Pixel Auditor that is `/tools/pixel-auditor` (canonical, §1).
- Privacy link text: “Privacy” — never hide it in a menu.

### 3.5 Hub empty / future states

- With one extension, the grid renders one card at the same size a multi-card grid would use — do not stretch it full-width into a hero; the layout should visibly be a collection that will grow.
- Do **not** render placeholder “coming soon” cards for unnamed future extensions. A card appears only when a real record exists in the data array. (A single generic line in the hero/footer area is acceptable if wanted: “More extensions are in development.” — no names, no dates, no promises.)

---

## 4. Pixel Auditor product page — upgrade spec for `/tools/pixel-auditor`

### 4.1 What already lives there (preserve, do not rebuild)

From the 2026-12-02 live build — keep all of it working:

- The 33-signature coverage panel (counts derived from the signature library, not hand-typed).
- The quick source scan, reusing the Tracking Checker's engine, carrying its **verbatim source-only label**, findings labelled “Found / Not found in the source”, and **never scored**.
- The launch-list lead capture (source `pixel-auditor-launch`) — repurposed per §6.4, not deleted blindly.
- Links to `/privacy/pixel-auditor`.

### 4.2 New / changed sections (top → bottom order for the upgraded page)

1. **Hero** — name, tagline, version, status chip, primary download CTA + install anchor. Copy Block P-1 (§8).
2. **Pre-store honesty banner** — directly under the hero CTA, not in a footnote. Copy Block P-2. Rendered only while `status === 'pre-store'`.
3. **What it does** — §4.3 + Copy Block P-3.
4. **Coverage — 33 signatures in 6 families** — §4.4 table. Counts must match the data/signature library; if a count is rendered, derive or verify it — never let the page drift from the extension.
5. **How detection works — three signals** — Copy Block P-4.
6. **The funnel walk + coverage matrix** — §4.5 + Copy Block P-5, with the matrix visual (§5.3).
7. **Screenshots** — §5 (7-shot plan, filenames, alt text, captions, placement).
8. **Install it now (pre-store steps)** — §6 + Copy Block P-6. Includes the download button and the **reserved store-button spot** (§7).
9. **What it cannot see** — honesty section, Copy Block P-7. This section is a feature, not a disclaimer buried in small print — keep it at full section weight, mirroring the popup's own “What this audit can and cannot see” section.
10. **Privacy** — short summary + link to `/privacy/pixel-auditor`. Copy Block P-8.
11. **Permissions, plainly** — table from §4.6.
12. **Need the server-side half checked?** — Deep Test bridge. Copy Block P-9.
13. **FAQ** (optional, recommended for SEO) — §9.3, answers must stay inside the honesty law.

### 4.3 What it does (facts — from README + store listing, nothing added)

- Audits the **real page in the visitor's own browser** (the TagHound / Meta Pixel Helper model) — not a remote URL fetch, not a simulation.
- One click on **Audit this page**; the audit runs only then (`activeTab` + `scripting`).
- Reports per tag: found or missing; exact pixel/container IDs (GA4 and Google Ads IDs reported **separately**, never lumped); standard events actually observed on the page; duplicate-install warnings (same pixel twice) and multiple-pixel warnings (several different pixels on one channel).
- Lists **unidentified third-party scripts by hostname** — loaded by the page, matching no signature. Listed, never guessed at.
- **Copy audit report** — one click copies a plain-text report (single page or full walk) to send to a developer or tracking specialist.
- **Funnel walk** — record a domain page by page, finish with a platforms × funnel-events coverage matrix (§4.5).

### 4.4 Coverage table — 33 signatures, 6 families (+ GTM infrastructure)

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

> Google Tag Manager is the container other tags load through, so the auditor reports it as infrastructure — which containers are present, and whether the dataLayer exists — rather than counting it as a tag in the 33.

### 4.5 The funnel walk + coverage matrix (facts)

- User types **one domain** and clicks Start. Chrome asks for host permission for **that domain only** (plus its www/apex twin).
- The user walks the funnel like a buyer — home → product → cart → checkout — and every page is audited as it loads.
- Recording lives in `chrome.storage.session` **only**, on the user's machine.
- **Stop & build report** unregisters the recording scripts, **removes the domain permission**, and renders the matrix.
- Steps the user did not visit are **not audited, and the report says so**.

**Matrix shape** — rows = platforms found during the walk; columns = the 9 standard funnel events:

|  | PageView | ViewContent | AddToCart | InitiateCheckout | AddPaymentInfo | Purchase | Lead | CompleteRegistration | Search |
|---|---|---|---|---|---|---|---|---|---|
| *(each platform found)* | ✓ / — | ✓ / — | ✓ / — | ✓ / — | ✓ / — | ✓ / — | ✓ / — | ✓ / — | ✓ / — |

- `✓` = that platform genuinely observed that event during the walk. `—` = it did not.
- The money finding this exists to surface (use in copy, Block P-5): a platform with no ✓ under **Purchase** is optimising blind at the step that matters.
- On the web page, render the matrix as a **real HTML table** (accessible, crawlable), not only as an image. The screenshot of a real matrix (§5, Shot 6) sits beside it.

### 4.6 Permissions, plainly (table for the page — matches manifest.json exactly)

Manifest facts: MV3 · permissions `activeTab`, `scripting`, `storage` ·
`optional_host_permissions` http/https (runtime-requested only) · **no standing `host_permissions`**.

| Permission | Why the extension needs it (paste-ready wording) |
|---|---|
| `activeTab` | Temporary access to the one tab you are viewing, only after you open the popup and click “Audit this page”. No standing access to any site. |
| `scripting` | Two user-triggered uses: injecting the read-only detector into the active tab for a single-page audit; and, during a funnel walk, registering that same detector for the one domain you typed — and unregistering it when the walk stops. Nothing is modified on any page. |
| `storage` | Session storage only: holds funnel-walk state and per-page summaries while a walk records, so the popup can show progress and build the matrix. Cleared when the walk stops or the browser closes. Nothing is transmitted. |
| Host access (optional, per-domain) | Held by default: **none**. A funnel walk requests access to only the domain you typed, and removes that permission when the walk stops or is discarded. |

---

## 5. Screenshots plan — 7 shots (from `store/STORE-LISTING.md`, adapted for the web page)

**Capture rules (apply to every shot):**

- Size: **1280×800** (the Web Store size — capture once, use on both the store listing and this page).
- Source: the owner's real Chrome, extension loaded unpacked, after the owner load test. **Do not fabricate screenshots** and do not mock the popup in design software — every shot is a real capture of the real extension.
- Test fixtures are the extension's own pages: `test/fixture.html`, `test/fixture-network.html`, `test/fixture-ga4-gtm.html`. All IDs in fixtures are **fake/sample** — captions must say so wherever fixture IDs are visible.
- File format: WebP for the web page (keep the PNG masters for the store upload). House image discipline applies (sized, compressed, no oversized originals on the page).
- Placement: a screenshot gallery/strip in the product page's Screenshots section (§4.2 item 7), with Shot 1 also reused small in the hero-adjacent area if the design wants a visual, and Shot 6 beside the funnel-walk matrix (§4.5).

| # | File (web) | Subject — exactly what must be visible | Alt text | Caption (paste-ready) |
|---|---|---|---|---|
| 1 | `pixel-auditor-1-full-result.webp` | `test/fixture.html` audited: “7 of 7 channels found”, all seven rows with IDs, events and signal chips | “Pixel Auditor popup showing all seven core channels found on a test page, with pixel IDs, events and detection signals” | “Every core channel on one page — found, with its ID and the events it saw. Test page with sample IDs.” |
| 2 | `pixel-auditor-2-duplicate-warning.webp` | Same fixture, Meta row: amber “installed twice” warning | “Pixel Auditor warning that the same Meta pixel is installed twice on the page” | “The same pixel installed twice — a common cause of double-counted conversions — flagged on the spot.” |
| 3 | `pixel-auditor-3-beacon-only.webp` | `test/fixture-network.html` audited: pixels found from the resource log alone, only the `network` chip lit; “Also found on this page” groups; unidentified-scripts section | “Pixel Auditor detecting pixels from network beacons alone, plus other tags found and unidentified scripts listed by hostname” | “No page global? No problem — beacons in the page's own resource log prove these pixels fired.” |
| 4 | `pixel-auditor-4-honest-middle.webp` | `test/fixture-ga4-gtm.html` audited: “1 of 7 channels found”, Not found group, GTM infrastructure row | “Pixel Auditor showing one channel found and six not found, with the Google Tag Manager container reported as infrastructure” | “The honest middle: one channel installed, six missing — and the GTM container reported as infrastructure.” |
| 5 | `pixel-auditor-5-walk-recording.webp` | Popup mid-walk on `syncopsstudio.web.app`: “Recording on syncopsstudio.web.app — 3 pages captured” + page list | “Pixel Auditor popup recording a funnel walk, showing three pages captured so far” | “Walking a funnel: every page is audited as it loads, on that domain only.” |
| 6 | `pixel-auditor-6-coverage-matrix.webp` | Finished walk report on a real store funnel: platforms × events grid with ✓ and — cells + legend | “Pixel Auditor funnel-walk coverage matrix — platforms as rows, funnel events as columns, ticks where each platform saw each event” | “The coverage matrix: which platform saw your AddToCart — and which never saw your Purchase.” |
| 7 | `pixel-auditor-7-copied-report.webp` | Popup beside a text editor with the pasted plain-text walk report: matrix table + honesty line visible | “The plain-text audit report copied from Pixel Auditor, pasted into a text editor” | “One click copies the whole audit as plain text — ready to send to your developer.” |

Plus, already existing: the store icon, `icons/icon128.png` (128 px) — reuse as the hub card icon and page favicon-adjacent art (§2.3 `icon`).

**Integrator note:** until the real captures exist, do **not** ship the gallery with placeholder/stock images. Ship the page without the gallery section, then add the gallery in a follow-up push once shots 1–7 are captured. An absent gallery is honest; a fake one is not.

---

## 6. The download + honest pre-store install (the heart of this upgrade)

### 6.1 One canonical ZIP, two doors

- There is **one** installable file: the v2.0.0 ZIP with **`manifest.json` at the ZIP root** (alongside `popup.html` / `popup.css` / `popup.js` / `signatures.js` / `matrix.js` / `detector.js` / `walk-bridge.js` / `icons/`).
- That identical file is (a) the **GitHub Release v2.0.0 asset** and (b) what the **website download button** serves — either by linking the Release asset directly (preferred at launch: one source of truth, zero drift) or by mirroring the identical bytes on the site.
- If mirrored: record the SHA-256 in the GitHub Release notes and verify the site copy matches before the page goes live. Two different ZIPs under one version number is a release defect.
- Button label (pre-store): **“Download the extension (.zip)”** — with the version beside it: `v2.0.0 · Free · Chrome`. Never “Install”, never “Add to Chrome” (§2.4).

### 6.2 The install steps (render numbered, exactly this substance)

See Copy Block P-6 (§8) for the paste-ready wording. The steps are:

1. Download the ZIP.
2. Unzip it — you get one folder. Keep the folder where it is; Chrome loads the extension from it.
3. Open `chrome://extensions` in Chrome.
4. Turn on **Developer mode** (top-right toggle).
5. Click **Load unpacked**.
6. Select the unzipped folder (the one containing `manifest.json`).
7. Pin the extension (puzzle-piece icon → pin) — done. Total: about a minute.

Honesty notes that must render with the steps (not optional, not small-print-only):

- This is a **manual, pre-store install** because the Chrome Web Store listing is not live yet.
- Because it is loaded unpacked, Chrome may show Developer-mode extension notices; that is normal for this install method.
- **Updates are manual** in this mode: when a new version ships, download the new ZIP and load it the same way. (Once the Store listing is live, Store installs update automatically — that contrast may be stated, as a fact about the future listing, without promising a date.)
- If the user deletes/moves the unzipped folder, the extension stops loading — the steps say to keep the folder.

### 6.3 What replaces the current placeholder

The live page currently says, in substance, “in final testing — the Chrome Web Store listing is being prepared” with **no download**. Once the GitHub Release is live and verified, that placeholder is replaced by §6.1–§6.2 in full. Do not ship the download button before the Release asset URL is verified live (§2.3 note) — a button to a 404 is worse than the placeholder.

### 6.4 Launch list — repurpose, don't strand

The existing launch-list capture (source `pixel-auditor-launch`) promised **one announcement**. With the download now available pre-store, the honest fulfilment is: the announcement tells the list the download is available now (manual install), and that a second, final note will come when the one-click Store listing is live — or the list is re-labelled on the page as the **Store launch list** (“Get one email when one-click install opens”). Integrator + owner decide the exact promise at integration; the rule is: **the copy on the page must match what will actually be sent.** Keep the capture on the page under the install section until the Store listing is live; remove it once `status` flips to `live`.

---

## 7. The reserved “Add to Chrome” spot — reserved in code, invisible until live

### 7.1 Spec

- The product page's install section contains a **store-button slot**: a component that renders **only when** `storeUrl !== null && status === 'live'`.
- While `storeUrl` is `null`: the slot renders **nothing** — no empty container, no greyed-out button, no “coming soon” badge in the slot. The pre-store banner (Block P-2) already explains the situation in words; the slot itself stays invisible.
- When the listing goes live, the flip is a **data-only change**: set `status: 'live'`, set `storeUrl`, rebuild. No page redesign, no copy rewrite beyond the pre-written live variant (Block P-10).
- Layout must be reserved in the sense that the live-state install section (store primary + download secondary, §2.4) fits the same section without reflowing the rest of the page. Design the install section once, for its final two-button state; the pre-store state is that section with the store button absent and the download promoted to primary.

### 7.2 Live-state behaviour (for when the day comes)

- Primary: official-style **Add to Chrome** button linking to `storeUrl` (target the Web Store listing; follow Chrome Web Store branding guidance — do not redraw Google's badge artwork by hand; a clearly styled text button linking to the listing is acceptable).
- Secondary: the ZIP download remains, relabelled: **“Prefer the manual install? Download the .zip”** — for users who want the unpacked/developer route.
- The pre-store banner (P-2) and the manual-steps framing change to Block P-10; the steps themselves stay on the page under the secondary download (they are still the correct instructions for the ZIP).
- Hub card updates automatically from the same data record (§2.4): status chip → “In the Chrome Web Store”, primary button → Add to Chrome.

---

## 8. Product page copy blocks (paste-ready)

> Conventions: headings are suggestions matched to §4.2 order. Brand voice: SyncOps canon —
> emerald-on-navy studio, “you hire the architect, not a server”, never promise ad results,
> never sell infrastructure. All claims below are traceable to README / STORE-LISTING / manifest.

#### Block P-1 — Hero

> # SyncOps Pixel Auditor
>
> **See which pixels and tags are really on your page — in one click.**
>
> Pixel Auditor inspects the page you are looking at, in your own browser, and reports the browser tags that are actually installed — across 33 known signatures, with exact IDs, duplicates flagged, and the events each tag genuinely saw. Then it walks your whole funnel and shows you the coverage matrix.
>
> Free · Chrome · v2.0.0 · No account, no sign-up, nothing collected.
>
> [ **Download the extension (.zip)** ] · [ How to install it ↓ ]

#### Block P-2 — Pre-store honesty banner (render only while `status === 'pre-store'`)

> **Not in the Chrome Web Store yet — here is exactly what that means.**
> You can download and use Pixel Auditor today. Installing it uses Chrome's Developer mode and the **Load unpacked** button — about a minute, with simple steps below. It is not a one-click store install, and we won't call it one. When the Store listing is approved, this page gets a one-click **Add to Chrome** button in this same spot.

#### Block P-3 — What it does

> ## What it does
>
> Open any page, click **Audit this page**, and Pixel Auditor tells you what is really there:
>
> - **Found or missing** for every known tag, so coverage is visible at a glance
> - **The exact pixel and container IDs** installed — GA4 and Google Ads IDs reported separately, never lumped together
> - **The standard events observed on the page** — PageView, ViewContent, AddToCart, InitiateCheckout, AddPaymentInfo, Purchase, Lead, CompleteRegistration, Search — only the ones that genuinely fired
> - **Warnings that matter** — the same pixel installed twice (a common cause of double-counted conversions), or several different pixels on one channel
> - **Unidentified third-party scripts**, listed by hostname — loaded by the page but not in our signature library. We list them; we never guess what they are.
>
> One click copies the whole audit as a plain-text report you can send to your developer or your tracking specialist.

#### Block P-4 — Three signals

> ## How it knows — three signals, named on every result
>
> A pixel can hide: a tag manager can load it without leaving its usual global, or it can fire as a beacon with no script you would recognise. So Pixel Auditor combines three signals — **the page globals** a library sets, **the script URLs** it loads from, and **the requests in the page's own resource log** — and every result names the signals that proved each tag. You don't have to take its word for anything; the evidence is on the row.

#### Block P-5 — Funnel walk

> ## The funnel walk — coverage across the whole journey
>
> A single page is only one step. Type a domain, grant permission for **that domain only**, and walk the funnel like a buyer: home, product, cart, checkout. Every page is audited as it loads. At the end you get a **coverage matrix — platforms × funnel events** — showing exactly which platform saw your AddToCart, and which never saw your Purchase.
>
> A platform with no tick under Purchase is optimising blind at the exact step that matters. This matrix is how you find that out in minutes.
>
> Stopping the walk removes the recording scripts and the domain permission. Steps you did not visit are not audited — and the report says so.

#### Block P-6 — Install steps (pre-store)

> ## Install it now — about a minute, honestly labelled
>
> Pixel Auditor is not in the Chrome Web Store yet, so this is a manual install using Chrome's Developer mode. It is simple, it is free, and it is exactly these steps — nothing hidden:
>
> 1. **Download** the extension file: [ Download the extension (.zip) ] — v2.0.0
> 2. **Unzip it.** You get one folder. Keep it somewhere it can stay — Chrome loads the extension from this folder.
> 3. In Chrome, go to **chrome://extensions**
> 4. Turn on **Developer mode** (the toggle at the top right).
> 5. Click **Load unpacked**.
> 6. **Select the unzipped folder** — the one that contains `manifest.json`.
> 7. **Pin it** (click the puzzle-piece icon, then the pin next to SyncOps Pixel Auditor) so it sits on your toolbar.
>
> That's it — open any page and click **Audit this page**.
>
> **Good to know:** because the extension is loaded unpacked, Chrome may remind you that a Developer-mode extension is installed — that is normal for this install method. Updates are manual for now: when a new version is released, download the new file and repeat the steps. If you move or delete the unzipped folder, Chrome can no longer load the extension — download it again and repeat from step 3.

#### Block P-7 — What it cannot see (honesty section — full weight, mirrors the popup)

> ## What this audit can and cannot see
>
> This auditor sees **browser-side pixels** on the page — in a single-page audit, and on the pages you visit during a funnel walk.
>
> The server-side half — **Conversions API — cannot be seen from a browser.** It is verified inside each platform's own test tools. Any tool that claims to confirm your CAPI from a browser scan is guessing; this one tells you so on its face.
>
> It also cannot see pixels inside cross-origin iframes, or events that fire after you click Audit. Events listed are the ones observed during your visit or walk — steps you did not visit are not audited.

#### Block P-8 — Privacy summary (full policy at `/privacy/pixel-auditor`)

> ## Private by design
>
> Audits run only when you click. Funnel-walk recordings live in your browser's session storage, on your machine only, and disappear when you stop the walk or close the browser. No data is collected, nothing is sent anywhere, and there is nothing to sign up for.
>
> [ Read the full privacy policy → ] (`/privacy/pixel-auditor`)

#### Block P-9 — Deep Test bridge

> ## Found the browser side. What about the server side?
>
> If this audit shows pixels missing, duplicated, or blind at Purchase — or you simply need the Conversions API half verified properly — that is a Deep Test: a structured check of both halves of your tracking, browser and server, with the findings in writing.
>
> [ **Get the server-side half checked** ] → (existing Deep Test service page URL — the same destination the extension's own popup button uses)

#### Block P-10 — Live-state install copy (swap in when `status` flips to `live`; do not use before)

> ## Install it — one click from the Chrome Web Store
>
> [ **Add to Chrome** ] → (`storeUrl`)
>
> Prefer the manual route? The extension is also available as a direct download — installing it uses Developer mode → Load unpacked, with the steps below.
>
> [ Download the extension (.zip) ]

---

## 9. SEO / meta / JSON-LD notes

House rules that apply throughout: canonical/OG/sitemap discipline as on existing
service/tool pages; counts and claims in meta must match the page body and the data
file; no invented ratings, review counts, install counts, or user numbers anywhere —
including inside JSON-LD (no `aggregateRating`, no `interactionCount` — none exist).

### 9.1 Hub — `/extensions`

- **Title:** `Chrome Extensions — SyncOps Studio` (≤ 60 chars; adjust to house title pattern)
- **Meta description (paste-ready, ~155 chars):**
  > Free Chrome extensions from SyncOps Studio. Honest, local-first tools that show you what your tracking is actually doing — no data collected, ever.
- **Canonical:** `https://syncopsstudio.web.app/extensions`
- **OG:** title as above; description as above; image — a house-style 1200×630 card with the pulse mark and “SyncOps Extensions” (generate in house style at integration; do not hotlink the GitHub icon).
- **JSON-LD:** `CollectionPage` + `ItemList` generated **from the data array** (§2) — one `ListItem` per extension, `url` = `detailUrl`. Regenerate/derive at build; never hand-maintain a second list.

```json
{
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "name": "SyncOps Extensions",
  "url": "https://syncopsstudio.web.app/extensions",
  "mainEntity": {
    "@type": "ItemList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "SyncOps Pixel Auditor",
        "url": "https://syncopsstudio.web.app/tools/pixel-auditor"
      }
    ]
  }
}
```

### 9.2 Product page — `/tools/pixel-auditor` (upgrade the existing meta in place)

- **Title:** `SyncOps Pixel Auditor — Chrome Extension | SyncOps Studio` (trim to house pattern if needed; keep “Chrome Extension” — it is the search intent).
- **Meta description (paste-ready, ~158 chars):**
  > Free Chrome extension that audits 33 pixel & tag signatures on any page — IDs, duplicates, events — plus a funnel-walk coverage matrix. Collects no data.
- **Canonical:** unchanged — `https://syncopsstudio.web.app/tools/pixel-auditor`. Add the alias redirect (§1), never a second canonical.
- **JSON-LD:** `SoftwareApplication`, derived from the data record. Rules:
  - `operatingSystem`: “Chrome” (do not claim Windows/macOS generality as the platform — the extension runs in Chrome).
  - `applicationCategory`: “DeveloperApplication” (matches the store category, Developer Tools).
  - `offers.price`: `"0"`, `priceCurrency`: `"USD"` — it is free; that is a fact.
  - `softwareVersion`: from the data record (`2.0.0`) — never hard-code.
  - `downloadUrl`: the record's `downloadUrl` while pre-store; when live, the `storeUrl` may be added as the install URL per current schema guidance at that time.
  - **No** `aggregateRating` / `review` — there are none. Adding them later requires real Web Store ratings, quoted truthfully.

```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "SyncOps Pixel Auditor",
  "applicationCategory": "DeveloperApplication",
  "operatingSystem": "Chrome",
  "softwareVersion": "2.0.0",
  "description": "Audit every pixel & tag on a page — 33 signatures, duplicates & events, plus funnel-walk coverage. Honest about CAPI limits.",
  "downloadUrl": "https://github.com/iadeshchandra/syncops-pixel-auditor/releases/download/v2.0.0/syncops-pixel-auditor-v2.0.0.zip",
  "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
  "publisher": { "@type": "Organization", "name": "SyncOps Studio" }
}
```

- Add `BreadcrumbList`: Home → Tools → Pixel Auditor (matching the canonical home, not the hub; the hub links to the page, it does not re-parent it).

### 9.3 FAQ block (optional, recommended) — questions + honest answers

If an FAQ section is added, mirror it in `FAQPage` JSON-LD with **identical** wording.

1. **Is Pixel Auditor free?** — Yes. It is a free extension from SyncOps Studio, with no account and no sign-up.
2. **Why isn't it in the Chrome Web Store yet?** — The listing is being prepared for submission. Until it is approved, the extension is offered as a direct download with a manual Developer-mode install (about a minute, steps on this page). When the Store listing is live, a one-click Add to Chrome button will appear here.
3. **Does it collect my browsing data?** — No. Audits run locally in your browser; funnel-walk recordings stay in your browser's session storage and are deleted when the walk stops or the browser closes. Nothing is transmitted. Full details: the privacy policy (`/privacy/pixel-auditor`).
4. **Can it check my Conversions API (CAPI)?** — No — and no browser extension can. CAPI is server-side; it is verified inside each platform's own test tools. Pixel Auditor says so on its face, and the Deep Test exists for that half.
5. **Why does a pixel I installed show as “not found”?** — The three most common honest reasons: it loads inside a cross-origin iframe (invisible to the auditor), it fires only on an action or page you didn't visit during the audit/walk, or it is loaded in a form the signature library doesn't recognise yet — in which case it will usually appear under Unidentified third-party scripts.
6. **What is the funnel walk?** — A recording mode: grant permission for one domain, browse its funnel like a buyer, and get a matrix of which platforms observed which funnel events — so you can see, for example, a platform that never saw a Purchase.

### 9.4 Prerender / crawlability notes (for the integrator)

- Follow the site's existing body-prerender pattern for both routes so crawlers receive full body content, not the empty shell (the Soft-404 lesson). Verify with the same live-test method used for `/case-studies`.
- `/extensions` must be a real route in the prerender list + sitemap, not a client-only route.
- The coverage table (§4.4) and matrix (§4.5) must be server/prerender-visible HTML tables, not canvas/images.

---

## 10. `services.json` / `llms.txt` / `llms-full.txt` addition notes

Additive only. Do not restructure existing entries. Derive values from the data record (§2) so the feeds can never disagree with the pages.

### 10.1 `services.json`

The file today lists services. Extensions are products/tools, not services — so:

- **Preferred:** add a new top-level `extensions` array (alongside the services array), one object per extension record. This keeps the services count truthful (services.json currently = 14 services; do not inflate that count with the extension).

```json
"extensions": [
  {
    "name": "SyncOps Pixel Auditor",
    "slug": "pixel-auditor",
    "type": "chrome-extension",
    "version": "2.0.0",
    "price": "Free",
    "status": "pre-store",
    "url": "https://syncopsstudio.web.app/tools/pixel-auditor",
    "hub": "https://syncopsstudio.web.app/extensions",
    "downloadUrl": "https://github.com/iadeshchandra/syncops-pixel-auditor/releases/download/v2.0.0/syncops-pixel-auditor-v2.0.0.zip",
    "storeUrl": null,
    "privacyUrl": "https://syncopsstudio.web.app/privacy/pixel-auditor",
    "description": "Chrome extension that audits the browser pixels and tags on a page against 33 known signatures — found or missing, exact IDs, duplicate warnings, events observed — and records a funnel walk into a platforms × funnel-events coverage matrix. Runs locally; collects no data. Browser-side only: it cannot verify server-side Conversions API, and says so."
  }
]
```

- When the Store listing goes live: set `status: "live"` and `storeUrl` in the same edit as the data file (§2). One flip, everywhere.
- Also add the hub itself wherever the file enumerates site sections/pages, if it does so for `/tools` — mirror that treatment for `/extensions`.

### 10.2 `llms.txt` (summary file — add under the tools/products area)

```markdown
- [SyncOps Extensions](https://syncopsstudio.web.app/extensions): Free Chrome extensions from SyncOps Studio — local-first, no data collected.
- [SyncOps Pixel Auditor](https://syncopsstudio.web.app/tools/pixel-auditor): Free Chrome extension (v2.0.0) that audits 33 pixel/tag signatures on any page — IDs, duplicates, events — plus a funnel-walk coverage matrix. Pre-store: direct .zip download with manual Developer-mode (Load unpacked) install; not yet in the Chrome Web Store. Browser-side only — cannot verify Conversions API. Privacy: https://syncopsstudio.web.app/privacy/pixel-auditor
```

Note the deliberate wording: **“not yet in the Chrome Web Store” must be present in the llms entry while pre-store.** AI assistants quoting this file must not hallucinate a store listing. Remove that clause in the same edit that flips `status` to `live`.

### 10.3 `llms-full.txt`

Add a full section mirroring the product page's factual content: what it does (P-3), the 33-signature family table (§4.4), three signals (P-4), funnel walk (P-5), the honesty block (P-7) **in full** (do not truncate the CAPI limitation out of the full file — it is the fact AI readers most need), privacy summary (P-8), and the install reality (manual, pre-store) in one explicit paragraph. Link the hub, the canonical page, the download, and the privacy page.

### 10.4 Sitemap

- Add `/extensions` (priority in line with other index/tool pages).
- `/tools/pixel-auditor` is already in the sitemap — keep its entry; update `lastmod` on the upgrade push.
- Do **not** add `/extensions/pixel-auditor` to the sitemap (it is a redirect, §1).

---

## 11. Navigation & internal linking

- **Header:** the hub does not need a top-level nav item at launch (one extension). Add “Extensions” inside the existing **Tools mega-menu** as a section/link to `/extensions`, beside the Pixel Auditor tool entry. If/when a second extension ships, re-evaluate a top-level item.
- **Tools index / tools menu:** the existing Pixel Auditor entry stays, pointing at `/tools/pixel-auditor`.
- **Footer:** add “Extensions” under the tools/products column → `/extensions`.
- **Product page → hub:** one contextual link (“See all SyncOps extensions →”) in the product page footer area / privacy section, so hub↔product linking is two-way.
- **Privacy page:** no change required; optionally add a back-link to the product page if it lacks one (integrator's call, content-neutral).

---

## 12. Integration checklist & acceptance criteria

### 12.1 Integrator checklist

- [ ] Data file created with the Pixel Auditor record (§2.3); exact Release asset URL verified live before use.
- [ ] `/extensions` hub built from the data array (§3); status-chip + button rules (§2.4) implemented generically, not hard-coded for Pixel Auditor.
- [ ] `/tools/pixel-auditor` upgraded in place (§4.2 order); source scan + source-only label + launch-list behaviour preserved/repurposed per §6.4.
- [ ] 301 redirect `/extensions/pixel-auditor` → `/tools/pixel-auditor`.
- [ ] Install section implements the reserved store slot (§7) — renders nothing while `storeUrl` is null.
- [ ] Copy: Blocks H-1…H-4 and P-1…P-9 placed; P-2 banner present (pre-store); P-10 **not** used.
- [ ] Screenshots: gallery omitted until real 1280×800 captures exist (§5), then added with the specified alt text + captions.
- [ ] SEO: titles/meta/canonicals per §9; `SoftwareApplication` JSON-LD without ratings; hub `ItemList` derived from the data array; prerender verified for both routes.
- [ ] Feeds: `services.json` `extensions` array added (§10.1); `llms.txt` + `llms-full.txt` entries added with the pre-store clause (§10.2–10.3); sitemap updated (§10.4).
- [ ] Nav: Tools mega-menu + footer links (§11).
- [ ] Build gates as per house practice (typecheck, build, prerender route count, sitemap count) before any push; push only under the standing approval protocol; verify the live flip with a cache-busted read.

### 12.2 Acceptance criteria (all must be true on the live site)

1. `/extensions` renders one card (Pixel Auditor) with chip text “Available now — manual install (about a minute)”, version `v2.0.0`, a Download button, a Details link to `/tools/pixel-auditor`, and a Privacy link to `/privacy/pixel-auditor`. **No “Add to Chrome” text anywhere on either page.**
2. The product page's download button serves/opens the **identical ZIP** as the GitHub Release v2.0.0 asset (same filename; if mirrored, same SHA-256).
3. Install steps on the live page match Block P-6 in substance, including the Developer-mode, keep-the-folder, and manual-updates notes.
4. The honesty section (P-7) is present at full section weight; the words “Conversions API — cannot be seen from a browser” (or the block's exact equivalent) appear on the page.
5. Coverage on the page reads 33 signatures / 6 families with the §4.4 breakdown, and GTM is described as infrastructure, not counted.
6. `/extensions/pixel-auditor` returns a 301 to `/tools/pixel-auditor`; it is absent from the sitemap.
7. `services.json` parses, contains the `extensions` array with `status: "pre-store"` and `storeUrl: null`; `llms.txt` entry contains the “not yet in the Chrome Web Store” clause.
8. No ratings, review counts, install counts, or testimonials for the extension appear anywhere (none exist yet).
9. Simulating the store flip (set `status: 'live'` + a test `storeUrl` in a local build) makes the Add to Chrome button appear in the reserved slot on both hub card and product page with **no other code change** — then revert the test values before pushing.

### 12.3 Open items / dependencies (not blockers for the build, blockers for specific sections)

| Item | Owner | Blocks |
|---|---|---|
| GitHub repo + Release v2.0.0 live, asset URL + filename confirmed | Pixel Auditor chat (parallel workstream) | Download button (§6), `downloadUrl` values (§2.3, §9.2, §10.1) — build everything else with the field ready to fill |
| Real 1280×800 screenshots 1–7 | Owner's Chrome, after his load test | Screenshot gallery (§5) only |
| Chrome Web Store developer registration ($5) + submission | Owner-hand only | Nothing in this spec — the `live` flip (§7) happens after approval |
| Launch-list announcement wording (§6.4) | SyncOps Studio chat + owner | The list email, not the pages |

---

## Appendix A — Source traceability (where every fact in this spec came from)

| Fact | Source |
|---|---|
| Name, version 2.0.0, MV3, description, permissions, optional host permissions | `manifest.json` |
| 33 signatures, family lists, three-signal detection, unidentified-by-hostname, funnel walk + matrix, privacy model (session storage, no network calls) | `README.md`, `store/STORE-LISTING.md` |
| Long description, per-tag reporting, 9 standard events, permission justifications, 7-shot screenshot plan, $5 owner-hand registration | `store/STORE-LISTING.md` |
| Popup section order, “What this audit can and cannot see”, Deep Test CTA (“Get the server-side half checked”), tagline “See which ad pixels are really on this page”, footer line “you hire the architect, not a server” | `popup.html` |
| Existing live routes `/tools/pixel-auditor` + `/privacy/pixel-auditor`, launch-list source `pixel-auditor-launch`, source-scan label/scope | Prior live build (2026-12-02, commit `44dc95c`) as briefed for this handoff |
| GitHub repo name `iadeshchandra/syncops-pixel-auditor`, tag `v2.0.0` | Briefed release plan for this handoff — **integrator must verify the live asset URL at integration time (§2.3)** |

*End of spec.*
