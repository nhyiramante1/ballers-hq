/// <reference types="expo/types" />

// Expo emits an identical reference into expo-env.d.ts on first `expo start`, but its
// template gitignores that file — so on a fresh clone `pnpm typecheck` would fail on the
// template's own `*.css` imports until someone booted Metro. This committed file supplies
// the same ambient declarations unconditionally. Harmless if expo-env.d.ts also exists;
// duplicate triple-slash references are deduplicated.
