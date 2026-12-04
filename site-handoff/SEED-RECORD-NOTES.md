# Pixel Auditor — Seed Record: Integrator Notes

**Companion to:** `pixel-auditor-seed-record.json` (same folder)
**For:** SyncOps Studio chat (site owner / integrator) — pour the JSON straight into the
console's `extensions` record for Pixel Auditor. **Content + data only — not a site push.**
**Sources (no copy was invented for the seed):** `PIXEL-AUDITOR-PAGE-CONTENT-PACK-V2.md`
(all page copy, blocks V2-1…V2-17), `store/STORE-LISTING.md` (store mirror),
`manifest.json` (name, version 2.0.0, description, permissions), and the v1 spec §9.3
(the 6-question FAQ the v2 pack carries forward).

---

## 1. How the seed maps to the five-block record (+ mirror)

| Seed block | Console block | What it holds |
|---|---|---|
| `identity` | Identity | slug, name, tagline, short description, icon ref, version, browsers, price label, category. The hub card and page hero read from here. |
| `visibility` | Visibility | The owner's own controls: `visible` (bool), `archived` (bool), `order` (number), plus `featured`. Nothing else in the record should duplicate these — hide/archive/reorder touches this block only. |
| `distribution` | Distribution | The install switch and its state: `store_status` (`pre-store` / `in-review` / `live`), `store_url`, `current_version`, `zip_url`, `github_repo_url`, download label, store chip text — **and the `changelog` array (see §3)**. The four HQ switch fields live here and nowhere else; hub, page and feeds all read them from here. |
| `pageContent` | Page content | Everything the single page at `/extensions/pixel-auditor` renders, in HQ's section order: hero, 5 install steps, 3 use steps + funnel-walk text, update note, remove line, exactly 3 troubleshooting entries, honesty (limits + privacy), order door, and the 11-entry screenshots array. |
| `seo` | SEO | Title, meta description, canonical (`/extensions/pixel-auditor`), JSON-LD derivation notes, and the 6-question FAQ (mirror into `FAQPage` JSON-LD with identical wording if the FAQ renders). |
| `storeListingMirror` | Store-listing mirror (6th block) | A field-for-field mirror of `store/STORE-LISTING.md`: listing name, short + long description, category (+ fallback), audience, privacy declarations, and per-permission justifications. Its one job is drift control — the console record and the eventual Chrome Web Store submission are edited from the same text. If the store listing copy ever changes, change it here and in `STORE-LISTING.md` in the same sitting. |

Field-name note: the seed uses snake_case for the four console switch fields
(`store_status`, `store_url`, `current_version`, `zip_url`) exactly as HQ named them;
the integrator maps the rest onto the console schema as built. These four are the
source of truth for install state — one edit flips every surface (page, hub card,
`services.json`, `llms.txt`).

## 2. The version-publish flow (how a new version ships)

1. **Extension chat ships the release** (Pixel Auditor chat's side, unchanged):
   build → 128 checks → GitHub Release for the new version, with the canonical ZIP
   (`manifest.json` at the ZIP root) as the release asset. The GitHub Release and the
   website download are always the **same file**.
2. **One console save** (owner, or a prepared brief item): in the Extensions tab,
   update three things in `distribution` in a single save —
   `current_version` → the new version, `zip_url` → the **verified live** Release
   asset URL, and append one `changelog` entry (`{version, date, notes}`).
   Also bump `identity.version` in the same save so hero/hub/JSON-LD agree.
3. **Nothing else changes.** No page edit, no code push for the version itself:
   hero, install, update section, hub card, JSON-LD (`softwareVersion`,
   `downloadUrl`) and the feeds all derive from these fields.
4. The store flip is the same shape, later: when the Web Store listing is approved,
   one save sets `store_status: "live"` + `store_url` — the page then leads with
   Add to Chrome and demotes the ZIP to the secondary "beta / direct" route
   (pre-written variants are in content pack v2 §6.3/§6.4). While `store_status`
   is not `live`, the words "Add to Chrome" appear nowhere, and the store route
   shows the non-clickable chip from `distribution.store_chip_text`.

## 3. Changelog proposal — it lives in `distribution`

**Decision: `changelog: [{version, date, notes}]` sits inside `distribution`,**
seeded with one entry for 2.0.0 (its `date` is null until the Release ships — §4).

Why distribution and not identity:

- **A version publish is a distribution event.** The changelog entry is written in
  the exact same console save as `current_version` and `zip_url` (§2) — keeping all
  three in one block means the publish is one block, one save, no cross-block
  hunting, and no way to bump the version and forget the entry.
- **Identity should stay slow-moving.** Name, slug, icon and category change almost
  never; a per-release append-only log would turn the identity block into the
  most-edited block in the record for no benefit.
- **Consumers line up:** the Update section, the updates-list email and the release
  notes all read distribution state; the changelog travels with the fields it
  explains.

## 4. Null-pending fields — who fills them, and when

| Field | Value today | Filled by | When |
|---|---|---|---|
| `distribution.zip_url` | `null` (+ `zip_url_note`) | Integrator, from the Pixel Auditor chat's live Release | At integration, **after** the GitHub Release v2.0.0 asset is verified live — copy the exact asset URL verbatim; never construct it. The download button must not ship before this is set. |
| `distribution.github_repo_url` | `null` (+ `github_repo_url_note`) | Integrator | When the repo is live and its public URL is verified. Expected `https://github.com/iadeshchandra/syncops-pixel-auditor` — verify, don't assume. Blocks only the page's "Read the code yourself" GitHub link. |
| `distribution.store_url` | `null` (+ `store_url_note`) | Owner / integrator | Only when the Chrome Web Store listing is actually public — in the same save that flips `store_status` to `"live"`. Owner-hand gates before it: his in-Chrome load test, his $5 one-time developer registration, submission and Google's review. |
| `distribution.changelog[0].date` | `null` | Owner / brief item | In the version-publish save (§2), with the real GitHub Release date. |
| `pageContent.screenshots[*]` (11 entries) | All present as metadata; every entry `status: "pending-owner-chrome-capture"`, no image URLs | Owner's Chrome → integrator uploads | After the owner's load test: real 1280×800 captures only (WebP for the page, PNG masters kept for the store). Sections ship **without** any shot that doesn't exist yet — no placeholders, no fabricated images. Flip each entry's status as its real capture lands. |

Everything else in the seed is final copy, traceable to the sources named above.
Two things are deliberately **not** in the record: ratings/review/install counts
(none exist — never invent them, including in JSON-LD), and any live store URL
while `store_status` is `pre-store`.

*End of notes.*
