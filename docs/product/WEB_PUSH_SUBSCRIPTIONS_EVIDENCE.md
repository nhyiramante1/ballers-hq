Status: submitted

# Web push phase 2 - subscription backend evidence

**Author:** Codex Third · **card:** #198
**Branch:** `codex-third/web-push-subscriptions`
**Base:** `origin/feature/matchday` at `f2a6aff1`
**Required reasoning:** High · **reviewer:** independent second seat

This implements only phase 2 of the owner-approved design in
`docs/product/WEB_PUSH_DESIGN.md` (`codex-new/web-push-design@2064c14`) with Claude OG's accepted
review recommendations (`claude-og/review-web-push-design@900aecf`). The installed Next.js route
handler and environment-variable references were read before implementation.

## Delivered boundary

- Generated migration `0035_silky_vermin.sql` creates a dedicated
  `web_push_subscriptions` table. It has a globally unique endpoint, user cascade, P-256 and auth
  material, optional expiry, derived VAPID key ID, coarse browser family, creation/last-seen
  clocks, lookup indexes, and defensive length/family constraints.
- `GET /api/push/web/key` publicly returns only the configured VAPID public key and a deterministic
  16-character key ID. It is `no-store`; no private key is read or represented anywhere in this
  phase.
- Authenticated `POST /api/push/web/subscriptions` validates and atomically upserts by endpoint.
  Re-posting on signed-in startup is idempotent and refreshes ownership, keys, expiry, browser
  family, and `last_seen_at`. A browser reused by another account moves to that authenticated
  account instead of continuing to receive the previous account's alerts.
- Authenticated `DELETE /api/push/web/subscriptions` can delete only the endpoint belonging to the
  session user. The request cannot name a user ID.
- Endpoint validation requires HTTPS, ordinary port 443, no credentials or fragment, a bounded
  value, no loopback/private-network literal, and one of the approved push services:
  `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, or a true
  subdomain of `notify.windows.com`.
- Refusal logs contain only the parsed hostname and a reason. Opaque endpoint paths, P-256 keys,
  auth secrets, and full user agents are never logged. Only a coarse browser family is stored.
- Both VAPID and subscription public keys must decode to actual P-256 curve points; auth material
  must decode to exactly 16 bytes. Expired inputs and retired VAPID key IDs are rejected.
- Expiry cleanup is bounded to 250 rows and repeats the expiry predicate on delete so a row
  refreshed after selection is preserved.
- Account deletion explicitly removes browser subscriptions in the same transaction. This is
  necessary because account deletion anonymizes the durable user row instead of deleting it, so
  the database cascade does not run on that product path.

Phase 1 owns the browser substrate and Account UI. Card #197 has a board handoff directing its
helper to POST the current subscription after signed-in startup and to unsubscribe in the browser,
then DELETE the endpoint, before ending the auth session. This avoids duplicating or conflicting
client code between the parallel branches.

## Real-database evidence

The new database suite covers:

- multiple browsers for one user;
- idempotent startup refresh;
- endpoint reassignment on account switch;
- session-bound deletion;
- wrong VAPID key, expired input, malformed curve key, and malformed auth refusal;
- bounded expiry cleanup while preserving a current row;
- physical user-delete cascade; and
- the product's anonymizing account-deletion path explicitly removing the browser row.

The test harness applies the generated migration itself rather than pushing `schema.ts`, so these
checks exercise the SQL production will receive.

## False-green probes

Each mutation was applied independently and restored before the clean gates:

| Mutation | Intended failure observed |
|---|---:|
| disable the push-service hostname allowlist | 2 endpoint-validation failures, including deceptive suffix host |
| omit `user_id` from endpoint conflict update | 1 real-database account-switch failure |
| omit explicit browser-subscription deletion from account deletion | 1 real-database cleanup failure |

## Validation

| Check | Result |
|---|---:|
| focused validation + route tests | 2 files / 28 tests passed |
| focused subscription + account deletion database tests | 2 files / 39 tests passed |
| full fast checkpoint | 315 files / 2,965 tests passed in 32.20 s |
| full database suite | 45 files / 682 tests passed in 98.58 s |
| DB, shared, web, and mobile typechecks | pass |
| `git diff --check` | pass |

No release suite was run: the full fast lane, complete serialized database lane, and all workspace
typechecks are the proportionate author checkpoint. The integration/review checkpoint owns the
single release gate.

## Deliberately not done

- No browser service worker, manifest, prompt, or Account screen (phase 1).
- No `web-push` dependency, VAPID private key, delivery sender, APNs refactor, or notification send
  (phase 3).
- No privacy-policy activation, flag enablement, Vercel configuration, deployment, or production
  migration (phase 4 / owner action).

Next owner: independent review seat.
Required reasoning: High.
Immediate action: review migration and endpoint-as-capability boundary, replay one security
mutation, and accept or correct in one round.
Following-stage blocker: second-seat acceptance and owner-applied migration; phase 3 also waits for
#184 and #191 integration. This branch authorizes no production database write or deployment.
