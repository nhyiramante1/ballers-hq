# App Store submission — the answers, in one place

**Purpose:** a crib sheet you can keep open while filling forms, so nothing has to be reconstructed
from a chat scroll. Written 2026-08-23 against `main` at `4769c64`.

**Status of the code these answers describe:** Gate 1's implementation is complete and merged —
real geofenced check-in, the freeze mitigation, dev-surface removal on both apps, squad-level
timezone, the Teams control, moderation, and the policy pages. Tree green at 155 files / 1695 tests.

---

## 1 · App Privacy questionnaire

### First screen

> Do you or your third-party partners collect data from this app?

**Answer: Yes.**

The app stores your name, email, user id and push token in Neon indefinitely. Apple's own
definition in that dialog is *transmitting data off the device in a way that allows you to access
it for longer than necessary to service the request in real time* — which this does.

### Data types to tick

All of these are **Linked to the user**, purpose **App Functionality** only, and **not** used for
tracking.

| Apple category | Item | What it actually is |
|---|---|---|
| Contact Info | **Name** | account name from Apple/Google, plus the optional football nickname |
| Contact Info | **Email Address** | from the sign-in provider |
| Contact Info | **Other User Contact Info** | Snapchat handle |
| Identifiers | **User ID** | `users.id` |
| Identifiers | **Device ID** | APNs push token in `push_tokens` |
| User Content | **Other User Content** | squad names, match notes, guest names, ratings, vouches |
| Usage Data | **Product Interaction** | RSVPs, check-ins, attendance |
| Diagnostics | **Other Diagnostic Data** | sessions store `ip_address` and `user_agent` |

### The per-type wizard — four screens, same answers every time

**Confirmed against the live form 2026-08-23.** App Store Connect asks each data type an identical
sequence, and for this app every one of the nine gets the same answers:

```
1  Purposes            tick APP FUNCTIONALITY only. Leave Third-Party Advertising,
                       Developer's Advertising or Marketing, Analytics, Product
                       Personalization and Other Purposes unticked
2  Linked to identity  YES
3  Tracking examples   informational only -- Next
4  Used for tracking   NO -> Save
```

**The one tick that tempts you wrong is Product Interaction.** *Analytics* reads like the natural
home for RSVPs and check-ins. It is not: Analytics means **measuring** behaviour, and nothing here
measures it — the RSVPs and check-ins **are** the product. App Functionality is both the honest box
and the one that keeps an Analytics entry off the label that no SDK could justify.

**Verify by the Product Page Preview, not by reopening nine tiles.** It is generated from the
answers, so *Data Linked to You* listing six categories with **no *Data Used to Track You* section**
is proof the tracking answer came through as No on all nine at once.

**Publish only once all nine are set up**, and only against a binary the answers are true of —
Precise Location is honest from build 13 onward because that is the first binary containing
`expo-location`.

### Location — **Precise**

⚠️ **This answer changed.** Earlier in the build it was *Not Collected*, because `expo-location`
was not a dependency and the app could not read device location at all. **The geofence shipped and
is in build 13**, so the app now requests location permission and reads a real position.

- **Precise Location** → purpose **App Functionality** → **Linked: Yes** → **Tracking: No**
- **Not Coarse.** Apple's threshold is three decimal places, roughly 111 m, and the seeded venue
  radii are 120 / 120 / 220 m. Coarse resolution is the same size as the fence it would enforce.

Strictly, coordinates are used to compute a distance and are **not stored** — only the rounded
distance, accuracy, radius and a bypass flag are kept. A lawyer could argue that is not
"collection". **Declare it anyway:** the app shows an iOS location permission prompt, and a privacy
label saying no location is collected sitting beside a visible location prompt is exactly the
mismatch that generates reviewer questions.

### Answer "Not Collected" for

Health · Fitness · Financial Info · Contacts · Browsing History · Search History · Sensitive Info ·
Purchases · Photos or Videos · Audio Data · Gameplay Content · Customer Support · Other Data

*(The provider avatar is a URL, not an uploaded photo.)*

### Tracking

**"Data Not Used to Track You."** No advertising SDKs, no analytics SDKs, no data brokers — the
dependency lists of both apps were checked for `sentry`, `analytics`, `firebase`, `amplitude`,
`mixpanel`, `segment`, `facebook`, `appsflyer`, `adjust`, `bugsnag` and `datadog`. None present.

### One judgement call, flagged

`Other Diagnostic Data` for the session IP and user-agent is **defensible, not obviously correct** —
Apple's taxonomy has no explicit "IP address" type and some developers file it under Identifiers.
Either survives review. Diagnostics is the better fit because the data exists for session security
rather than to identify a device.

---

## 2 · Listing

### App name (≤30 characters)

**`Calvin Ballers`** — 14 characters. Matches `APP_NAME` in `config.ts`; no reason to change.

### Subtitle (≤30 characters)

| Option | Length | Note |
|---|---|---|
| **`Know who's actually coming`** | 26 | Your own tagline, and the product's actual thesis |
| `Pickup football, sorted` | 23 | |
| `Call ball. See who's in.` | 24 | |

### Keywords (100 characters, comma-separated, no spaces after commas)

```
pickup,soccer,football,squad,match,rsvp,lineup,5aside,campus,intramural,teams,kickabout,pitch
```

93 characters. Do not repeat the app name — Apple already indexes it. Swap `intramural` for
`college` if you want more US-search weight.

### Promotional Text (≤170) — **paste this**

Changeable later **without a new build or a review**, unlike the description. Use it for something
timely once term starts; this is the neutral opener.

```
See who is actually coming before you head to the pitch. Call a ball, get RSVPs that mean something, and turn up to teams that are already sorted.
```

*146 characters.*

### Description (≤4000) — **paste this**

```
Campus football, organised.

Calvin Ballers is for the group chat that can never work out who is actually turning up. Call a ball, and everyone sees the same thing: the pitch, the time, and exactly how many people are in.

CALL A BALL
Pick a venue, a kickoff time, and how many players you need. Your squad gets the call.

RSVPS THAT MEAN SOMETHING
In, out, or "in if we hit 10". Conditional RSVPs convert the moment enough others confirm, so nobody has to chase anyone.

THE MATCH LOCKS ITSELF
Hit the number and the match locks. Everyone's place is confirmed and the "are we still on?" messages stop.

BALANCED TEAMS
Teams and a formation, built from the players who actually confirmed and balanced on their ratings. Drag anyone anywhere if you would rather sort it yourself.

CHECK IN AT THE PITCH
Check in when you arrive to confirm you turned up. Your location is used once, at that moment, only to confirm you are at the venue. Never in the background.

RATINGS AND RELIABILITY
Rate the people you played with after the match, anonymously. Over time everyone builds a show rate, so you know who turns up before you count on them.

SQUADS
Create a squad or find one to join. Invite players, appoint managers, or make the squad private so it stays invite-only.

GUESTS
Bringing someone who is not on the app? Hosts approve guests, and they count toward the numbers like everyone else.

SHARE A MATCH
Send a link to anyone. They see the match, the venue and who is in, without needing an account.

Free. No ads. No in-app purchases.

Calvin Ballers is an independent app made by a student. It is not affiliated with, endorsed by, or sponsored by Calvin University.
```

*1,667 characters.* The last line is the affiliation disclaimer — **the listing is where most people
meet the name, so it does the most work here.** The location sentence is deliberate too: a reviewer
reading "location" in a sports app wants to know it is not background tracking, and the description
answering it before they ask costs nothing.

### Screenshots — the only asset that blocks submission

**Required size on this form: iPhone 6.5" — `1242 × 2688` portrait.** Upload at least 3; **the
first 3 are what appears on the install sheet**, so order them by what sells the app, not by app
navigation order. iPad and Apple Watch tabs can stay empty — the app does not support them
(`supportsTablet: false`).

**Take them from `Browse as guest`.** The fictional world is already populated, so no real person
appears and no squad is identifiable. This is also the fastest route — no seeding, no waiting for a
second player.

Suggested six, in this order:

| # | Screen | Why it earns the slot |
|---|---|---|
| 1 | **Home with a match on** — the hero card, counts, formation | The product in one image: a real ball, and who is in |
| 2 | **Match detail with RSVP** | The action everything else exists to serve |
| 3 | **Formation / lineup** | The most visually distinctive screen in the app |
| 4 | Squad — roster with reliability badges | Shows this is a group, not a solo tool |
| 5 | Profile — the jersey card | The identity surface, and the nicest thing on screen |
| 6 | Rate teammates | Closes the loop the show rate depends on |

**Take them from build 13**, the binary being submitted. Screenshots of a build you did not ship is
a Guideline 2.3 problem (accurate metadata).

### App Previews

`0 of 3` and **leave it there.** A video is optional, and a bad one costs more than none.

### The rest of the listing

| Field | Value |
|---|---|
| **Support URL** | `https://ball.nhyiramante.com/support` |
| **Marketing URL** | `https://ball.nhyiramante.com` — optional, and you have a real landing page, so use it |
| **Version** | `1.0` |
| **Copyright** | `2026 Nhyira Mante` |
| **Routing App Coverage File** | Skip — that is for turn-by-turn navigation apps |
| **App Clip / iMessage App** | Skip both |
| **Game Center** | Leave unchecked |
| **In-App Purchases** | None |
| **Category** | Sports |
| **Price** | Free |
| **Availability** | United States — **plus Ghana if you want it.** No longer blocked by code: migration `0011` is applied and squads carry their own timezone. It is a territory tick now |
| **Release** | **Manually release this version** |

**Age rating:** answer honestly. The app carries user-generated names and squad names, and has
reporting, blocking and operator suspension — that combination is what Guideline 1.2 asks about, and
you can answer it truthfully.

---

## 3 · URLs and contacts

| Field | Value |
|---|---|
| Privacy policy URL | `https://ball.nhyiramante.com/privacy` |
| Support URL | `https://ball.nhyiramante.com/support` |
| Community standards | `https://ball.nhyiramante.com/community-standards` |
| Support email | `nhyiramante1@gmail.com` |

The support page now carries a real `mailto:` — it previously pointed at a portfolio site with no
way to reach anyone, which is a rejection risk on the support URL. Privacy and community standards
both delegate to "the contact method on the support page", so all three resolve to that mailbox.

---

## 4 · App Review Information — the form, field by field

**This section is the one that does not fit the app**, and the mismatch is not cosmetic.

### Sign-In Information — **leave "Sign-in required" unchecked**

The form asks for a **user name and password**. *Calvin Ballers has neither.* Authentication is
**Sign in with Apple and Google only** — `sign-in.tsx` offers those two and nothing else, and there
is no email/password path anywhere in the product. There is no credential that could be typed into
those boxes.

**Do not paste a Google account's password in there.** Google routinely blocks a sign-in from an
unfamiliar device and network, which is exactly what an App Review machine is, and a reviewer who
cannot get past a Google challenge files a Guideline 2.1 rejection for a login that "does not work".

**The app already has the answer, and it was built for this.** `Browse as guest` runs the entire
product against `createReviewFixtureState` — a complete fictional world of squads, players and
matches. Every screen and every action is reachable without an account. That is what makes the
credential fields unnecessary rather than merely inconvenient, and it must be stated in the Notes
so a reviewer finds it on the first screen instead of hunting for a login.

**Sign in with Apple also works with the reviewer's own Apple ID**, in one tap, creating a real
account. Say so — it costs nothing and answers the question before it is asked.

### Contact Information

| Field | Value |
|---|---|
| First / Last name | Nhyira Mante |
| Phone number | *(a number you will actually answer — Apple calls it for expedite requests)* |
| Email | `nhyiramante1@gmail.com` |

### Notes — paste this

**Corrected 2026-09-07.** The previous Notes said *"during review the venue check is relaxed"*.
Production check-ins require location verification.
the recording needed a check-in that genuinely verifies. Telling a reviewer a check would be relaxed
and then refusing them is the shape of the App Completeness rejection this submission already
received once.

> **No account is needed to review this app.** On the first screen, tap **"Browse as guest"**. That
> opens the complete app against a fictional squad — every screen, every action, nothing real.
>
> If you would rather use a real account, **Sign in with Apple** works with your own Apple ID in one
> tap. We deliberately provide no username/password because the app has no password login: Apple and
> Google are the only sign-in methods.
>
> **What a single reviewer cannot produce, and why:** this is a group app. A match locks when enough
> people confirm, teams are generated from a confirmed roster, and reminders fire on a schedule
> before kickoff. One person cannot manufacture a second player, a lock, or a scheduled
> notification. The guest world is pre-populated so all of it can be seen without waiting.
>
> **Location** is requested only when a player taps Check in, and only to confirm they are at the
> match venue. It is never collected in the background.
>
> **In the guest world, check-in works from wherever you are** — it is fictional data and there is
> no real venue to stand at, so the venue check does not apply. That is the path we recommend for
> reviewing this feature.
>
> On a real account the venue check is enforced, because confirming that somebody actually turned up
> is the point of the feature. A reviewer signing in with their own Apple ID starts with an empty
> account and no match, so there is nothing to check in to.
>
> **Account deletion** is in the app: Profile → Account → Delete account. It removes the account and
> its data, and the session is refused immediately afterwards.
>
> **Notifications** are match-related only — a match filling, a lineup becoming final, a reminder
> before kickoff. There is no marketing push.

### Attachment

Optional, and skip it. A demo video is worth attaching **only** if review comes back asking how a
group behaviour works — that is the one thing screenshots cannot show.

### App Store Version Release — **keep "Manually release this version"**

Already selected in the form, and it is the right choice for a reason beyond caution:
Production check-ins require location verification.
be turned **off** before real players rely on it. Manual release is what puts that switch between
approval and availability instead of after it.

---

## 5 · Copyright and the app name

### The ASC copyright field — required, and currently unrecorded

App Information asks for **Copyright**. Apple's format is a year and the rights holder, with no
symbol:

```
2026 Nhyira Mante
```

Use the legal person or entity that owns the work. If a company is ever formed for this, that field
changes and the App Store listing is the record of who owns the app.

### A copyright page on the site — worth it, and it is not the same question

`ball.nhyiramante.com` serves privacy, support and community standards. A copyright/terms page is
**not required by Apple** for a free app with no subscriptions, so this is a product decision rather
than a submission blocker. What makes it worth writing is user-generated content: squad names, match
notes, guest names and ratings are all written by players, and nothing currently states who owns
them, what you may do with them, or that you may remove them. Community standards says what is *not
allowed*; it does not say who owns what.

### "Calvin" — the real question is affiliation, not the word

**This is worth taking seriously and I am not a lawyer; treat the below as what to check rather than
an answer.**

The risk is **not** that a university name is unusable. It is that an app called *Calvin Ballers*,
serving Calvin students, can read as an **official or endorsed** Calvin University app. Trademark
law generally permits naming an institution to describe who something is for; what it does not
permit is implying sponsorship. Apple has its own version of this in **Guideline 5.2.1**, and a
reviewer who believes the app trades on an institution's name can ask for proof of permission.

**What actually reduces the risk, in order of effort:**

1. **Use no Calvin marks** — no university logo, no crest, no official colour scheme, nothing that
   makes the resemblance visual as well as verbal. Check the icon and the screenshots against this.
2. **State the negative, plainly**, in the App Store description and on the support page: *"Not
   affiliated with, endorsed by, or sponsored by Calvin University."* A disclaimer does not defeat a
   trademark claim on its own, but it is the difference between a misunderstanding and a
   representation.
3. **Read Calvin's trademark/licensing policy.** Most universities publish one and many permit
   student and unofficial use with conditions. That page is the fastest way to a real answer.
4. **Ask them.** A short email to the university's marketing or licensing office costs a week and
   settles it permanently — worth doing *before* the name is on the store, because renaming after
   launch costs the identity you have built.

**Renaming is cheap if it comes to that, and worth knowing now:** `APP_NAME` is a single constant in
`packages/shared/src/config.ts` and everything user-facing derives from it. **`BUNDLE_ID` is
permanent** once the app exists in App Store Connect — but it is already `com.nhyiramante.realballers`
and says nothing about Calvin, so a rename would not force a new app record.

---

## 6 · Things to say out loud before submitting

Production check-ins require location verification.
at the pitch can exercise the flow. The app now says so on screen when a check-in was recorded
without a location check. **Before the release candidate**, set it `false`, redeploy, and watch a
check-in **refused from outside the radius** — an on-site success cannot distinguish a working
geofence from the prefilled-coordinate behaviour it replaced.

**The match-detail freeze is mitigated, not proven fixed.** Gate 1's row stays open deliberately.
The build 13 device pass is its test, and lineup gesture diagnostics ship with it.

**No mobile screen is rendered by any test.** CV-56, still deliberate. Everything visual in this
release has been verified by eye or not at all.
