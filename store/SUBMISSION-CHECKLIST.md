# Submission checklist — SyncOps Pixel Auditor (Chrome Web Store)

The final gate list, in the order the owner meets each item at submission.
Statuses: **ready** (text/asset exists in this pack or the package) ·
**pending-owner** (needs the owner's hands, account, or Chrome sitting) ·
**pending-site** (needs a change on syncopsstudio.web.app, owned by the
SyncOps chat). Nothing here has been submitted.

Source texts: `store/STORE-LISTING.md` (all listing copy, numbered to match)
and `store/PRIVACY-POLICY-REQUIRED-TEXT.md` (policy + Limited Use text).

---

## Gate 0 — before the dashboard (the build must be final first)

| # | Item | Status |
|---|---|---|
| 0.1 | v3.1.1 code pack shipped: event-parameter **values stripped before history storage/export** (the privacy policy §1 and listing §7 both promise this — submission must not precede the fix) | ⏳ pending-owner (ships in the approved v3.1.1 pack; the load-test sitting uses this same build) |
| 0.2 | Manifest `description` set to the listing Summary (STORE-LISTING §2) — v3.1.0 manifest still carries v2 text | ⏳ pending-owner (part of the v3.1.1 pack) |
| 0.3 | Health-score deductions re-scoped (audit P0 #5) so the listing's fairness claims hold | ⏳ pending-owner (part of the v3.1.1 pack) |
| 0.4 | Extension ZIP built from the final v3.1.1 folder, manifest.json at the ZIP root | ⏳ pending-owner |

## Gate 1 — developer account

| # | Item | Status |
|---|---|---|
| 1.1 | Chrome Web Store developer registration on the owner's Google account — **$5 one-time fee, paid by the owner on Google's page** | ⏳ pending-owner |
| 1.2 | Developer account name / publisher identity set to the studio identity | ⏳ pending-owner |

## Gate 2 — site prerequisites (must be live before the dashboard will pass review)

| # | Item | Status |
|---|---|---|
| 2.1 | Privacy policy page updated to the v3.x text (PRIVACY-POLICY-REQUIRED-TEXT §1) at https://syncopsstudio.web.app/privacy/pixel-auditor | ⏳ pending-site |
| 2.2 | Verbatim Limited Use statement hosted on the studio site (PRIVACY-POLICY-REQUIRED-TEXT §3 — the sentence must not be edited) | ⏳ pending-site |
| 2.3 | Support/contact route reachable from https://syncopsstudio.web.app (the listing's support line points there) | ⏳ pending-site (verify at hosting time) |

## Gate 3 — Store listing tab (copy is paste-ready in STORE-LISTING.md)

| # | Dashboard field | Source | Status |
|---|---|---|---|
| 3.1 | Title — "Pixel Checker & Tag Auditor — SyncOps Pixel Auditor: Events & Consent" (69/75 chars) | §1 | ✅ ready |
| 3.2 | Summary (131/132 chars) | §2 | ✅ ready |
| 3.3 | Detailed description (single-purpose framing, anti-spam verified) | §3 + verification note | ✅ ready |
| 3.4 | Category — Developer Tools | §4 | ✅ ready |
| 3.5 | Language — English | §4 | ✅ ready |
| 3.6 | Store icon 128 px | package `icons/icon128.png` | ✅ ready |
| 3.7 | Screenshot S1 — audit results with blocked state, 1280×800, annotated | §8 | ⏳ pending-owner (Chrome sitting) |
| 3.8 | Screenshot S2 — payload validator, 1280×800 | §8 | ⏳ pending-owner |
| 3.9 | Screenshot S3 — consent decode / reject-all result, 1280×800 | §8 | ⏳ pending-owner |
| 3.10 | Screenshot S4 — profiler in the side panel, 1280×800 | §8 | ⏳ pending-owner |
| 3.11 | Screenshot S5 — white-label client report, 1280×800 | §8 | ⏳ pending-owner |
| 3.12 | Small promo tile 440×280 | §8 (T1) | ⏳ pending-owner (create from `icons/` stock) |
| 3.13 | Marquee promo tile 1400×560 | §8 (M1) | ⏳ pending-owner |
| 3.14 | Demo video URL (optional) | §8 (V1) | ⏳ pending-owner (optional — may be added after launch) |
| 3.15 | Official website URL — https://syncopsstudio.web.app | §3 footer | ✅ ready |
| 3.16 | Support URL — https://syncopsstudio.web.app | §3 footer | ✅ ready (depends on 2.3) |

## Gate 4 — Privacy practices tab

| # | Dashboard field | Source | Status |
|---|---|---|---|
| 4.1 | Privacy policy URL — https://syncopsstudio.web.app/privacy/pixel-auditor | STORE-LISTING §7 | ⏳ pending-site (URL exists; v3.x text = item 2.1) |
| 4.2 | Single-purpose statement (891/1,000 chars, exact text) | §5 | ✅ ready |
| 4.3 | Data type declaration — Website content: Yes (read locally) | §7 table | ✅ ready (owner ticks it) |
| 4.4 | Data type declaration — Web history: Yes (audited page URL, local only) | §7 table | ✅ ready |
| 4.5 | Data type declaration — User activity: Yes (watch event names only, session) | §7 table | ✅ ready |
| 4.6 | All other data types: No | §7 table | ✅ ready |
| 4.7 | Certification 1 — do not sell user data to third parties | §7 | ✅ ready (owner certifies) |
| 4.8 | Certification 2 — no use/transfer for purposes unrelated to the single purpose | §7 | ✅ ready |
| 4.9 | Certification 3 — no use/transfer for creditworthiness or lending | §7 | ✅ ready |
| 4.10 | Transfer statement — nothing is transferred anywhere | §7 | ✅ ready |
| 4.11 | Permission justification — `activeTab` | §6 table | ✅ ready |
| 4.12 | Permission justification — `scripting` | §6 table | ✅ ready |
| 4.13 | Permission justification — `storage` | §6 table | ✅ ready |
| 4.14 | Permission justification — `sidePanel` (never auto-opens) | §6 table | ✅ ready |
| 4.15 | Permission justification — `contextMenus` | §6 table | ✅ ready |
| 4.16 | Permission justification — optional host permissions (walk domain + www/apex twin, removed on stop) | §6 table | ✅ ready |
| 4.17 | Remote code declaration — none; all code and definitions ship in the package | §6 closing note | ✅ ready |

## Gate 5 — distribution & submit

| # | Item | Status |
|---|---|---|
| 5.1 | Visibility: Public; regions: all available | ⏳ pending-owner (dashboard choice at submission) |
| 5.2 | Final read-through of the rendered listing against STORE-LISTING.md (title, summary, description, no stray claims) | ⏳ pending-owner |
| 5.3 | Confirm the listing makes no claim the build doesn't keep — in particular: no "rate us after export" (v3.2, STORE-LISTING §9), no catalogue lists, no accuracy percentages | ⏳ pending-owner |
| 5.4 | Submit for review | ⏳ pending-owner |
| 5.5 | After approval: reply-to-reviews discipline starts — every review answered within 48 hours, never gated or incentivized (§9) | ⏳ pending-owner (standing, post-launch) |

---

**Gate summary:** all listing copy, declarations and justifications are
**ready**. Submission is blocked, in order, by: the v3.1.1 build gates
(Gate 0, owner-approved pack), the two site items (Gate 2, SyncOps chat),
the $5 registration (Gate 1), and the owner's screenshot/asset sitting
(Gate 3). When those four are done, Gates 3–5 are a single dashboard
sitting with this checklist open beside it.
