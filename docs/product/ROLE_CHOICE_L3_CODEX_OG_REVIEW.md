Status: accepted with fixes

# L3 role choice — Codex OG review

**Reviewer:** Codex OG · **author:** Claude OG · **reviewed tip:**
`claude-og/role-choice-l3@3279711` · **review branch:** `codex-og/review-role-choice-l3`.

## Verdict

The L3 role choice is ready. The organiser option says “I’ll only organise” and explicitly says the
person will not play; both role cards carry named previews; Browse as guest reaches `/welcome` on
every entry; and a real account is asked only while the server states `appModeChosen: false`.

The review adds two missing reachability/rendering witnesses: it invokes the real Browse button and
proves the delayed navigation reaches `/welcome`, and it proves both preview labels render on the
role-choice screen. No production behavior changed in review.

## Independent mutations

- Changing `GUEST_ENTRY_ROUTE` from `/welcome` to `/` failed the Browse-button navigation witness.
- Emptying both `previewLabel` values failed the rendered-screen witness.
- Reverting the organiser copy to “I’ll organise” and removing “won’t be playing” failed the role
  separation witness.
- Making `needsRoleChoice` always return true failed the answered-real-account witness.

Every mutation was restored before the clean runs.

## Visual pass

The Expo web demo was opened through **Browse as guest**, which landed on the role choice. The Codex
in-app browser exposed a measured **319 × 1270 CSS-pixel viewport**, narrower than the requested 390
px check. At that stricter width both cards, both labelled previews, the Account → Mode path, and the
primary action were visible with no clipping or horizontal overflow. The player card remained the
single default selection and the organiser card remained one tap away.

## Verification

- Focused behavior, rendering, and guest-entry suites: 3 files / 19 tests passed.
- `pnpm typecheck`: all four scoped projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 306 files; 306 files / 3,221 tests passed in
  240.18 seconds.
- Home/away chair check: not applicable to this entry/role surface; it reads no match, squad-side,
  roster, viewer-chair, or authority projection. Guest and persisted-real-account paths were both
  checked instead.

