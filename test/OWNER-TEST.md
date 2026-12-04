# SyncOps Pixel Auditor — owner test

This is the part of the build only you can do: loading the extension into
your own Chrome. Everything else is already machine-checked (128 automated
checks). Total time: about 10 minutes — Part 1 (single-page audits, from v1)
plus Part 2 (the new funnel walk). Nothing costs anything and nothing is
published.

## Part 1 — Single-page audits

### Step 1 — Load the extension (unpacked)

1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the folder:
   `syncops-pixel-auditor` (the folder that contains `manifest.json`).
4. The **SyncOps Pixel Auditor** card appears with the green pulse icon —
   it should read **version 2.0.0**. Pin it to the toolbar (puzzle-piece
   icon → pin).

### Step 2 — Let it read the local test pages

On the extension's card, click **Details** and turn on
**Allow access to file URLs**. (Without this, Chrome blocks any extension from
touching `file://` pages — the test pages below are local files.)

### Step 3 — Test page 1: every channel + a deliberate mistake

Open `test/fixture.html` from the extension folder in Chrome, click the
**SyncOps Pixel Auditor** toolbar icon, then **Audit this page**.

You should see:

- **"7 of 7 channels found on this page"** — and next to it, in small mono
  type, **"7 of 33 known tags overall"** (new in v2).
- **Meta** in the Found list with pixel ID `111111111111111`, events
  PageView / ViewContent / AddToCart — and an **amber warning**:
  *"Pixel 111111111111111 is installed twice — a common cause of
  double-counted conversions."* (This mistake is built into the test page on
  purpose — the warning is the proof it works.)
- Each found row now carries small **signal chips** — `global`, `script`,
  `network` — lit green for the signals that proved the tag is there.
- **Google Ads & GA4** with GA4 `G-FAKE12345` and Google Ads `AW-FAKE67890`
  shown separately, events PageView / Purchase.
- **TikTok** `CTIKTOKFAKE123`, **Pinterest** `1234567890123`,
  **Snapchat** `00000000-1111-2222-3333-444444444444`,
  **Reddit** `t2_fake_reddit`, **Bing UET** `87654321` — all Found, each with
  its events.
- The grey dashed row: **Google Tag Manager: GTM-FAKE123 · dataLayer present**.
- An **"Unidentified third-party scripts"** section listing
  `example.invalid` — the test page's fake script host. The auditor lists
  the host and never guesses what it is. (New in v2.)
- Click **Copy audit report** and paste anywhere — you should get the full
  plain-text summary ending with the honesty line and the studio URL.

All IDs on this page are fake stubs. Nothing real loads and nothing is sent
anywhere.

### Step 4 — Test page 2: almost nothing installed

Open `test/fixture-ga4-gtm.html`, click the icon, **Audit this page**.

You should see **"1 of 7 channels found"** — only Google (GA4 `G-ONLYGA4`) in
Found; Meta, TikTok, Pinterest, Snapchat, Reddit and Bing UET in **Not found**;
GTM row shows `GTM-ONLYGTM`.

### Step 5 — Test page 3 (new in v2): beacons only, no page globals

Open `test/fixture-network.html`, click the icon, **Audit this page**.

This page has **no Meta, TikTok, Bing or Google globals at all** — those
pixels exist only as fired beacons in the page's resource log. You should
see:

- **4 of 7 channels found** (Meta, Google Ads & GA4, TikTok, Bing UET) —
  each with only the **`network`** signal chip lit. Meta shows pixel ID
  `999888777`, read straight out of its beacon URL. Bing UET is honestly
  shown **without** an ID (its beacon carries one in a shape we don't read).
- **Also found on this page:** X (Twitter) `tw-abc123`, LinkedIn Insight
  `1234567`, Matomo (site ID `7`, events PageView / Purchase), Klaviyo
  (events ViewContent / Purchase), Microsoft Clarity `abc123def`, Hotjar
  `424242`, OneTrust, Usercentrics, Tawk.to — grouped by category.
- **Unidentified third-party scripts:** `cdn.unknown-widget.example`.

### Step 6 — Your real site

Open **https://syncopsstudio.web.app**, click the icon, **Audit this page**.

You should see the studio's own GA4 (`G-18YDQMQDMM`) and GTM container
(`GTM-KB3LJS5Z`) reported as found, and the ad-platform pixels as not found —
the site itself runs no ad pixels, so that is the honest expected result.
Then try any store you have worked on: the channels you installed there
should appear with their real IDs.

## Part 2 — The funnel walk (new in v2)

The walk records every page you visit on ONE domain and finishes with a
platforms × events coverage matrix. It needs a real http(s) domain — the
local test files above can't be walked.

### Step 7 — Walk your own site (3 pages)

1. Click the **SyncOps Pixel Auditor** toolbar icon (any tab).
2. In the **Funnel walk** box, type `syncopsstudio.web.app` and click
   **Start funnel walk**.
3. Chrome asks for permission for that domain — **Allow**. (This is the
   per-domain permission: it covers only this domain and its `www` twin,
   and it is removed when the walk stops. There is no standing access to
   any other site.)
4. A new tab opens on the studio site. In that tab, visit **3 pages**:
   the home page, then any services page, then any tools page — clicking
   around normally.
5. Reopen the popup (toolbar icon, any tab). It should show
   **"Recording on syncopsstudio.web.app — 3 pages captured"** with the
   three URLs listed.
6. Click **Stop & build report**.

You should see:

- **"Funnel walk — coverage matrix"** with **one row: Google Ads & GA4**.
  Expect a **✓ under PV (PageView)** — GA4 fires a page view on every page.
  Every other cell should be **—**: the studio site has no cart, checkout
  or purchase, so those empty cells are the honest truth, not a failure.
  (If even PV shows —, that means the site's page_view fires inside the
  tag manager without leaving a readable dataLayer entry on that page —
  also an honest result, and worth telling me about.)
- **Pages visited** listing the 3 URLs, each with "Google Ads & GA4" found.
- A line confirming the walk stopped and **the permission was removed**.
  To double-check: go back to the studio site and browse — nothing is
  recording any more, and reopening the popup shows the walk form again,
  not a recording state.
- **Copy audit report** (in the walk report) pastes the whole walk —
  pages, the matrix as an aligned text table, and the honesty lines.

### Step 8 — Walk a real store funnel (when you next have a client store open)

With the store owner's OK (it is their site in your browser — nothing is
sent anywhere), start a walk on the store's domain and click through like a
buyer: **home → a product → add to cart → checkout** (stop before paying).
Then **Stop & build report**. The matrix now shows one row per platform
found, with a ✓ for each funnel event that platform genuinely saw. The
classic finding this exists for: **a platform whose row has no ✓ under PU
(Purchase)** — it is optimising blind at the exact step that matters. That
screenshot is the Deep Test conversation, in one picture.

## If something looks wrong

- **"This page can't be audited"** on a normal site: reload the tab once and
  try again; on local files, check Step 2's toggle.
- **A pixel you know is installed shows as missing:** it may load inside an
  iframe (for example inside an embedded checkout or a third-party widget) —
  the auditor says on its face that cross-origin iframes are invisible to it.
  Note the site and tell me; that's a detection note for the next version,
  not a failure of your install.
- **The walk captured a page twice or missed one:** a page you reloaded is
  replaced, not duplicated — that's by design. A page only counts once it
  has fully loaded in the walk tab; if you clicked through very fast, one
  may be missing. Walk it again — the permission is re-asked each time.
- **You closed the walk tab:** reopening the popup still shows the
  recording state and the pages captured so far; stop the walk from there.
  (Recording only ever happens in the tab the walk opened, on the domain
  you approved.)
