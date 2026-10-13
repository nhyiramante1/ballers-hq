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
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_BASE_URL = "/app";

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = resolve(mobileRoot, "../web/public/app");

export function wireWebPushHtml(directory, {
  registrationEnabled = process.env.EXPO_PUBLIC_WEB_PUSH_REGISTRATION_ENABLED === "true",
} = {}) {
  const htmlPath = resolve(directory, "index.html");
  let html = readFileSync(htmlPath, "utf8");
  const head = [
    '<meta name="theme-color" content="#55d982"/>',
    '<link rel="manifest" href="/app/manifest.webmanifest"/>',
    '<link rel="apple-touch-icon" href="/app/icon-192.png"/>',
  ].join("");
  if (!html.includes('/app/manifest.webmanifest')) html = html.replace("</head>", `${head}</head>`);
  if (registrationEnabled && !html.includes('/app/service-worker.js')) {
    const registration = `<script>if('serviceWorker'in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/app/service-worker.js',{scope:'/app/'}).catch(function(){})})}</script>`;
    html = html.replace("</body>", `${registration}</body>`);
  }
  writeFileSync(htmlPath, html);
}

export function assertWebPushExport(directory, {
  registrationEnabled = process.env.EXPO_PUBLIC_WEB_PUSH_REGISTRATION_ENABLED === "true",
} = {}) {
  for (const name of ["index.html", "manifest.webmanifest", "service-worker.js", "icon-192.png", "icon-512.png"]) {
    if (!existsSync(resolve(directory, name))) throw new Error(`Web export is missing ${name}`);
  }
  const html = readFileSync(resolve(directory, "index.html"), "utf8");
  if (!html.includes('/app/manifest.webmanifest')) {
    throw new Error("Web export does not wire the /app manifest");
  }
  const registersWorker = html.includes('/app/service-worker.js');
  if (registersWorker !== registrationEnabled) {
    throw new Error(`Web export worker registration does not match the rollout flag (${registrationEnabled})`);
  }
  const worker = readFileSync(resolve(directory, "service-worker.js"), "utf8");
  if (/addEventListener\s*\(\s*["']fetch["']/.test(worker) || /\bcaches\s*\./.test(worker)) {
    throw new Error("Push worker must not intercept requests or own caches");
  }
  const manifest = JSON.parse(readFileSync(resolve(directory, "manifest.webmanifest"), "utf8"));
  if (manifest.id !== "/app/" || manifest.scope !== "/app/" || manifest.start_url !== "/app") {
    throw new Error("Web manifest is not confined to /app");
  }
  const iconSources = manifest.icons?.map((icon) => icon.src) ?? [];
  if (!iconSources.includes("/app/icon-192.png") || !iconSources.includes("/app/icon-512.png")) {
    throw new Error("Web manifest is missing its /app icons");
  }
}

export function runWebExport() {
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
  if (result.status !== 0) return result.status ?? 1;
  wireWebPushHtml(outputDir);
  assertWebPushExport(outputDir);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(runWebExport());
}
