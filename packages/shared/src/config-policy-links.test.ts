import { describe, expect, it } from "vitest";

import {
  COMMUNITY_STANDARDS_URL,
  PRIVACY_URL,
  SITE_URL,
  SUPPORT_URL,
} from "./config";

describe("public policy links", () => {
  it("stay on the canonical app origin", () => {
    expect(PRIVACY_URL).toBe(`${SITE_URL}/privacy`);
    expect(SUPPORT_URL).toBe(`${SITE_URL}/support`);
    expect(COMMUNITY_STANDARDS_URL).toBe(`${SITE_URL}/community-standards`);
  });
});
