# Running Campus Ball locally

**Written 2026-08-24 for the owner**, because an agent-started dev server dies with the agent's
session and you should not have to ask for one. Everything below is verified against this worktree,
including the parts that look broken and are not.

---

## The two servers

Run these from `C:\Users\nhyir\Experiments\campus-ball-og`. Each needs its own terminal — they stay
in the foreground.

### The phone app, in a browser

```bash
pnpm --filter @campus-ball/mobile exec expo start --web --port 8091
```

**→ http://localhost:8091**

This is the app that becomes the iOS build. It is what you want for almost everything.

### The web app

```bash
pnpm --filter @campus-ball/web dev --port 3001
```

**→ http://localhost:3001**

The public match pages (`/m/<slug>`), the policy pages, and the signed-in web experience.

### The app on a real phone

```bash
pnpm --filter @campus-ball/mobile exec expo start
```

Scan the QR code with the Expo Go app or a dev build. **Only this path can test anything native** —
push notifications, real GPS, Sign in with Apple.

---

## Four things that look like bugs and are not

**1 · The phone app takes about 90 seconds on its first load. The web app takes ten.** Both numbers
measured in this worktree, and the gap is the thing worth knowing:

```
mobile (8091)   terminal says "Waiting on http://localhost:8091" almost at once, then Metro
                compiles the whole app on the first request — roughly 90s before the page
                answers at all. A blank page for a minute and a half is normal
web (3001)      "Ready in 9.6s", and /privacy answered in 2s after that
```

So a silent mobile server is usually still bundling; a silent web server after fifteen seconds is
actually wrong. Subsequent loads on both are fast.

**2 · Sign-in does not work at localhost, on purpose.** `sign-in.tsx` detects that no
`EXPO_PUBLIC_API_URL` is set and says so rather than failing obscurely. The `404` on
`/api/auth/get-session` in the console is that same expected condition. **Use "Browse the demo
app"** — it runs the whole app against an in-memory mock and reaches nearly every screen.

**3 · Reloading the browser wipes the demo.** The mock lives in memory, so a refresh resets you to
the entry screen and any match you created is gone. **Navigate with the app's own Back button**, not
the browser's reload. This has produced false bug reports before — a rating "resetting" that had
actually saved.

**4 · Report and Block appear to do nothing in the browser.** `Alert.alert` is an empty function in
react-native-web:

```js
class Alert { static alert() {} }
```

So the confirmation dialog never appears. The report **is** submitted (and is idempotent); the block
confirmation cannot be reached at all because the confirm button lives inside the invisible dialog.
**Both work correctly on a real device.** Do not judge these two flows from the browser.

---

## Where to find the recent work

| To see | Go |
|---|---|
| The jersey player card | Demo → **Profile** |
| The nickname / number prompts on the shirt | Profile → **Account** → set or clear the football nickname and shirt number |
| The manager badge | Demo → **Squad** → **Members** |
| RSVP tone, and the re-join button | A match → **I'm out**, then look at the three RSVP options |
| The stay-in escape | A match **you host** → **I'm out** → it sits above the successor list |
| The walkthrough | Only in **real** mode after setup — the demo path cannot reach it |
| The founding "OG" badge | Needs a completed check-in first; see below |

### The OG badge specifically

It is deliberately invisible until earned. Two conditions, both required:

1. the account was created before `FOUNDING_MEMBER_CUTOFF`, and
2. a check-in has completed, which stamps `ogBadgeRevealedAt` once and fires the reveal popup.

Production check-ins require location verification.
you can exercise the whole reveal without going to a pitch.

---

## Checks before you push anything

```bash
# every workspace, from the repo root
pnpm -r --parallel typecheck

# authors — the fast projects, in parallel
pnpm test:fast

# when you touch the database
pnpm test:db

# the merge seat, before a build — collection parity, then everything
pnpm test:release
```

**`--no-file-parallelism` is retired (2026-09-10).** It existed because the database tests contend
for one shared database (CN-18). **The `database` project now serialises exactly those tests in
config (`maxWorkers: 1`)**, so the fast projects can run in parallel and the flag only throws that
speed away.

**Name any test that touches the database `*.database.test.ts`.** A database test in a fast project
runs in parallel and contends. `pnpm test:collection` catches a file that no project collects — **not
one that sits in the wrong project.**

Current baseline: **209 files, 2098 tests in about 85 s; four typechecks clean.**

---

## If a port is stuck

An agent-started server can outlive its session and hold the port. Find and stop it:

```bash
netstat -ano | findstr :8091
taskkill /PID <the-pid> /F
```

Or just use a different port — nothing depends on 8091 except habit and
`.claude/launch.json`.
