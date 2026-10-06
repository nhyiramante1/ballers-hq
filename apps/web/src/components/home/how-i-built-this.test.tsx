import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  BALLERS_HQ_DEEP_DIVE_URL,
  HowIBuiltThis,
} from "./how-i-built-this";

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: Record<string, unknown>) => (
    // The component contract is what matters here; Next's image optimizer has its own suite.
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} />
  ),
}));

const html = () => renderToStaticMarkup(<HowIBuiltThis />);

describe("How I built this", () => {
  it("opens the live Ballers HQ deep dive from a real browser-window preview", () => {
    const html = renderToStaticMarkup(<HowIBuiltThis />);

    expect(html).toContain(`href="${BALLERS_HQ_DEEP_DIVE_URL}"`);
    expect(html).toContain("nhyiramante.com/projects/ballers-hq");
    expect(html).toContain("/projects/ballers-hq-preview.webp");
    expect(html).toContain("How I built this");
    expect(html).toContain(
      "Ballers HQ is the app I built so pickup football games actually happen.",
    );
    expect(html).not.toContain("—");
  });

  /** Owner, 2026-10-06: what went into building this is the page's main focus. */
  it("is the first thing on the public home page, then the pitch, the example match and how it works", () => {
    const source = readFileSync(
      new URL("../../app/page.tsx", import.meta.url),
      "utf8",
    );
    const signedOut = source.slice(source.indexOf("getDemoMatchHref(getDb())"));
    const order = ["<HowIBuiltThis />", "{APP_TAGLINE}", "Example match", 'id="how-it-works"'].map((marker) =>
      signedOut.indexOf(marker),
    );

    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html()).toContain("<h1");
  });

  /** Owner, 2026-10-06: someone who came only to use the app gets there in one tap. */
  it("puts an obvious Open the web app button in the signed-out header", () => {
    const source = readFileSync(
      new URL("../../app/page.tsx", import.meta.url),
      "utf8",
    );
    const signedOut = source.slice(source.indexOf("getDemoMatchHref(getDb())"));
    const header = signedOut.slice(signedOut.indexOf("<header"), signedOut.indexOf("</header>"));

    expect(source).toContain('const WEB_APP_PATH = "/app";');
    expect(header).toContain("<a href={WEB_APP_PATH}>");
    expect(header).toMatch(/<Button size="sm">Open the web app<\/Button>/);
  });

  it("uses the established theme tokens instead of literal colours", () => {
    const source = readFileSync(
      new URL("./how-i-built-this.tsx", import.meta.url),
      "utf8",
    );

    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(source).not.toMatch(/\b(?:rgb|hsl|oklch)a?\(/i);
    expect(source).not.toMatch(/(?:bg|text|border)-\[color:/i);
  });
});
