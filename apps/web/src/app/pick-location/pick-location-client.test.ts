import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./pick-location-client.tsx", import.meta.url), "utf8");

describe("pick-location MapKit wiring", () => {
  it("loads only the map libraries the picker uses and follows the system theme", () => {
    expect(source).toContain('script.src = MAPKIT_SCRIPT');
    expect(source).toContain('script.dataset.libraries = "map,annotations,services"');
    expect(source).not.toMatch(/libraries = "[^"]*search/);
    expect(source).toContain("colorScheme: api.ColorScheme.Adaptive");
  });

  it("makes the single pitch marker draggable and adopts its final coordinate", () => {
    expect(source).toContain("nextMarker.draggable = true");
    expect(source).toContain('nextMarker.addEventListener("drag-end"');
    expect(source).toContain("latitude: event.coordinate.latitude");
    expect(source).toContain("longitude: event.coordinate.longitude");
  });

  it("searches in the visible map region and returns through the app scheme", () => {
    expect(source).toContain("new api.Search({ region: currentMap.region })");
    expect(source).toContain("pickerReturnUrl(coordinate)");
    expect(source).toContain("window.location.assign(destination)");
    expect(source).not.toContain("fetch(");
  });
});
