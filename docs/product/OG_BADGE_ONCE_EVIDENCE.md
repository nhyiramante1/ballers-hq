Status: submitted

# OG badge popup: announce the transition once

**Author:** Codex OG · **branch:** `codex-og/og-badge-once` · **base:** `release/19` @ `f95abe4` · **reviewer:** Codex New · JavaScript-only Build 19 live update.

## Diagnosis

This is **case (c), with a persistence-scoping weakness adjacent to (b)**.

- It is not (a): the shared badge renderer already requires both `isFoundingMember === true` and a string `ogBadgeRevealedAt`. The coin therefore was not drawn from founding-member status alone.
- It is not the reported form of (b): Web Storage and Secure Store already swallow failures and retain the reveal timestamp when their adapters work. The owner's screenshot does not establish an every-check-in replay.
- The actual false positive was that check-in fetched only the **after** profile. An empty local marker — expected after a reinstall, cleared storage or the first live update containing this client — made a badge already visible before the check-in indistinguishable from one revealed by that check-in. The marker was also global rather than account-scoped.

The server already supplies the necessary fact and stamps it only once. **No server, schema, migration, API-contract or production-data change is needed.**

## Boundary implemented

Before submitting check-in, the screen snapshots `api.me()`. After a successful check-in it fetches the profile again. The popup is reachable only when all of these hold:

1. both snapshots belong to the same account;
2. the badge was not visible in the before snapshot;
3. the after snapshot is still founding-member eligible and now has `ogBadgeRevealedAt`;
4. that account's local marker does not already contain the same reveal instant.

If the before fetch fails, the client does not guess: check-in still succeeds, but the celebration is suppressed. The badge remains server-rendered everywhere it belongs. Web, Secure Store and memory fallbacks now key the marker by account id, so switching accounts cannot reuse another person's state.

## Reproduction and composition evidence

- Pure matrix: founding + `null` before → founding + timestamp after announces; already timestamped before → no announcement; missing eligibility, missing timestamp, different account and already-recorded instant all stay silent.
- Composed check-in screen: an already-visible profile is fetched twice but causes no route push or write; a hidden→visible transition writes `[accountId, revealedAt]` and pushes `/og-badge-reveal`.
- Visual evidence: [legitimate hidden-to-visible reveal](../assets/og-badge-once/legitimate-reveal.png), captured from the local fictional-data web demo. The suppressed path deliberately has no popup to photograph and is proved at the rendered-screen boundary instead.

## Mutations replayed and restored

| Mutation | Killing evidence |
| --- | --- |
| Remove the pre-check visibility guard | `og-reveal.test.ts` failed the already-visible owner reproduction: expected `false`, received `true`. |
| Collapse account-specific storage keys back to the global key | Web and Secure Store isolation assertions both failed because account two read account one's timestamp. |
| Skip the before-profile fetch in the composed check-in screen | The legitimate transition could no longer route; both rendered-screen witnesses also detected the missing second profile read. |

## Verification

- Focused corrected run: **3 files / 32 tests passed** (`og-reveal`, all three persistence adapters, and composed screen reachability).
- Mobile typecheck: clean during implementation.
- Build 19 iOS runtime fingerprint: **`ab3869727b5e605fa7593423f79b20e88b486b4b`**, unchanged.
- Home/away chair check: not applicable to this account-local celebration. The code reads no squad side, match authority, lineup or chair identity; the stronger relevant boundary is two different account ids, proved independently in the pure rule and all persistence adapters.
- Final repository typecheck: all four packages clean.
- Single full release gate: exact collection parity **263 files**; **263 files / 2,870 tests passed** in **143.56 s**.

## Review focus

Confirm the fail-closed choice when the before snapshot is unavailable, account isolation across every adapter, the rendered hidden→visible and already-visible paths, and that no native fingerprint input or server surface changed.
