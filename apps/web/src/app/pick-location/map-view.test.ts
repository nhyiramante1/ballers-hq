import { afterEach, describe, expect, it, vi } from "vitest";
import { fitPickerViewport, readMapView, rememberMapView } from "./map-view";

afterEach(() => vi.unstubAllGlobals());

describe("pitch map session preference", () => {
  it("defaults to Standard without a browser or saved preference", () => {
    vi.stubGlobal("window", undefined);
    expect(readMapView()).toBe("Standard");
    vi.stubGlobal("window", { sessionStorage: { getItem: () => null } });
    expect(readMapView()).toBe("Standard");
  });

  it.each(["Standard", "Satellite", "Hybrid"] as const)("restores and remembers %s without storing coordinates", view => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { sessionStorage: { getItem: () => view, setItem } });
    expect(readMapView()).toBe(view);
    rememberMapView(view);
    expect(setItem).toHaveBeenCalledExactlyOnceWith("ballers-pitch-map-view", view);
  });

  it("ignores invalid preferences and tolerates disabled storage", () => {
    vi.stubGlobal("window", { sessionStorage: { getItem: () => "not-a-map-type" } });
    expect(readMapView()).toBe("Standard");
    vi.stubGlobal("window", { get sessionStorage() { throw new Error("denied"); } });
    expect(readMapView()).toBe("Standard");
    expect(() => rememberMapView("Hybrid")).not.toThrow();
  });
});

describe("pitch picker visual viewport", () => {
  it("fits the visible keyboard/rotation viewport and removes both listeners on unmount", () => {
    const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0 });
    const values = new Map<string, string>();
    const element = { style: { setProperty: (name: string, value: string) => values.set(name, value) }, dataset: {} as Record<string, string> };
    const stop = fitPickerViewport(element as unknown as HTMLElement, viewport as unknown as VisualViewport);
    expect(values.get("--picker-height")).toBe("844px");
    expect(element.dataset.compact).toBe("false");
    viewport.height = 380; viewport.offsetTop = 24; viewport.dispatchEvent(new Event("resize"));
    expect(values.get("--picker-height")).toBe("380px");
    expect(values.get("--picker-top")).toBe("24px");
    expect(element.dataset.compact).toBe("true");
    viewport.offsetTop = 40; viewport.dispatchEvent(new Event("scroll"));
    expect(values.get("--picker-top")).toBe("40px");
    stop();
    viewport.height = 844; viewport.offsetTop = 0;
    viewport.dispatchEvent(new Event("resize")); viewport.dispatchEvent(new Event("scroll"));
    expect(values.get("--picker-height")).toBe("380px");
    expect(values.get("--picker-top")).toBe("40px");
  });
});
