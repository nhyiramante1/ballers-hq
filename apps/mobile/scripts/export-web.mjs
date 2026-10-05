#!/usr/bin/env node
/**
 * **The app's web build for ball.nhyiramante.com/app — owner, 2026-10-05 (web app phase 1).**
 *
 * Exports the Expo app for the web into the site's `public/app`, so one Vercel deployment serves the site,
 * the server and the app from the same origin (the web app calls `/api` on its own origin by design).
 * `EXPO_WEB_BASE_URL` switches `app.config.ts` to a single-page build under `/app`;
 * `EXPO_PUBLIC_WEB_BASE_URL` gives the bundle the same path (the sign-in return address).
 * Written in Node rather than as an inline `VAR=… expo export` so it behaves the same on Vercel and on
 * Windows, where Git Bash would rewrite `/app` into a Windows path. Run by the site's build
 * (`apps/web` `build`), deliberately not listed in the app's `package.json` scripts: Expo's live-update
 * fingerprint hashes those, and listing it there would change build 20's runtime.
 */
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_BASE_URL = "/app";

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = resolve(mobileRoot, "../web/public/app");

rmSync(outputDir, { recursive: true, force: true });
const result = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", outputDir], {
  cwd: mobileRoot,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    MSYS_NO_PATHCONV: "1",
    EXPO_WEB_BASE_URL: WEB_BASE_URL,
    EXPO_PUBLIC_WEB_BASE_URL: WEB_BASE_URL,
  },
});
process.exit(result.status ?? 1);
