import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * `next/link` resolves its own React copy under `node_modules/next/node_modules/react` and reads
 * router context on render, so `renderToStaticMarkup` outside a Next request sees a null
 * dispatcher and throws. These suites assert the HTML these pages produce, not Next's client
 * navigation, so the link is stubbed to the anchor it degrades to anyway — which keeps the
 * assertions about hrefs and copy exactly as true as they were before CV-103's link change.
 */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    <a href={href} {...rest}>{children as never}</a>,
}));

import CommunityStandardsPage from "@/app/community-standards/page";
import CopyrightPage from "@/app/copyright/page";
import PrivacyPage from "@/app/privacy/page";
import SupportPage from "@/app/support/page";
import { PublicFooter } from "./public-footer";

describe("public policy pages", () => {
  it("states the implemented collection, processor, location, and deletion behavior", () => {
    const html = renderToStaticMarkup(<PrivacyPage />);

    for (const phrase of [
      "Nhyira Mante is the data controller",
      "Apple and Google",
      "Vercel",
      "Neon",
      "Expo",
      "Apple MapKit",
      "Upstash QStash",
      "does not request or use background location",
      "reads the device location once",
      "saved pitch record includes its coordinates and who added it",
      "does not keep a separate device-location reading or a user movement history",
      "optional social platform and handle",
      "app build when supplied",
      "pending invitation from their squad",
      "Individual ratings remain hidden during the rating window",
      "individual scores are not shown",
      "Pending squad invitations addressed to the account are closed",
      "Invitations the person sent on a squad&#x27;s behalf remain available",
      "replaces the email and identifying account/profile names with anonymous placeholders",
      "pending organiser offers to the deleted account are cleared",
      "Former player",
      "does not sell personal information",
      "Legal bases in the UK and European Union",
      "Standard Contractual Clauses",
      "UK Addendum",
      "Your UK and EU rights",
      "UK Information Commissioner",
      "at least 16",
    ]) {
      expect(html).toContain(phrase);
    }
    expect(html).toContain('href="mailto:nhyiramante1@gmail.com"');
    expect(html).toContain("September 29, 2026");
  });

  it("makes reporting, blocking, and enforcement legible", () => {
    const html = renderToStaticMarkup(<CommunityStandardsPage />);

    expect(html).toContain("Report and block");
    expect(html).toContain("suspend an account");
    expect(html).toContain('href="/support"');
  });

  it("names the app's own feedback row without inventing an unconfigured email", () => {
    const html = renderToStaticMarkup(<SupportPage />);

    expect(html).toContain("Report a bug or ask for something");
    expect(html).toContain("Report player");
    expect(html).not.toContain("support@example");
  });

  it("separates copyright ownership from university independence", () => {
    const html = renderToStaticMarkup(<CopyrightPage />);

    expect(html).toContain(">Independence</h2>");
    expect(html).toContain("independent app made by a student");
    expect(html).toContain("Calvin University or any other school");
    expect(html).toContain("University names, trademarks and logos belong to their owners");
    expect(html).toContain("software, design, artwork and written content");
    expect(html).not.toContain("artwork, name and written content");
  });

  it("links every public policy destination from the shared footer", () => {
    const html = renderToStaticMarkup(<PublicFooter />);

    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/support"');
    expect(html).toContain('href="/community-standards"');
  });
});
