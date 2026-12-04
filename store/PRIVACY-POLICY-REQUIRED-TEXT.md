# Privacy policy — required text for the live page (v3.x)

**Purpose of this file.** The live policy page at
https://syncopsstudio.web.app/privacy/pixel-auditor was written for v2. The
audit (`AUDIT-V3.1-2026-12-04.md` §3.1) found that v3.x added data
behaviours the policy must describe before store submission: local audit
history, the live event watcher, the side panel, re-check reminders,
white-label branding, and history export/import. §1 below is the exact
updated policy content the page must carry. §2 lists the behaviours it
discloses, as a cross-check. §3 is the separate verbatim Limited Use
statement the Chrome Web Store dashboard requires on the developer's
website — **for site hosting via the SyncOps chat** (this chat writes the
text; it does not change the site).

Wording law (from the round-2 policy research): under the Chrome Web Store
User Data Policy, reading page content locally **is** handling user data,
even when nothing is transmitted. The policy therefore says "reads locally,
transmits nothing" — it never claims the extension "handles no data" or
"collects nothing" in absolute terms, because those phrases contradict the
permissions and are a removal risk.

---

## §1. The policy page text (paste-ready)

> # Privacy Policy — SyncOps Pixel Auditor
>
> Last updated: [date of publication]
>
> SyncOps Pixel Auditor is a Chrome extension built by SyncOps Studio. It
> audits the tracking tags on a web page at the user's request. This policy
> explains exactly what the extension reads, what it stores, and what it
> never does.
>
> ## What the extension reads
>
> When you click "Audit this page", the extension reads the page you are
> viewing — its scripts, the page globals its libraries set, and the
> entries in the page's own resource log — to identify which tracking tags
> are installed and which events they fired. During a funnel walk, it
> reads each page you visit on the one domain you authorised, in the same
> way. During a live watch, it observes the names of tracking events fired
> as you interact with the page. The extension also reads cookie **names**
> (never cookie values) on an audited page, because some technologies are
> identifiable only by the cookies they set.
>
> All of this reading happens **locally, in your browser, at the moment
> you ask for it**. The extension reads no page you have not asked it to
> audit.
>
> ## What the extension stores — on your device only
>
> - **Audit history.** If you run audits, the results — the page URL, the
>   tags and IDs found, the events observed, and the checks' outcomes —
>   are stored in your browser's local storage so you can compare audits
>   over time. **Event parameter values are stripped before anything is
>   stored**: field names and shapes are kept, values are not. History is
>   capped at 50 entries.
> - **Working data for the walk and the watcher.** Funnel-walk recordings,
>   the live-watch event stream (event names only, never values) and the
>   consent-test baseline are kept in your browser's session storage and
>   are cleared when the walk stops or the browser closes.
> - **Your settings.** Your report branding (the name shown on client
>   reports), your theme choice, and any re-check reminders you set are
>   stored in local storage. Reminders are checked only when you open the
>   extension; the extension does not monitor sites in the background.
> - **Exports and imports.** You may export your history or an audit to a
>   file, or import a history file, from the side panel. That file is
>   created and read only when you click; it goes where you save it and
>   nowhere else.
>
> ## What the extension never does
>
> - It **transmits nothing**. The extension has no server, makes no
>   network calls, and contains no analytics or tracking of its own. Its
>   tag and technology definitions are data files inside the package,
>   updated only through Chrome Web Store releases.
> - It **never sells** user data, and never shares it with any third
>   party — there is no transfer of any kind.
> - It never uses data for purposes unrelated to the audit, and never for
>   creditworthiness or lending purposes.
> - It has **no accounts and no sign-up**.
> - If a page's own event parameters contain personal data (such as an
>   email address a store sent to an ad platform), the extension's finding
>   reports the **field name only**. Values are never shown, and are
>   stripped before anything is saved.
>
> ## Permissions and site access
>
> The extension uses the Chrome permissions `activeTab`, `scripting`,
> `storage`, `sidePanel` and `contextMenus`, each explained in plain words
> in the Chrome Web Store listing. It holds no standing access to any
> website: a single-page audit uses temporary access to the tab you are
> viewing, and a funnel walk asks Chrome for access to the one domain you
> type (plus its www/apex twin) and removes that access when the walk
> stops.
>
> ## Retention and deletion
>
> Locally stored data stays in your browser **until you delete it**. You
> can clear audit history from inside the extension at any time, and
> removing the extension removes everything it stored. Session-storage
> working data is cleared by the browser when it closes.
>
> ## Changes to this policy
>
> If a future version changes any behaviour described here, this page will
> be updated and the change will be disclosed in the extension's store
> listing before or with that version's release.
>
> ## Contact
>
> SyncOps Studio — https://syncopsstudio.web.app
> Questions about this policy or the extension's data behaviour can be
> sent through the contact route on that site.

## §2. Behaviour cross-check (what §1 discloses, and where the audit required it)

| Behaviour | Disclosed in §1 as | Audit/research basis |
|---|---|---|
| Page reading for a single-page audit (scripts, globals, resource log) | "What the extension reads" | Core behaviour; Limited Use — local reading still counts as handling |
| Live event watcher — event names only, session storage | "What the extension reads" + working data | Audit §3.1 (new in v3.x, missing from v2 policy) |
| Local audit history — URL, tags/IDs, events, check outcomes; **parameter values stripped before storage**; 50-entry cap | "What the extension stores" | Audit §6.1 + §3.1; the stripping sentence is true only once the v3.1.1 code fix ships — submission waits for it (see checklist) |
| Funnel walk — per-domain reading, session recording, www/apex twin permission, removed on stop | "What the extension reads" + "Permissions and site access" | README/store pack behaviour |
| Consent-test baseline | Working data | Audit §6.3 |
| Side panel + context menu surfaces | Permissions section | Audit §3.1 |
| Re-check reminders — checked on open, never background monitoring | "Your settings" | Audit §3.1; the "never monitoring" line is a product law |
| White-label branding + theme in local storage | "Your settings" | Audit §3.1 |
| History export/import by user action (file) | "Exports and imports" | Audit §3.1, §6.1 (export carries history off-browser — by the user's hand only) |
| Cookie **names** read for stack detection, values never read | "What the extension reads" | Audit §6.5 — "cookies" is a word reviewers grep for; the policy names it first |
| Zero transmission, zero sale, no unrelated use, no creditworthiness | "What the extension never does" | The three dashboard certifications, mirrored in the policy |
| PII finding = field name only, values stripped pre-storage | "What the extension never does" | Audit §6.1 fix direction |
| Retention = until user deletes; uninstall removes all | "Retention and deletion" | Dashboard expectation |
| Post-install change disclosure | "Changes to this policy" | 2026 Disclosure Requirements: proactive notice of data-practice changes |

## §3. Limited Use statement — FOR SITE HOSTING VIA SYNCOPS CHAT

The Chrome Web Store dashboard requires the following statement, **verbatim**,
on a website belonging to the developer. It must appear on the studio site
(the privacy page above is the natural home — as its own clearly visible
block, e.g. directly under the policy's introduction or in a "Chrome Web
Store User Data Policy" section). This chat supplies the text only; hosting
it is a site change owned by the SyncOps chat.

> **Limited Use disclosure**
>
> The use of information received from Google APIs will adhere to the
> Chrome Web Store User Data Policy, including the Limited Use
> requirements.

Notes for the hosting step:
- The sentence inside the block must not be edited, paraphrased or
  translated — it is the verbatim form given in the Program Policies
  (Limited Use requirement, verified live 4 Dec 2026 in the round-2
  research report).
- The block heading ("Limited Use disclosure") is ours and may be styled
  to the page; the sentence may not.
- The dashboard's privacy-policy URL field points at
  https://syncopsstudio.web.app/privacy/pixel-auditor — hosting the
  statement on that same page keeps the policy and the statement in one
  place a reviewer can verify in one visit.
