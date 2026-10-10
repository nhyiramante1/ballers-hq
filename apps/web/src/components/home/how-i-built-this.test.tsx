import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BALLERS_HQ_DEEP_DIVE_URL,
  HowIBuiltThis,
} from "./how-i-built-this";

const html = () => renderToStaticMarkup(<HowIBuiltThis />);

describe("How I built this", () => {
  it("opens the live deep dive from a preview of its actual hub", () => {
    const markup = html();

    expect(markup).toContain(`href="${BALLERS_HQ_DEEP_DIVE_URL}"`);
    expect(markup).toContain("nhyiramante.com/projects/ballers-hq");
    // Owner, 2026-10-10: the preview is a capture of that hub (its looping pitch), with its first frame
    // for reduced motion, never a hand-drawn imitation of it.
    expect(markup).toContain('src="/projects/ballers-hq-hub-loop.webp"');
    expect(markup).toContain('srcSet="/projects/ballers-hq-hub.webp" media="(prefers-reduced-motion: reduce)"');
    // Owner, 2026-10-10: the hub in the page's own theme, light and dark.
    expect(markup).toContain('src="/projects/ballers-hq-hub-loop-dark.webp"');
    expect(markup).toContain('srcSet="/projects/ballers-hq-hub-dark.webp" media="(prefers-reduced-motion: reduce)"');
    for (const asset of ["ballers-hq-hub-loop.webp", "ballers-hq-hub.webp", "ballers-hq-hub-loop-dark.webp", "ballers-hq-hub-dark.webp"]) {
      expect(existsSync(new URL(`../../../public/projects/${asset}`, import.meta.url))).toBe(true);
    }
    expect(markup).toContain("How I built this");
    expect(markup).not.toContain("—");
  });

  it("is first on the public home page, which ends after the product pitch", () => {
    const source = readFileSync(
      new URL("../../app/page.tsx", import.meta.url),
      "utf8",
    );
    const signedOut = source.slice(source.indexOf("<HomeAtmosphere />"));
    const order = ["<HowIBuiltThis />", "{APP_TAGLINE}"].map((marker) =>
      signedOut.indexOf(marker),
    );

    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(signedOut).not.toContain("Example match");
    expect(signedOut).not.toContain('id="how-it-works"');
    expect(signedOut).not.toContain("How it works");
    expect(html()).toContain("<h1");
  });

  it("puts both product actions at the top right on wide screens", () => {
    const source = readFileSync(
      new URL("../../app/page.tsx", import.meta.url),
      "utf8",
    );
    const signedOut = source.slice(source.indexOf("<HomeAtmosphere />"));
    const header = signedOut.slice(signedOut.indexOf("<header"), signedOut.indexOf("</header>"));

    expect(source).toContain('const WEB_APP_PATH = "/app";');
    expect(source).toContain("https://apps.apple.com/us/app/ballers-hq/id6802320742");
    expect(header).toContain("href={APP_STORE_URL}");
    expect(header).toContain("Get the app");
    expect(header).toContain("<a href={WEB_APP_PATH}>");
    expect(header).toMatch(/<Button size="sm">Open the web app<\/Button>/);
  });

  it("uses established theme tokens instead of literal colours", () => {
    const source = readFileSync(
      new URL("./how-i-built-this.tsx", import.meta.url),
      "utf8",
    );

    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(source).not.toMatch(/\b(?:rgb|hsl|oklch)a?\(/i);
    expect(source).not.toMatch(/(?:bg|text|border)-\[color:/i);
  });
});
