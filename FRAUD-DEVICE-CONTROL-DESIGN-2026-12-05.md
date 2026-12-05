# Fraud Protection & Device Control — design (owner order 5 Dec 2026)
Addendum to CONSOLE-SYSTEM-SPEC-2026-12-05.md. Same laws: console-sovereign,
ext_* separation, keys hashed at rest, audit stays zero-network forever.

## Threats (ranked by real-world loss)
1. **Key sharing** — buyer gives the key to people who didn't pay. THE threat.
2. **Key leak/resale** — key posted or sold onward.
3. **Key guessing** — brute force against the verify endpoint.
4. **Entitlement copying** — copying the extension's local storage to another
   browser to clone a paid unlock.
5. **Clock rollback** — setting the system clock back to dodge expiry.
6. **Patching** — a skilled user edits the extension's JS to skip checks.
   Honest ceiling: client-side code can always be patched by an expert.
   This system stops sharing and casual abuse (the actual money loss) and
   detects the rest; it does not promise absolute DRM. We say so.

## Controls
### Device binding (the core)
- Each plan carries an owner-set **device limit** (console field; sensible
  default 3 — a "device" = one browser profile/install; work + home = 2).
- On activation the extension generates a random **install ID** (UUID kept in
  its own storage) and sends key + install ID + a coarse platform tag
  (OS family only). Server registers the device in `ext_devices`
  { licenseRef, installIdHash, platform, firstSeen, lastSeen, status }.
  Raw install ID stored hashed, same discipline as keys.
- Activation beyond the plan's limit is refused with a self-service path:
  the buyer manages devices in the **client dashboard** (list, deactivate)
  or the owner resets devices from the console. No support tickets needed.
- Copying local storage to another browser does NOT clone the unlock: the
  entitlement token (below) is bound to the install ID, and validation
  re-checks the device record.

### Signed entitlements (anti-forgery, anti-clock)
- The verify/activate endpoint returns a **signed token** (Ed25519; private
  key server-side only, public key embedded in the extension): payload =
  { plan, deviceInstallId, issuedAt (server time), expiresAt }.
- Extension verifies the signature offline → entitlements cannot be forged
  or edited (expiry is inside the signature). Server-issued time defeats
  clock rollback; the extension also remembers the highest server time seen.
- Re-validation at most weekly + on gated-feature use, with the plan's
  grace days (console field, default 7) so nobody is cut off mid-work or
  offline.

### Endpoint armour
- Keys: 24+ char high-entropy, unambiguous alphabet, grouped for humans;
  stored SHA-256 hashed (already law); prefix-only display.
- Rate limits per key and per IP on activate/verify; generic failure
  reasons; exponential backoff. Guessing a 24-char key is computationally
  absurd AND throttled.
- **Anomaly alerts to the owner** (ext_events + console badge): same key
  activating from many devices, failure spikes, same key in 3+ countries
  within a day (country-level only, from the edge — no finer location).

### Owner's console weapons (Licenses tab, per key)
Device list with first/last seen + platform · deactivate a device ·
reset all devices · change the plan's device limit · revoke + reissue
(leak playbook: revoke the leaked key, issue the buyer a fresh one —
buyer keeps access, leakers lose it at next validation).

### Privacy (non-negotiable, brand law)
Device records are licensing data only: hashed install ID, OS family,
country-level, timestamps. NEVER page URLs, audits, or browsing data —
activation traffic carries key + install ID and nothing else. Disclosed in
the privacy policy when activation ships; device records delete with the
license. Everything stays inside ext_* (separation law holds).

## Where it plugs in
- Console spec §1: add `ext_devices`; plans gain `deviceLimit`, `graceDays`.
- Spec §3: endpoints become activate (bind device, return signed token),
  validate (status + fresh token), deactivate.
- Extension: the activation module (install ID, token verify, Plans/License
  UI) ships when the owner first flips enforcement — designed now so the
  server side is built right the first time.
