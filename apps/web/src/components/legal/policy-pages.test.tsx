import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import CommunityStandardsPage from "@/app/community-standards/page";
import PrivacyPage from "@/app/privacy/page";
import SupportPage from "@/app/support/page";
import { PublicFooter } from "./public-footer";

describe("public policy pages", () => {
  it("states the implemented collection, processor, location, and deletion behavior", () => {
    const html = renderToStaticMarkup(<PrivacyPage />);

    for (const phrase of [
      "Apple and Google",
      "Vercel",
      "Neon",
      "Upstash QStash",
      "does not request or use background location",
      "Former player",
      "does not sell personal information",
    ]) {
      expect(html).toContain(phrase);
    }
  });

  it("makes reporting, blocking, and enforcement legible", () => {
    const html = renderToStaticMarkup(<CommunityStandardsPage />);

    expect(html).toContain("Report and block");
    expect(html).toContain("suspend an account");
    expect(html).toContain('href="/support"');
  });

  it("offers current beta help without inventing an unconfigured email", () => {
    const html = renderToStaticMarkup(<SupportPage />);

    expect(html).toContain("Send Beta Feedback");
    expect(html).toContain("Report player");
    expect(html).not.toContain("support@example");
  });

  it("links every public policy destination from the shared footer", () => {
    const html = renderToStaticMarkup(<PublicFooter />);

    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/support"');
    expect(html).toContain('href="/community-standards"');
  });
});
