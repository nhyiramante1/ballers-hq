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

### The rest of the listing

- **Category:** Sports
- **Price:** Free, no in-app purchases
- **Availability:** United States — **plus Ghana if you want it.** No longer blocked by code:
  migration `0011` is applied and squads carry their own timezone. It is now a territory tick.
- **Age rating:** complete honestly. The app carries user-generated names and squad names, and has
  reporting, blocking and operator suspension — that combination is what Guideline 1.2 asks about,
  and you can answer it truthfully.
- **Release:** manual, not automatic.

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

## 4 · Reviewer package

- **Dedicated review account** with seeded squads and matches. Keep it, the backend and its data
  live for the whole review.
- **Review Notes** must give exact steps for: sign in, open the seeded match, RSVP, the guest flow,
  lineup, notifications, and account deletion. **Explain the multi-participant behaviour** — a lone
  reviewer cannot manufacture a second player, a lock, or a scheduled reminder.
- **Screenshots:** 5–6 iPhone, fictional identities only. Suggested order — Home, match/RSVP,
  lineup, Squad, Call Ball, Profile/Account.

---

## 5 · Things to say out loud before submitting

Production check-ins require location verification.
at the pitch can exercise the flow. The app now says so on screen when a check-in was recorded
without a location check. **Before the release candidate**, set it `false`, redeploy, and watch a
check-in **refused from outside the radius** — an on-site success cannot distinguish a working
geofence from the prefilled-coordinate behaviour it replaced.

**The match-detail freeze is mitigated, not proven fixed.** Gate 1's row stays open deliberately.
The build 13 device pass is its test, and lineup gesture diagnostics ship with it.

**No mobile screen is rendered by any test.** CV-56, still deliberate. Everything visual in this
release has been verified by eye or not at all.
