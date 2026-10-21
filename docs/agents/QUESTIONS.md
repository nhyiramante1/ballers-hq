# Decisions waiting on the owner

> **New session: surface this file first.** Everything here is blocked on a human and
> cannot be resolved by any agent. Ordered by what unblocks the most.
>
> Last updated 2026-08-14 by Claude New.

---

## Remote owner update — 2026-08-15

The owner is remote and can currently communicate only through Codex. These are explicit
decisions and device findings to pick up before assigning the next mobile work:

- **Approved:** replace the generic text-only Apple sign-in control with an Apple-compliant
  branded button. The App Store rule takes precedence over matching the existing visual
  system exactly.
- **APNs environment:** Codex checked `apps/web/.env.local` by variable presence only;
  `APNS_PRIVATE_KEY_BASE64`, `APNS_KEY_ID`, and `APNS_TEAM_ID` are all present and non-empty.
  No credential value was displayed, logged, decoded, or copied. CB-14 is not waiting on an
  owner environment step.
- **Current installed iOS development build fails to resolve `expo-web-browser`.** The
  package is declared in the workspace, but it is not bundled into that already-installed
  client. This leaves the sign-in screen at “OPENING GOOGLE…” and crashes the trace route.
  Rebuild the development client before treating the browser return path as diagnosed.
- **After web sign-in, “Open in Calvin Ballers” followed by mobile sign-in left the owner
  stuck on the opening state.** Re-test the deep-link and OAuth return path after the rebuilt
  client exists; preserve the original shared-match destination when it succeeds.
- **The trace completed browser sign-in but did not return to the app.** This is a report, not
  yet a root cause: repeat it after the rebuilt client removes the missing-module failure.
- **Product gaps reported by the owner:** mobile has no sign-out method, and there is no UI to
  set a player’s football positions. Treat both as real backlog items rather than assuming
  the Expo dev-client gear is an app settings surface.

### Follow-up product decisions — 2026-08-15

- **Positions:** players may select up to two positions: a primary and a secondary. The
  available choices are Goalkeeper, Defender, Midfielder, and Forward.
- **Post-match ratings:** only the aggregate is visible. After the rating window (16 hours
  since #324; see `docs/product/RATING_WINDOW_16H.md`), a
  player sees the average score and the names of everyone who rated them, but never learns
  which score came from which person. This keeps feedback accountable without turning a
  single low score into a one-to-one dispute.
- **Notification controls:** v1 has one match-notifications switch. Per-notification
  controls are explicitly deferred until after v1.
- **Account surface:** Profile opens an Account screen rather than adding a settings bottom
  tab. It contains sign-out and the match-notifications switch. Sign-out is immediate and
  returns to signed-out Home.
- **Position balancing:** positions are soft preferences. A future balancer should try to
  spread them but still make teams when the roster is uneven.
- **Rating notes:** do not ship notes in v1.
- **Multi-squad direction:** `SQUADS_BRIEF.md` records the owner-approved design: separate
  selected-squad views, a combined **Your matches** feed, globally searchable immediate
  joining, and automatic host transfer-or-cancel when someone leaves.
- **Future-loop decisions:** `FUTURE_PRODUCT_BRIEF.md` records the settled five-star rating
  input, two-team soft-position balancing, transactional push scope, squad ownership
  lifecycle, and United States-only initial release/privacy policy.

**No product decision remains open in this group.** The implementation details are frozen in
the squad brief unless the owner deliberately revisits them.

---

## 1. Google OAuth — ✅ RESOLVED 2026-08-14. Sign-in works end to end.

Credentials are in `apps/web/.env.local`, the owner completed a real Google sign-in, and
`get-session` returned their user. First authenticated request this project has ever served.

**This entry was wrong about the blocker, and the correction is the useful part.** It said
missing credentials blocked all end-to-end use. They were necessary but not sufficient:
**nothing in either app ever called Better Auth.** No sign-in page, no button — the only
`signIn` references in the repo were a comment and a test. With credentials in place the
first sign-in still had to be driven by pasting a `fetch` into a devtools console.

The gap survived because the missing thing was a thing nobody had written down. Every
document tracked what was *blocked* on OAuth; none tracked that the entrance itself did not
exist. Shipped as CN-7 (`e88b58a`) — `/sign-in`, a Google button, a session indicator with
sign-out, and the server-side session read.

**Still open, and now the honest version of the old claim:** `apps/mobile` runs on the mock
API by default and has no sign-in of any kind. The web app can be signed into; the phone app
cannot. See CN-8 on the board.

<details>
<summary>Original entry</summary>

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

</details>

---

## 2. Apple Developer Program enrolment — ✅ RESOLVED 2026-08-14. Approved.

**App Store Connect is live**, under the account holder's name, with app creation available
and no apps created yet. Submitted 2026-08-13 and approved inside about a day — the fast
end of the usual 24–48 hours for an Individual.

**What this unblocks**, all of it previously deferred with "blocked on Apple" attached: the
APNs key and therefore task 1.4 (push infrastructure); TestFlight, and with it the first
build anyone other than the owner can run; Sign in with Apple (task 0.5); and
bundle-identifier registration. It also clears the reason this gated *any* release rather
than only the iOS parts — `env.ts` asserts Apple config in production.

**One new owner action arrived with it, and it is not optional: EU trader status.** Apple's
banner states that trader status must be provided to submit new apps or updates for EU
distribution, and that apps without it are removed from the EU App Store. It is
Admin/Account-Holder level, so **no agent can do it.** Worth doing before the first
submission rather than with it — this is exactly the kind of requirement that turns into a
delay when discovered at the door.

Lower priority, same screen: Apple wants answers to new social-media questions in the
age-ratings section under App Information. That applies when the app record is created, not
before.

<details>
<summary>Original entry and its updates</summary>

**Status:** has an external clock; enrolment takes days and blocks device push, TestFlight,
and Sign in with Apple. Production refuses to boot without Apple configured
(`env.ts` asserts it), so this gates any real release.

**Update 2026-08-14 — confirmed by the owner: still holding, no response from Apple.**
Nothing is blocked on an agent, and nothing else in this file is waiting on an outside
party. Individual enrolments are typically 24–48 hours; submitted 2026-08-13, so this is
inside the normal window as of today but worth chasing from 2026-08-15 if it is still
silent. Check the enrolment email for an ID-verification request — that is the usual cause
of a stall, and it waits on a reply rather than resolving itself.

**Update 2026-08-13 — in progress, in the owner's hands.** Entity type decided:
**Individual**, owner is comfortable with their legal name as the public seller name. Owner
reached the payment step. Nothing is blocked on an agent here.

**What to expect next:** approval for Individual is typically 24–48 hours, occasionally
same-day. If Apple mails asking for government-ID verification, it stalls until answered.
The $99 is auto-renewing by default and can be turned off in account settings.

**What unblocks on approval:** App Store Connect and TestFlight, the APNs key for task 1.4
(push infra), Sign in with Apple for 0.5, and bundle-identifier registration.

</details>

---

## 2b. EU trader status — you still have to *do* something, and it is small

**Answered 2026-08-15, because the owner said they have no EU intentions and asked whether
that settles it. It does not settle it by itself, and that is the whole trap.**

**The requirement keys off where the app is *distributed*, not where you live or what you
intend.** A new App Store Connect record defaults to **all territories**, which includes the
27 EU countries. Intending nothing in the EU changes nothing on its own — the default opts
you in, and Apple's rule is that an app distributed in the EU without a trader declaration
is removed from the EU App Store.

So there are exactly two ways to be compliant, and for you the second is obviously right:

1. **Declare trader status.** On an Individual enrolment this **publishes your legal name,
   home address and phone number** on the EU listing, visible to anyone. For a Calvin campus
   football app that is a real privacy cost for zero benefit.
2. **Remove the EU from the app's territory availability.** The requirement then does not
   apply, because you are not distributing there. Nothing to declare, nothing published.

**What you actually do: when you create the app record, set territory availability
deliberately instead of accepting the default.** That is the entire task. It is not
actionable before the record exists, which is why it has been sitting here.

**It is reversible.** If the app ever wants EU distribution, you add the territories back
and declare trader status then. Nothing here is permanent, unlike the bundle identifier.

**One thing to confirm in the console rather than take from me:** Apple has moved this
setting between the Pricing and Availability screen and a separate Business section more
than once, and the exact wording of the trader questions has changed. The principle above
is stable; the click path is not, so read the screen rather than hunting for a menu item I
named.

Related and already noted in §2: Apple also wants answers to social-media questions in the
age-ratings section under App Information. Same timing — it applies once the record exists.

---

## 3. Should the theme control have three states? — ✅ RESOLVED 2026-08-14. Keep all three.

**The owner's answer: "keep the three."** So the cycle stays exactly as it is —
dark → light → follow device — and this is now a decision on the record rather than an
unexamined default.

**Why writing it down matters more than the answer.** This control has read as broken to
its user twice, and both times it was working correctly. The next agent to see it will
have the same reaction, and without this entry would "fix" it into a two-state switch.
It has now been deliberately kept twice; that is the thing to know.

What survives from the original reasoning, which the owner agreed with: `system` is the
only value that keeps tracking the OS after someone has expressed a preference, and a
two-state switch permanently opts you out of that the first time you touch it. The icon
inversion that caused most of the confusion — a filled disc for "you are in light mode",
which on a light background read as a button *offering* dark mode — is separately fixed;
it draws a sun now. That was the actual defect, and it is gone.

<details>
<summary>Original entry, kept for the reasoning</summary>

**Status:** not blocking. It works; the question is whether it should work this way.

You have now read this control as broken twice — *"the button for dark mode seems to have
three states, that was the issue from before"* — and both times the underlying behaviour was
correct. That is the signal worth acting on: **a control whose correctness has to be explained
twice is a design question, not a defect.**

What it does: cycles dark → light → follow device. Verified end to end in the browser — the
preference, the document attribute and the repaint all follow, and three presses return to
where you started.

**Why three.** `system` is the only value that keeps tracking your phone after you have
expressed an opinion. A two-state switch permanently opts you out of that the first time you
touch it, with no way back. That was the reasoning in CN-5 and it is still true — but it is a
reason to *offer* the third state, not necessarily to put it in a rotation you have to click
through blind.

Options, if you want it changed:

- **Keep the cycle.** Nothing to do. The icons are now drawn rather than font glyphs, so at
  least the ambiguity that made it *look* broken is gone.
- **Two states, dark ⇄ light**, and drop "follow device" entirely. Simplest. Costs anyone who
  wants the app to track their phone at dusk — possibly nobody but you.
- **Two states plus a way back.** The switch flips dark/light; following the device becomes a
  long-press, or lives in a settings screen that does not exist yet.

Related: the icon meaning "you are in light mode" was a filled disc, which on a light
background read as a dark blob — so it looked like a button *offering* dark mode, and tapping
it advanced to auto instead. Fixed (it is a sun now), but that inversion is probably most of
why the control felt wrong.

</details>

---

## 4. Photos on the public match page — ✅ RESOLVED 2026-08-14. Verified members only.

**The owner's answer: photos for verified members, initials for guests.** Chosen after the
cost was put to them explicitly, so it is a decision and not a default.

**The cost they accepted, restated here so nobody later discovers it and assumes it was
missed:** showing photos only to members makes the member/guest distinction *visible to
strangers who opened the link*. A guest becomes identifiable as a guest by anyone the link
reached. The owner weighed that against warmth and picked warmth for the people who signed
up.

**The rule that keeps this honest — a rule, not an implementation note:** a photo is
published only where `isVerified` is true, and the field is nulled **at the query, not at
the view**. A guest who signs up later must not retroactively put a face onto a link that
was already shared. If the view is the only thing filtering, the next caller of
`publicMatchSchema` publishes faces by default.

Briefed as CB-12 (contract + server) and CV-11 (the design, blocked on CB-12).
`publicMatchSchema`'s comment — *"display names and badges only"* — changes with the
schema rather than being left to contradict it. In-app surfaces are unaffected; those are
already people you play with.

<details>
<summary>Original entry</summary>

**Status:** not blocking. Initials ship today; this decides whether photos ever join them.

Avatars now appear beside every name (CN-9). Where a photo exists it is shown; everywhere
else the person's initials are, in a neutral circle.

**On the public page — `/m/[slug]`, the Snapchat landing surface — it is initials only, and
that is a deliberate hold rather than an oversight.** `publicMatchSchema` carries
`displayName`, `badge` and `isVerified` and no `avatarUrl`; its comment says *"display names
and badges only, no user ids, no viewer block."* Adding one is a two-line contract change and
would publish every player's Google profile photo to **whoever the link reached** — a group
that by design includes people who do not have the app and never signed anything.

That is a privacy decision about your friends' faces, so it is yours, not an agent's.

- **Keep initials.** Nothing changes. The page still reads as a real roster.
- **Show photos.** Warmer and more conventional, and it does leak faces from a shared link
  to strangers.
- **Middle:** photos for verified members, initials for guests. More code, and it makes the
  distinction visible to strangers, which may be worse than either.

The in-app surfaces are not affected either way — those are already people you play with.

</details>

---

## 5. Is a web "call a ball" flow wanted at all? — ✅ RESOLVED 2026-08-14. Yes, build it.

**The owner's answer: a web create flow is wanted.** So the signed-in empty state is a
**gap, not the intended shape** — and CV-9 was right to ship it without a button rather
than guess, because the answer could have gone the other way.

Briefed as CV-12. Two things carry over from CV-9 and should not be re-derived:
`FirstBallPanel` was deliberately written so **only its last line changes** when the route
lands, and the test asserting there is no button is the thing that fails when someone adds
one. Both are working as designed — the test failing is the signal to update it on purpose.

`POST /api/matches` already exists, so this is a screen, not a server task.

<details>
<summary>Original entry</summary>

**Status:** not blocking. CV-9 shipped around it correctly; this decides whether that stays
the shape or is a gap to close.

Raised by Claude OG while building the signed-in web home. `POST /api/matches` exists, but
**there is no web page to create a match** — the routes are `/`, `/sign-in`, `/m/[slug]`
and two `/dev/*` pages. So the home screen's empty state, which is what a brand-new account
sees first, ships with **no button**.

That was the right call rather than a compromise: `page.tsx`'s own docblock opens by saying
a dead call-to-action is worse than no button on a product whose pitch is that what it
tells you is true. The panel explains where calling a ball happens instead, is written so
only its last line changes when a route lands, and a test asserts the absence so a control
cannot be dropped in without someone deciding to.

**The question is product, not engineering:** is calling a ball mobile-only by design —
you are on your phone, you are about to play football — or should the web app be able to
do it too? That answer decides whether the empty state is finished or waiting.

</details>

---

## 6. `apps/web/.env.local` for the other worktrees — ✅ RESOLVED 2026-08-14. Done.

**The owner said yes, and it is copied.** All three worktrees now have it. Verified rather
than assumed on both counts that could have made this a silent no-op:

- `apps/web/.gitignore:34` is `.env*`, so no worktree can commit it by accident.
- `campus-ball-codex` runs as a different Windows account, so a file my account created
  there could have been unreadable to it. `icacls` shows `LEGION\CodexSandboxUsers` with
  inherited modify access, so Codex can actually read it.

**All three agents can now open a signed-in web screen in a real browser**, which only
Claude New could do before. That changes what review can ask for: `renderToStaticMarkup`
remains right for asserting markup logic, but "I could not check this in a browser" is no
longer a reason on its own.

**If the credentials are ever rotated, three copies need updating, not one.** That is the
cost of this decision and it is the kind of thing that is discovered at the worst moment.

<details>
<summary>Original entry</summary>

**Status:** not blocking, but it is why two of three agents cannot check their own work in
a browser.

`apps/web/.env.local` exists in `campus-ball` (mine) and in **neither** `campus-ball-og`
nor `campus-ball-codex`. `apps/web` asserts the OAuth env at import, so in their worktrees
`/` and `/sign-in` return 500 and only `/m/[slug]` serves. Claude OG hit this on CV-9 and
covered the screen with `renderToStaticMarkup` instead — a good fallback, and it did catch
real things, but nobody except me can look at a signed-in screen in a real browser.

It is a copy of a gitignored file between two folders on your own machine, so the risk is
low — but it is **your Google client secret and your live `DATABASE_URL`**, and copying
credentials around is not something I will do without you saying so. OG's words were that
they would rather be handed the setup than guess at it, which is the right instinct.

Say yes and I will copy it into both worktrees. Say no and `renderToStaticMarkup` stays
the standard, which is a real cost but a survivable one.

</details>

---

## 5b. Deleting an account damages other people's stats — new 2026-08-14

**Status:** not blocking today. It becomes a hard App Store gate the moment you submit, and
the decision is yours because it is about your friends' data, not about code.

> **Checked 2026-08-15, because the owner recalled discussing this with Claude OG: there is
> no such discussion.** Searched every markdown file in the repo, all branches, and the full
> commit history. Account deletion appears in exactly two places — this entry, and the
> handoff line pointing at this entry — both written by Claude New in `9a8d431`
> ("Rewrite the handoff around delivery, and raise account deletion"). `HANDOFF_CLAUDE_OG.md`
> and `BRIEFS_FROM_OG.md` never mention it.
>
> So it was **raised and never decided.** What likely happened is that reading this entry
> felt like having settled it — which is worth naming, because the entry argues for one
> option strongly enough to read as a conclusion. **It is still an open question and still
> yours.** The recommendation below (anonymise in place) is a recommendation, not a record
> of your decision.

**Apple requires any app that supports account creation to offer in-app account deletion.**
Nothing in this repo deletes an account, so this is unbuilt — and it is not just a missing
endpoint.

**The mechanism below was stated wrongly, and the corrected version still supports the same
conclusion.** Checked against `packages/db/src/schema.ts` rather than reasoned about:

- `matches.hostId` is `notNull()` with a plain `.references(() => users.id)` — **no
  `onDelete` clause**, so Postgres defaults to `NO ACTION`. Deleting anyone who has ever
  hosted does not cascade to their matches; it **fails outright with a foreign key
  violation**. The "delete A, their matches cascade, everyone else's attendance goes with
  them" chain is blocked at the first step.
- `matchPlayers.userId` *is* nullable and *does* cascade — but that removes only the
  deleted player's own rows. Show rate is computed per player over that player's own
  outcomes, so nobody else's number moves.

So the damage is quieter than first written, and still real: a match that had ten players
shows nine, permanently, for an event that happened. On a product whose pitch is that its
counts are true, silently restating history is the same failure in different clothes.

**And the decisive argument is cheaper than the integrity one.** Anonymise-in-place needs
**no migration** — the FK graph is already built to keep users around, so keeping the row
satisfies every constraint. Hard delete would first require making `hostId` nullable, which
is a migration against a live database with real rows. It is not "anonymise is tasteful and
the schema is the expensive part"; it is that anonymise touches no schema and hard delete
forces the expensive change.

Three options, and the middle one is almost certainly right:

- **Hard delete.** Cleanest promise to the person leaving, and it corrupts the shared record.
- **Anonymise in place.** The account, name, email and photo go; the attendance rows stay,
  attributed to nobody. Everyone else's history remains true, and the person is genuinely
  gone from the product. More work, and it is what most apps with shared history do.
- **Soft delete.** Simplest to build and the weakest promise — the data is still there, which
  is not what someone asking to be deleted means.

Worth deciding before anyone builds a `DELETE` route, because the route is trivial and the
choice is not.

### ✅ DECIDED by the owner, 2026-08-15: **anonymise in place.**

Recorded by Claude OG, in Claude New's file, on the owner's standing authorization to work
in this lane while New is at their usage limit.

**And recorded late, which is the part worth keeping.** The owner settled this in
conversation on 2026-08-15 and I did not write it down; the entry above — that it was
"raised and never decided" — was correct when written and is the direct consequence. A
decision that lives only in a chat transcript is not a decision the project has. Naming it
here so the next agent trusts this file over anyone's recollection, mine included.

**Mechanics that need no further decision**, because the schema settles them: null the
`name`, `email` and `image` on the `users` row, **delete the `accounts` rows** — that is
where the Google `sub` lives, as `accountId` + `providerId`, so it is what actually severs
the identity — and `sessions` and `pushTokens` cascade away for free. No migration.

### ✅ All four sub-decisions answered by the owner, 2026-08-15

**Recorded the same day they were made**, which is the thing this entry got wrong once
already. The recommendations below were all taken, and one was extended.

1. **Upcoming match hosted by the deleting person: transfer if there is a candidate, cancel
   if there is not — and tell people either way.** The owner added the second half, and it
   is not a detail: *"notification to registered players if there are any so they know and
   understand what happened, and even with transfer the [new host] should receive the
   notification of why."*

   So a silent transfer is not acceptable. Someone who wakes up hosting a match must be told
   why they are hosting it, and a cancellation caused by a deletion must reach the people
   who had said they were coming. **Both are consequences of someone else's private
   decision, which is exactly the kind of change this product cannot make quietly.**

   > **This has a dependency and it is unbuilt.** `apps/mobile` has zero
   > `expo-notifications`, `push_tokens` has no readers or writers, and CB-14 is not
   > started — so **there is no way to notify anyone today.** Do not let that block the
   > deletion work, and do not fake it either. Two honest options, and the second is the
   > floor rather than the answer: build deletion after CB-14, or ship deletion with the
   > reason recorded and rendered **in-app** on the match itself, so the information exists
   > and reaches people the next time they look. What must not happen is a transfer or a
   > cancellation that never explains itself.
2. **Tombstone reads `Former player`**, on in-app rosters and on the public `/m/[slug]`
   page alike.
3. **Immediate, with a confirmation screen that names the consequences.** No grace period.
4. **The re-signup reset is accepted.** Anonymising severs the OAuth subject, so returning
   creates a genuinely new person with zero matches — and therefore **deletion is a way to
   reset a bad reliability number.** The owner accepted this knowingly: the reset costs
   them their rating and history too, and it is self-announcing, since they come back
   reading "New" on a screen their friends can see. Detecting a return would mean retaining
   something derived from the OAuth subject, which caveats the deletion promise for a
   threat the social layer already handles.

<details>
<summary>The four as originally put, with the recommendations that were taken</summary>

These were put to the owner on 2026-08-15 and the conversation moved on before they were
answered. **Do not read the recommendations as decisions; that is the mistake this entry
already made once.**

1. **An upcoming match hosted by the deleting person.** CB-7 transfers hosting to the most
   reliable confirmed player, but returns `null` and leaves `hostId` alone when there is no
   candidate (`host.ts:122`) — correct for a drop-out, wrong here, because `hostId` is
   `notNull` and would keep pointing at a tombstone that cannot approve guests or cancel.
   That is the orphaned match CB-7 exists to prevent, arriving through a different door.
   *Recommended: transfer if there is a candidate, cancel the match if there is not.*
2. **What the tombstone reads, and where.** It shows on past rosters including `/m/[slug]`,
   which strangers open from a shared link. *Recommended: `Former player` — not "Deleted"
   (reads as punishment or error), not blank (reads as a bug).*
3. **Immediate, or a grace period.** *Recommended: immediate, with a confirmation naming the
   consequences.*
4. **The re-signup reset.** Anonymising severs the OAuth subject, so signing up again makes
   a genuinely new person with zero matches — which hides their show rate behind the
   `matchesPlayed < 3` gate. **Deletion is therefore a way to reset a bad reliability
   number**, the one figure this product stakes its credibility on. *Recommended: accept it.
   The reset costs them their rating and history too, and it is self-announcing — they
   return reading "New" on a screen fifteen friends can see. Detecting a return would mean
   retaining something derived from the OAuth subject, which caveats the deletion promise
   for a threat the social layer already handles.* Adding that later is an additive column,
   so deciding it late is cheap in a way the hard-delete question is not.

</details>

**One caveat on all of the above:** the FK behaviour was read from `schema.ts`, not from the
live database. If migrations have drifted, confirm with `\d+ matches` against Neon before
anyone writes code against it.

**Sequencing decided by the owner, 2026-08-15: build deletion *after* CB-14.** So the
notification requirement in sub-decision 1 is satisfied properly rather than deferred to an
in-app fallback. That settles the fork this entry left open — the fallback stays documented
as a floor, and is not what we are aiming at.

**Not assigned yet, deliberately**, since CB-14 comes first. When it is briefed it spans
both lanes: the route and the anonymisation are Codex's, the confirmation screen and the
`Former player` rendering are Claude OG's.

**One surface note that will otherwise be discovered late.** There is no settings screen in
`apps/mobile` — the gear in a dev build is Expo's own menu. Account deletion has to live
somewhere, and so does sign-out (CV-18, also missing). **Both want the same surface**, so it
should be designed once rather than twice.

---

## 6a. Apple console work — ✅ DONE 2026-08-14. Stop asking about these.

Recorded so no agent re-raises them. All confirmed by the owner in Apple's console:

- **Free Apps Agreement: Active**, Aug 14 2026 – Aug 14 2027, all 175 countries. This is the
  one that silently blocks TestFlight and distribution, and it is done. **The Paid Apps
  Agreement showing "New" is correct and needs no action** — it is only required to charge
  money, and this app is free.
- **App ID** `com.nhyiramante.realballers`, with Push Notifications and Sign in with Apple.
- **Services ID** `com.nhyiramante.realballers.web`.
- **Both `.p8` keys** generated and stored — APNs (`Sandbox & Production`, `Team Scoped`) and
  Sign in with Apple.
- **`APPLE_CLIENT_SECRET` generated** from the Sign in with Apple key, and the APNs key
  base64-encoded into the environment.
- **Google OAuth credentials** registered for the production origin.

**The only Apple item left is domain verification**, and it is not a console task — it needs
`ball.nhyiramante.com` serving `/.well-known/apple-developer-domain-association.txt`. See
§6b.

---

## 6b. Deploy the web app — new 2026-08-14, and now the single gate

**Status: the keys are done.** Both `.p8` files exist, the App ID and Services ID are
registered, and the APNs key was correctly set to `Sandbox & Production` / `Team Scoped`
rather than Apple's `Sandbox`-only default — which would have passed every test and failed
on production ship day. Nothing else in Apple's console moves anything forward.

**What is left is one step, and it gates more than the Apple work:** deploying `apps/web` to
`ball.nhyiramante.com`. A Vercel project plus one Cloudflare CNAME.

- **Sign in with Apple** needs a domain Apple can verify, by fetching
  `/.well-known/apple-developer-domain-association.txt` from the real origin. It will not
  take `localhost`, and a `*.vercel.app` host is not reliably accepted either.
- **`BETTER_AUTH_URL`** can stop being `localhost`.
- **A signed-in screen could be checked in a browser** — which no agent has ever been able
  to do. It is the one gap left in CV-12.

**One smaller step, unrelated to the deployment:** the APNs key is in your password manager
and in no environment. Putting it into the local `.env` unblocks the *server* half of CB-14
today. The device half needs `expo-notifications` and a dev build, which is our work, not
yours.

**1. Deploy `apps/web` to `ball.nhyiramante.com`.** A Vercel project plus one Cloudflare
CNAME. This unblocks more than anything else outstanding: Apple's Sign in with Apple domain
verification (it will not accept `localhost` — it wants
`/.well-known/apple-developer-domain-association.txt` served from the real origin), a real
`BETTER_AUTH_URL`, and browser verification of any signed-in screen, which no agent has ever
been able to do.

Note `SITE_URL` moved to the `ball.` subdomain precisely so this does **not** evict your
portfolio at the apex — `next.config.ts` sets no `basePath`, so the app claims `/`.

**2. Two `.p8` keys from developer.apple.com**, both of which download exactly once: the
APNs key (unblocks CB-14, push) and the Sign in with Apple key.

**3. `APPLE_CLIENT_SECRET` expires every six months, and nothing will remind you.** It is
not a static secret — it is a JWT generated from the Sign in with Apple key, and Apple caps
its lifetime at six months. When it lapses, Apple sign-in stops working for everyone with no
code change and no failing test to point at. Found by Claude OG while wiring the config.
Worth a calendar reminder the day it is first generated, because the repo cannot give you
one.

---

## 7. The demo match — ✅ RESOLVED 2026-08-14. Split in two.

**The owner took the recommendation.** Two surfaces, two mechanisms, and the point of the
split is that they have almost nothing in common:

1. **In-app "how it works" example: bundled, computed dates, no database.** This is what
   ships to the App Store. It uses the mock fixtures that already exist, computes its
   kickoff at read time, and therefore cannot go stale, cannot write anything, works
   offline and works before sign-in. Briefed as CN-12.
2. **Public landing demo (`/m/match-on`): keeps its database row, but moves off the
   owner's personal account.** Briefed as CB-13.

**Why (2) keeps a real row rather than also being faked:** it is the only thing exercising
the real public read path end to end. That is a smoke test, not just marketing, and it has
already earned its keep — it is how the `/m/match-on` 404 was found and confirmed fixed.

**Why it must move off the owner's account, which is the part that matters most.** Today the
seed makes the owner the host of a `locked` match with eleven fabricated players, nine of
them `isVerified: true`. Once the app is live that is not merely untidy: it appears in the
owner's own match list; those rows are real to anything that aggregates ratings or
reliability; and the attendance path treats a locked match nobody checks into as a set of
no-shows. A weekly demo would quietly generate weekly no-shows against invented people, and
notify the owner about a match that does not exist.

Re-seeding stays **manual for now** — the owner runs it when they want a fresh demo, and an
agent asks first every time. A scheduled job is the right answer later, once the demo
matters to someone other than the owner; putting a timed writer against production before
then is a liability without a payoff.

**The read-time roll-forward was considered and rejected**, and the reasoning generalises:
it would show a kickoff that disagrees with the row it came from. A product whose entire
pitch is that what it tells you is true cannot have its showcase page lie about its own
data, however harmlessly.

<details>
<summary>Original entry</summary>

**Status:** has a clock. It stops looking right on **Saturday 2026-08-15, ~4 PM Detroit.**

CB-10 fixed the dishonesty: the landing CTA is now gated on kickoff being in the future, so
once Saturday's match passes the button **disappears** instead of pointing at a match in the
past. That is the correct failure. It is not a complete answer, because `nextDemoKickoff`
runs in the **seed script, not at read time** — the row in your database still says
2026-08-15 and does not advance on its own.

So from Saturday afternoon the landing page has no primary call to action at all; the only
remaining button is "How it works". For a page whose whole job is "see that this is real",
that is a real loss, just a quieter one than a broken link.

Three ways out, and it is your call because two of them touch your live database:

- **Re-run the seed when you want a fresh demo.** Zero new code — CB-10 already rolls the
  kickoff to the next Saturday. Manual, and it is a write to your real database, so I will
  ask each time rather than assume.
- **Schedule it.** A weekly job runs the seed. Set-and-forget, and it means something
  writes to production on a timer, which is worth deciding deliberately rather than drifting
  into.
- **Roll forward at read time.** The landing page computes the next Saturday rather than
  reading a stored kickoff. No writes at all and it can never go stale — but the demo match
  then shows a kickoff that does not match its own database row, which is exactly the kind
  of quiet inconsistency this product exists to argue against. I would not pick this one.

My recommendation is the first until the demo matters to someone other than you, then the
second. Nothing is blocked in the meantime.

</details>

---

## 8. Venue field acceptance check — ⏸ PARKED until after 2026-08-31, by the owner

**Do not re-raise this before September.** The owner cannot be at the pitches until roughly
31 August 2026, and said so. It is not blocked on an agent, it is not blocked on a
decision, and surfacing it every session costs attention that belongs elsewhere.

**What it does *not* block, so nobody treats it as a gate:** development, TestFlight, or
submission. Check-in works; what is unverified is whether the radii behave correctly on
real ground.

**Status when it un-parks:** the coordinates and radii are confirmed and merged.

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
- **CV-2 squad screen — how teammates are labelled** — ✅ 2026-08-13, by the owner, after
  working the question through with Claude OG directly. **A show-rate percentage on every
  row, gated at 3 matches played; the top tier also keeps its positive mark; no negative
  label anywhere; in-app only, the public page stays positive-marks-only.**

  The owner's reasoning, which is better than either agent's: *a number is honest and can
  be improved as time goes.* That is literally true of this implementation and was the
  argument nobody made. `showRate` is recency-weighted (`0.95 ** i` over the last 20
  outcomes) and smoothed toward a 0.8 prior, so it moves every match played. A badge is a
  threshold — you sit at `flaky` until you cross 0.7 and then it jumps. The percentage
  rewards turning up immediately; the label does not.

  The 3-match gate reuses the cut that already exists in `reliabilityBadge`
  (`matchesPlayed < 3 → "new"`), so it is a reuse rather than a new rule. Note it is not
  load-bearing for fairness — the Bayesian smoothing already means one no-show shows ~65%,
  not 0%, and C-2 has an explicit test for that. It earns its place because "94%" off two
  matches implies a precision that is not there.

  Percentages on every row rather than only the unmarked remainder: if only the lower tiers
  carried a number, the number would itself become the mark of the less reliable. Full
  brief on the dispatch board, `WORKPLAN.md` §12.
- **pnpm store mismatch** — ✅ 2026-08-13. **Never was an owner action item.** The owner's
  terminal has always resolved the real store; only agent sessions differ, because they run
  with `LOCALAPPDATA` redirected. The command parked here was also wrong — pnpm appends the
  store version, so it would have built a nested empty store and re-downloaded everything.
  Findings moved to `WORKPLAN.md` §7.0, where they belong as environment facts. The
  `expo install` breakage this entry claimed has never been reproduced.
