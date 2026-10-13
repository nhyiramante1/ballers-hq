import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import { assertWebPushExport, wireWebPushHtml } from "../../../mobile/scripts/export-web.mjs";

/**
 * **Web app phase 1 (owner, 2026-10-05): the app's web build is served at /app, from the site's own
 * origin.** The app calls `/api` on its own origin, so this is what lets a match or squad link load.
 */
describe("the app at /app", () => {
  it("sends every /app screen to the app's single page, after real files", async () => {
    const rewrites = await nextConfig.rewrites?.();
    // An array is Next's afterFiles list: public/app's scripts and assets are matched before it.
    expect(Array.isArray(rewrites)).toBe(true);
    expect(rewrites).toEqual([
      { source: "/app", destination: "/app/index.html" },
      { source: "/app/:path*", destination: "/app/index.html" },
    ]);
  });

  it("exports the app into the site before every site build", () => {
    const web = JSON.parse(readFileSync("apps/web/package.json", "utf8")) as { scripts: Record<string, string> };
    const mobile = JSON.parse(readFileSync("apps/mobile/package.json", "utf8")) as { scripts: Record<string, string> };
    expect(web.scripts.build).toBe("node ../mobile/scripts/export-web.mjs && next build");
    // Not a script in the app's own package.json: Expo's live-update fingerprint hashes those scripts,
    // and adding one changed build 20's runtime (caught 2026-10-05 before it shipped).
    expect(Object.values(mobile.scripts).join(" ")).not.toContain("export-web");
    const script = readFileSync("apps/mobile/scripts/export-web.mjs", "utf8");
    expect(script).toContain('export const WEB_BASE_URL = "/app";');
    expect(script).toContain('"../web/public/app"');
    expect(script).toContain("EXPO_WEB_BASE_URL: WEB_BASE_URL");
    expect(script).toContain("EXPO_PUBLIC_WEB_BASE_URL: WEB_BASE_URL");
  });

  it("fails an export that loses the push-only /app substrate", () => {
    const directory = mkdtempSync(join(tmpdir(), "ballers-web-export-"));
    try {
      writeFileSync(join(directory, "index.html"), '<html><head></head><body></body></html>');
      writeFileSync(join(directory, "manifest.webmanifest"), JSON.stringify({
        id: "/app/", scope: "/app/", start_url: "/app",
        icons: [{ src: "/app/icon-192.png" }, { src: "/app/icon-512.png" }],
      }));
      writeFileSync(join(directory, "service-worker.js"), 'self.addEventListener("push", () => {});');
      writeFileSync(join(directory, "icon-192.png"), "test");
      writeFileSync(join(directory, "icon-512.png"), "test");
      wireWebPushHtml(directory, { registrationEnabled: true });
      assertWebPushExport(directory, { registrationEnabled: true });

      writeFileSync(join(directory, "service-worker.js"), 'self.addEventListener("fetch", () => {});');
      expect(() => assertWebPushExport(directory, { registrationEnabled: true })).toThrow(/must not intercept/);
      rmSync(join(directory, "icon-512.png"));
      expect(() => assertWebPushExport(directory, { registrationEnabled: true })).toThrow(/missing icon-512/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("serves the push worker without a stale-cache lifetime", async () => {
    await expect(nextConfig.headers?.()).resolves.toEqual([{
      source: "/app/service-worker.js",
      headers: [{ key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" }],
    }]);
  });

  it("keeps the /app switches out of native builds and the live-update fingerprint", () => {
    const config = readFileSync("apps/mobile/app.config.ts", "utf8");
    expect(config).toContain("const WEB_BASE_URL = process.env.EXPO_WEB_BASE_URL;");
    expect(config).toMatch(/\.\.\.\(WEB_BASE_URL\s*\?\s*\{[\s\S]*?baseUrl: WEB_BASE_URL[\s\S]*?output: "single"[\s\S]*?\}\s*:\s*\{\}\)/);
  });

  it("returns web sign-ins to the requested app link, without changing native", () => {
    const signIn = readFileSync("apps/mobile/src/app/sign-in.tsx", "utf8");
    const matchLink = readFileSync("apps/mobile/src/app/m/[slug].tsx", "utf8");
    const squadLink = readFileSync("apps/mobile/src/app/s/[handle].tsx", "utf8");
    expect(signIn).toContain("webSignInCallbackURL(returnTo, process.env.EXPO_PUBLIC_WEB_BASE_URL)");
    expect(signIn).toMatch(/Platform\.OS === 'web'[\s\S]*?: undefined/);
    expect(matchLink).toContain("sharedLinkSignInHref(");
    expect(matchLink).toContain("`/m/${encodeURIComponent(slug)}`");
    expect(squadLink).toContain("sharedLinkSignInHref(");
    expect(squadLink).toContain("`/s/${encodeURIComponent(handle)}`");
  });
});
