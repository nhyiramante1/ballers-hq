# Open implementation questions

## F-1 — venue coordinates and nullable contract — ✅ RESOLVED 2026-08-12

- The owner confirmed coordinates for all three venues, so the nullable-coordinate
  question is moot: `lat`/`lng` stay non-null and neither `contract.ts` nor `schema.ts`
  needs to change. Frozen files stay frozen.
- Coordinates and per-venue `checkin_radius_m` values are in the F-1 brief in
  `WORKPLAN.md` §10. The radii deliberately differ from the 250 m schema default —
  120 m at Calvin because two pitches sit ~309 m apart, 220 m at Grandville because it
  is one site containing two fields.
- Remaining work is a field acceptance check, not a decision.

## 1.12 — native image sharing

- Blocking dependency: Expo SDK 57 requires `expo-sharing` (recommended `~57.0.11`) plus a direct `expo-file-system` dependency (recommended `~57.0.1`). The environment rejected the networked installer.
- Action needed: install those SDK-compatible packages from `apps/mobile` with `pnpm exec expo install expo-sharing expo-file-system` after dependency installation is permitted.
- Link/text sharing is implemented and tested; only downloading, attaching, and deleting the temporary OG image remains.
