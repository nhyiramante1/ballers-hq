import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MOBILE = (...parts: string[]) => join(process.cwd(), "apps", "mobile", "src", ...parts);
const readMobile = (...parts: string[]) => readFileSync(MOBILE(...parts), "utf8");

describe("organiser Account wiring", () => {
  it("uses the trimmed Account as the organising third tab", () => {
    const source = readMobile("app", "(tabs)", "profile.tsx");
    expect(source).toContain("showsPlayerSettings(appMode) ? <ProfileScreen /> : <AccountScreen asTab />");
  });

  it("hides player-only fields during organiser setup as well as in Account", () => {
    expect(readMobile("app", "onboarding.tsx")).toContain("playerFields={!organising}");
    expect(readMobile("app", "account.tsx")).toContain("playerFields={showsPlayerSettings(appMode)}");
  });

  it("uses the same mode-aware label in native and web tab bars", () => {
    for (const file of ["app-tabs.tsx", "app-tabs.web.tsx"]) {
      expect(readMobile("components", file)).toContain("{accountTabLabel(appMode)}");
    }
  });
});
