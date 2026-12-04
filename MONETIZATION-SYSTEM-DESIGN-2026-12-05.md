# Monetization Control System — design v2 (owner correction 5 Dec 2026)

**Owner's ruling: NO hardcoded pro system. Plans, prices and feature control are
defined by the owner in the console — all of it, as he wants. The extension
carries no plan names, no tier ladder, no baked-in candidates.**

## Sovereignty split
- **Console (site) is the only source of truth**: plan names, prices, currencies,
  periods, which features each plan includes, the default plan, enforcement
  on/off, and every license key (issue / revoke / extend / lookup).
- **Extension knows only feature IDs.** Each feature has a stable ID. The
  extension ships with NO plan data. Its entitlement reader resolves a feature
  in this order: (1) local license entitlement, (2) the console config
  (cached; fetched only as described below), (3) **default ON** — with no
  config and no license, everything works. Fail-open is absolute: no config,
  no network, no key can ever lock the free product.

## How the extension learns the console's config
- The site serves the record as a small public JSON (plans + feature matrix +
  enforcement + default plan) at a fixed URL on syncopsstudio.web.app,
  generated from the console record.
- The extension fetches it ONLY when a *gated* feature is used and the cache
  is missing/stale, or when the user opens the Plans/License area or activates
  a key. Free features never trigger a fetch. The fetch is a plain GET of a
  public file — it sends no user, page, or audit data.
- Today's shipped state: no plan exists, enforcement off → the reader never
  fetches, everything is on. The fetch + license modules activate only when
  the owner creates plans and flips enforcement in the console.
- When that day comes it needs: one host permission (syncopsstudio.web.app
  only), privacy-policy + store-declaration updates (checklist in the
  submission pack). The AUDIT itself remains zero-network forever.

## The buyer's full journey
1. **Discover** — plans appear (a) on the extension's site page (a pricing
   section renders only when the owner publishes plans in the record) and
   (b) in the extension panel's Plans area, which reads the live console
   config: his names, his prices, his feature lists.
2. **Buy** — Buy button → checkout on our site at the console-set price
   (payment provider/link the owner configures; money goes to his account).
3. **Key issued** — after payment the system issues a license key: shown on
   the success page and emailed. The owner sees every key in the console
   (buyer, plan, status, expiry) and can create/revoke keys by hand.
4. **Activate** — user pastes the key in the extension's License area. The
   extension sends ONLY the key (+ extension ID) to our verify endpoint —
   never page or audit data — and stores the returned entitlement locally.
   Gated features unlock instantly.
5. **Live with it** — entitlement carries the plan's expiry. The extension
   re-validates at most weekly and when a gated feature is used, with a
   grace period so nobody is cut off mid-work. On lapse, gated features show
   "plan expired — renew" linking to the site; free features never change.
6. **Owner control after sale** — revoke (refund/chargeback), extend, or move
   a key between plans from the console; the next validation applies it.

## Extension-side build (this chat)
- features.js REWORKED: registry = current feature IDs only (no plans, no
  ladder, no candidates); `SyncOpsFeatures.has(id)` consults entitlement →
  config cache → default-true. Config/entitlement are plain local objects,
  empty today. No fetch code ships until the owner creates plans.
- The three v3.2.0 guards stay (they call has() and cannot trigger today).

## Console-side build (SyncOps chat)
- Monetization section per extension record: plans CRUD (fully owner-defined),
  feature matrix (feature IDs listed from the extension registry file),
  default-plan picker, enforcement switch (default OFF), publish-plans toggle
  for the site page.
- Licenses manager: list/search keys, buyer email, plan, status, expiry;
  issue and revoke by hand.
- Public config JSON endpoint generated from the record.
- Site page pricing section rendered only when plans are published.
