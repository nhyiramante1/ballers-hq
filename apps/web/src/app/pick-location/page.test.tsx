import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import PickLocationPage from "./page";

const originalToken = process.env.MAPKIT_JS_TOKEN;

afterEach(() => {
  if (originalToken === undefined) delete process.env.MAPKIT_JS_TOKEN;
  else process.env.MAPKIT_JS_TOKEN = originalToken;
});

describe("the public pitch-location page", () => {
  it("offers no map action when MapKit is not configured", async () => {
    delete process.env.MAPKIT_JS_TOKEN;
    const html = renderToStaticMarkup(await PickLocationPage({ searchParams: Promise.resolve({}) }));

    expect(html).toContain("The map is not set up yet");
    expect(html).toContain("I&#x27;m at the pitch now");
    expect(html).not.toContain("Use this spot");
    expect(html).not.toContain("Search a park");
  });

  it("renders the picker when the server has a token", async () => {
    process.env.MAPKIT_JS_TOKEN = "test-mapkit-token";
    const html = renderToStaticMarkup(await PickLocationPage({
      searchParams: Promise.resolve({ lat: "42.9295", lng: "-85.5892" }),
    }));

    expect(html).toContain("Drop the pin on the pitch");
    expect(html).toContain("Search a park or address");
    expect(html).toContain("Use this spot");
    expect(html).toContain("42.929500, -85.589200");
    expect(html).toContain('aria-label="Map view"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain(">Standard</button>");
    expect(html).toContain(">Satellite</button>");
    expect(html).toContain(">Hybrid</button>");
  });
});
