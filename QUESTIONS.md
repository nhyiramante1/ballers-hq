# Open implementation questions

## F-1 — venue coordinates and nullable contract

- Blocking files: `packages/shared/src/contract.ts` and `packages/db/src/schema.ts` are frozen and both require numeric `lat`/`lng`, while F-1 requires fixture venues with `null` coordinates.
- Decision needed: provide verified coordinates for Phi Chi, Grandville High School, and DeVos Field, or explicitly authorize a nullable-coordinate contract/schema change and define how check-in behaves until a venue is verified.
- No coordinates will be guessed; the 250 m geofence makes an approximate pin unsafe.

## 1.12 — native image sharing

- Blocking dependency: Expo SDK 57 requires `expo-sharing` (recommended `~57.0.11`) plus a direct `expo-file-system` dependency (recommended `~57.0.1`). The environment rejected the networked installer.
- Action needed: install those SDK-compatible packages from `apps/mobile` with `pnpm exec expo install expo-sharing expo-file-system` after dependency installation is permitted.
- Link/text sharing is implemented and tested; only downloading, attaching, and deleting the temporary OG image remains.
