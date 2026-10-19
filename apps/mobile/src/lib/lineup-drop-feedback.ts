// The drop haptic (#298) needs expo-haptics, a native module that changes the build 20
// fingerprint, so it waits for the next native build. Until then a drop is visual only.
export function lineupDropFeedback(): void {}
