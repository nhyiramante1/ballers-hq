import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./pick-location-client.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("./pick-location.module.css", import.meta.url), "utf8");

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

  it("uses the current v6 map enum and changes the live map rather than rebuilding it", () => {
    expect(source).toContain("mapType: api.MapType[preferredView]");
    expect(source).toContain("map.current.mapType = window.mapkit.MapType[view]");
    expect(source).toContain("showsMapTypeControl: false");
    expect(source).toContain('aria-pressed={mapView === view}');
    expect(source).toContain("rememberMapView(view)");
    expect(source).not.toContain("api.Map.MapTypes");
  });

  it("locks only this picker page, contains map gestures, and keeps results separately scrollable", () => {
    expect(styles).toContain(":global(html):has(.viewport)");
    expect(styles).toContain(":global(body):has(.viewport)");
    expect(styles).toContain("overscroll-behavior: none");
    expect(styles).toContain("touch-action: none");
    expect(styles).toContain("position: fixed");
    expect(styles).toContain("100dvh");
    expect(styles).toContain("overflow-y: auto");
    expect(source).not.toContain("min-h-[21rem]");
  });
});
