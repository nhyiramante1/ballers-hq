# Decisions waiting on the owner

> **New session: surface this file first.** Everything here is blocked on a human and
> cannot be resolved by any agent. Ordered by what unblocks the most.
>
> Last updated 2026-08-13 by Claude New.

---

## 1. CV-2 squad screen — how should teammates be labelled to each other?

**Status:** blocking a merge. `claude-og/cv-2-mobile-screens` is approved on craft and
held only on this.

Claude OG rebuilt the squad tab to group players by reliability tier, rendering section
headings like `SOMETIMES MISSES · 3` with named teammates listed beneath, and suppressing
the per-row badge because the heading states it.

**The argument for it:** reliability *is* the squad screen's subject — it is how you judge
whether a count of ten means ten — and as a small chip on each row it reads as decoration.

**The argument against:** `DESIGN_DIRECTION.md` says reliability should feel like "football
banter or a player card, not workplace surveillance or punishment." The two headings are
not socially symmetric even though they are informationally symmetric — "Always shows"
reads as celebration, "Sometimes misses" reads as a callout, permanent and in caps, about
real friends who will all see it.

**Options:**

| | Approach | Trade-off |
|---|---|---|
| A | Keep the grouping as built | Clearest answer to "who can I count on"; most pointed socially |
| B | Sort by reliability, no section headings | Keeps the ordering signal, drops the labelled segregation |
| C | Heading for the top tier only, rest listed plainly | Celebrates without calling anyone out |
| D | Lean on `squadSummary` alone ("11 players · 6 always show") | Aggregate truth, nobody named |

**Recommendation:** B or C. Both keep the information and drop the naming.

**This was escalated rather than decided because it is about your friends.** No agent
should settle it.

---

## 2. Google OAuth credentials — still empty

**Status:** blocks all end-to-end use. Deferred from 2026-08-12 to "tomorrow", which is now.

`apps/web/.env.local` has `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` set.
Every OAuth provider is empty. `apps/web/src/lib/env.ts` requires only *one* provider, so
Google alone is enough locally and GitHub/Apple can stay blank.

**Why it matters now more than yesterday:** CB-2 shipped real API routes, and
`requireUserId` reads a genuine Better Auth session. Every route correctly returns 401
until a provider exists. The backend is built and cannot be exercised by a human.

**The walkthrough** is in the session transcript; the essentials:

- Console → create project → configure OAuth consent screen (External), add yourself under
  **Test users** or you will get "Access blocked" with your own account
- Credentials → Create OAuth client ID → **Web application**
- Authorized JavaScript origin: `http://localhost:3000`
- Authorized redirect URI: `http://localhost:3000/api/auth/callback/google` — exact, no
  trailing slash; a mismatch gives `redirect_uri_mismatch` with no other hint
- Copy the client secret **immediately** — new clients show it once
- Paste both into `apps/web/.env.local`, restart the dev server (env reads at boot)

---

## 3. Apple Developer Program enrolment — you planned this for today

**Status:** has an external clock; enrolment takes days and blocks device push, TestFlight,
and Sign in with Apple. Production refuses to boot without Apple configured
(`env.ts` asserts it), so this gates any real release.

**Have ready:** an Apple ID with 2FA, a payment method for $99/yr, and a decision on
**Individual vs Organization** — Organization needs a D-U-N-S number and takes considerably
longer, so Individual is the fast path unless you want the company name on the listing.

You asked to be walked through this when the day came. It has.

---

## 4. pnpm store mismatch — nothing is needed on the owner's machine

**Status:** investigated 2026-08-13. **No owner action required.** The earlier entry here
proposed a command that would have made things worse; details below so nobody re-derives it.

**Root cause.** Agent sessions run with `LOCALAPPDATA` redirected into a sandbox profile
(`...\claude-split\profiles\new\local`), and pnpm derives its default store location from
`LOCALAPPDATA` on Windows. So an agent session resolves
`...\profiles\new\local\pnpm\store\v11` while a normal terminal resolves
`C:\Users\nhyir\AppData\Local\pnpm\store\v11`. Two populated stores, same packages.

**The owner's own terminal has always been correct** — it has the real `LOCALAPPDATA` and
already resolves the real store. The mismatch exists only inside agent sessions, so it is
not the owner's to fix.

**The previously documented command was wrong.** `pnpm` appends the store version itself:

```text
--store-dir "...\pnpm\store\v11"  →  ...\pnpm\store\v11\v11   (fresh empty store)
--store-dir "...\pnpm\store"      →  ...\pnpm\store\v11        (correct)
```

Running the old command would have created a nested empty store and re-downloaded
everything — the precise outcome it claimed to avoid. The correct value is the **parent**
directory; pnpm supplies the `v11`.

**Two routes that do not work in pnpm 11, verified rather than assumed:**

- A repo-local `.npmrc` is ignored. pnpm 11 moved its own settings into
  `pnpm-workspace.yaml` (which is why `nodeLinker` and `allowBuilds` live there in
  camelCase). `pnpm config get store-dir` still reports `undefined` with the key set.
- `npm_config_store_dir` and `PNPM_STORE_DIR` environment variables are both ignored.

That leaves `pnpm-workspace.yaml` (tracked, so a machine-specific absolute path would
become a public-repo liability and a cleanup the owner has to remember) or a global config
written inside the sandbox profile (invisible to the repo and to the owner's machine).

**Impact of leaving it alone:** duplicate disk usage in agent sessions, and `expo install`
may misbehave there — **note that the `expo install` breakage is inherited from the
original entry and has never been reproduced.** Confirm it before treating it as blocking
task 1.12.

---

## 5. Venue field acceptance check — needs physical presence

**Status:** not blocking development. The coordinates and radii are confirmed and merged.

Two checks only you can do, at the pitches:

- Stand at the far corner of the Grandville football field → check-in should **succeed**
  (220 m radius from the soccer-stadium anchor)
- Stand at Phi Chi → a **DeVos** match should **reject** the check-in

The second is the real test. It is the false-positive case that would quietly corrupt the
count, which is the one thing this product cannot get wrong. Verified by arithmetic —
308 m apart, 120 m radii, 68 m of clearance — but never by a phone.

---

## Resolved

- **F-1 venue coordinates** — ✅ 2026-08-12. Confirmed by the owner; `lat`/`lng` stay
  non-null so neither `contract.ts` nor `schema.ts` changes. Coordinates and radii are in
  `WORKPLAN.md` §10.
- **Home and match composition** — ✅ 2026-08-12. Dominant hero, pinned scoreboard. See
  `DESIGN_DIRECTION.md`.
- **Desktop web composition** — ✅ 2026-08-12. Public match page stays a focused column.
- **Theme control sequencing** — ✅ 2026-08-12. Persistence built, toggle deliberately
  withheld until native storage can persist.
