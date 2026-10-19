export const MAP_VIEWS = ["Standard", "Satellite", "Hybrid"] as const;
export type MapView = typeof MAP_VIEWS[number];
const SESSION_KEY = "ballers-pitch-map-view";

export function readMapView(): MapView {
  try {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    return MAP_VIEWS.find(view => view === saved) ?? "Standard";
  } catch {
    return "Standard";
  }
}

export function rememberMapView(view: MapView) {
  try { window.sessionStorage.setItem(SESSION_KEY, view); } catch {}
}

export function fitPickerViewport(element: HTMLElement, viewport: VisualViewport) {
  const update = () => {
    element.style.setProperty("--picker-height", `${viewport.height}px`);
    element.style.setProperty("--picker-top", `${viewport.offsetTop}px`);
    element.dataset.compact = String(viewport.height < 640);
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
  };
}
