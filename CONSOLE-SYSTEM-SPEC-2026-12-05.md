# Console Monetization & Licensing System — FULL SPEC (5 Dec 2026)
For the SyncOps console. Serves Pixel Auditor today and EVERY future extension.
Design v2 (console-sovereign) governs: MONETIZATION-SYSTEM-DESIGN-2026-12-05.md.

## 0. Separation law (owner, 5 Dec)
This system is **fully separate from services data**: its own Firestore
collections, its own console area, its own reports. It never reads or writes
orders, leads, quotes or client records. A services customer and a license
buyer are different universes unless the owner links them by hand.

## 1. Data model (new collections, prefix `ext_`)
- `ext_plans/{extensionSlug}` — doc per extension: `plans: [{id, name, price,
  currency, period: once|monthly|yearly, checkoutUrl, active}]`,
  `defaultPlanId`, `enforcement: bool`, `plansPublished: bool`,
  `featureMatrix: { <planId>: [featureIds] }`.
- `ext_features/{extensionSlug}` — the feature registry mirrored from the
  extension package: `[{id, label}]` + `registryVersion`. The console NEVER
  invents feature IDs; they arrive from each extension's shipped registry
  (owner pastes/uploads the registry JSON when releasing a version, or it is
  read from the extension's repo file — manual paste is fine for v1).
- `ext_licenses/{keyHash}` — one doc per license: `keyHash` (SHA-256 of the
  key — **raw keys are never stored**; the raw key is shown exactly once, at
  issue), `keyPrefix` (first 6 chars, for display/search), `extensionSlug`,
  `planId`, `buyerEmail`, `status: active|revoked|expired`, `issuedAt`,
  `expiresAt` (null = lifetime), `source: sale|manual`, `lastVerifiedAt`,
  `verifyCount`, `notes`.
- `ext_events/{auto}` — append-only audit log: issue, revoke, extend,
  verify-fail spikes, config publish. Owner-only read.
- Public config (generated, cached): `/api/ext-config/{slug}.json` →
  `{ enforcement, defaultPlan, plans: { <name>: { features: [ids] } },
  version }` — built from ext_plans + matrix on every console save.
  **No prices in the extension config** (prices live on site/checkout only).

## 2. Console UI (owner-only; a top-level "Extensions" area, new "Monetization" view)
1. **Extension picker** — every extension record; all screens below are
   per-extension, so future extensions plug in with zero new code.
2. **Plans tab** — CRUD rows: name (owner's words), price, currency, period,
   checkout URL, active toggle. Publish toggle renders the pricing section
   on that extension's site page.
3. **Features tab** — the registry list (read-only IDs+labels, from the
   package) × plans matrix checkboxes; default-plan picker; enforcement
   switch (default OFF) with the standing note: "While off, everything is
   free for everyone."
4. **Licenses tab** — table + search (email, key prefix): buyer, plan,
   status, issued, expiry, last verified. Actions: **Issue key** (plan +
   email → key generated, shown once with copy button, hash stored),
   **Revoke**, **Extend** (+30d / +1y / lifetime), notes.
5. **Reports tab** — per extension AND all-extensions combined:
   licenses issued (period), active / expired / revoked counts, revenue by
   plan (from plan price × sales-source licenses — labelled an estimate
   unless a payment webhook later confirms), expiries in next 30 days,
   verification activity, top plans. Export CSV. **No services data appears
   here, ever.**
6. **Config tab** — the live public config JSON (read-only preview) + the
   URL + "last published" stamp, republished automatically on any save in
   tabs 2–3.

## 3. Endpoints (site backend / Cloudflare relay pattern already in use)
- `GET /api/ext-config/{slug}.json` — public, cacheable, no user data.
- `POST /api/ext-verify` — body `{ slug, key }` → finds `ext_licenses` by
  SHA-256(key): `{ ok, plan, expiresAt }` or `{ ok:false, reason }`.
  Rate-limited; logs failures to ext_events; updates lastVerifiedAt +
  verifyCount on success. **The request carries no page/audit/user data —
  the extension sends the key and slug only.**
- Checkout completion → license issue: v1 = manual (owner issues from the
  success screen / payment notification); v2 (later, optional) = payment
  provider webhook auto-issues + emails the key.

## 4. Extension contract (already shipped in v3.2.0 for Pixel Auditor)
Feature IDs only; entitlement reader resolves license → console config →
default ON (fail-open). Fetch of config/verify happens only when a gated
feature is used or a key is activated — future work, activated per extension
when the owner first flips its enforcement. Every future extension ships
the same features.js pattern with its own registry.

## 5. Security & hygiene
- Keys: 24+ char random, shown once, stored as SHA-256 hash only.
- Console screens owner-auth only; ext_events audit trail on every mutation.
- Verify endpoint: rate limit + generic failure reasons (never reveal
  whether a key exists).
- Privacy: buyer email lives only in ext_licenses (this system), never
  copied into leads/orders.

## 6. Build order
1. Collections + Plans/Features tabs + config generation (Pixel Auditor).
2. Licenses tab (manual issue/revoke/extend) + verify endpoint.
3. Reports tab (per-extension + combined, CSV).
4. Site pricing section per extension (renders when plansPublished).
5. Generalization proof: screens driven entirely by the extension picker —
   a second extension needs only its record + registry paste.
