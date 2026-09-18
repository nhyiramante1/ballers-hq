export const DATABASE_EXPLICIT_FILES = new Set(["packages/db/src/testing.test.ts"]);

export function projectFor(path) {
  if (/^packages\/[^/]+\/src\//.test(path)) return "packages";
  if (path.startsWith("apps/web/src/")) return "web";
  if (path.startsWith("apps/mobile/src/")) return "mobile";
  return null;
}

export function isDatabaseNamed(path) {
  return /\.database\.test\.(?:ts|tsx)$/.test(path);
}

export function laneFor(path) {
  if (/\.concurrency\.test\.(?:ts|tsx)$/.test(path)) return "concurrency";
  if (isDatabaseNamed(path) || DATABASE_EXPLICIT_FILES.has(path)) return "database";

  const project = projectFor(path);
  if (project === "packages") return "packages-fast";
  if (project === "web") return "web-fast";
  if (project === "mobile") return "mobile-fast";
  if (path.startsWith("apps/web/scripts/")) return "live-explicit";
  return "unconfigured";
}
