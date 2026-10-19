"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { APP_NAME } from "@campus-ball/shared/config";

import { BallMark } from "@/components/brand/ball-mark";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/surfaces";
import { pickerReturnUrl, type PickedCoordinate } from "./location";
import { fitPickerViewport, MAP_VIEWS, readMapView, rememberMapView, type MapView } from "./map-view";
import styles from "./pick-location.module.css";

type MapKitCoordinate = PickedCoordinate;
type MapKitPlace = { name?: string; formattedAddress?: string; coordinate: MapKitCoordinate };
type MapKitMarker = {
  coordinate: MapKitCoordinate;
  draggable: boolean;
  accessibilityLabel?: string;
  addEventListener(type: "drag-end", listener: (event: { coordinate: MapKitCoordinate }) => void): void;
};
type MapKitMap = {
  mapType: string;
  region: unknown;
  center: MapKitCoordinate;
  cameraDistance: number;
  addAnnotation(annotation: MapKitMarker): void;
  setCenterAnimated(coordinate: MapKitCoordinate): void;
  destroy?(): void;
};
type MapKitApi = {
  loadedLibraries: string[];
  ColorScheme: { Adaptive: "adaptive" };
  MapType: Record<MapView, string>;
  Coordinate: new (latitude: number, longitude: number) => MapKitCoordinate;
  Map: new (element: HTMLElement, options: { colorScheme: "adaptive"; mapType: string; showsMapTypeControl: boolean }) => MapKitMap;
  MarkerAnnotation: new (
    coordinate: MapKitCoordinate,
    options: { title: string; color: string },
  ) => MapKitMarker;
  Search: new (options: { region: unknown }) => {
    search(query: string, options: { region: unknown }): Promise<{ places: MapKitPlace[] }>;
  };
};

declare global {
  interface Window {
    mapkit?: MapKitApi;
    __ballersMapKitReady?: () => void;
  }
}

const MAPKIT_SCRIPT = "https://cdn.apple-mapkit.com/mk/6/mapkit.core.js";
const DEFAULT_COORDINATE: PickedCoordinate = { latitude: 42.9295, longitude: -85.5892 };

function displayCoordinate(coordinate: PickedCoordinate): string {
  return `${coordinate.latitude.toFixed(6)}, ${coordinate.longitude.toFixed(6)}`;
}

export function PickLocationClient({
  token,
  initialCoordinate,
  previewStub = false,
  previewTheme,
}: {
  token: string | null;
  initialCoordinate: PickedCoordinate | null;
  previewStub?: boolean;
  previewTheme?: "light" | "dark";
}) {
  const pickerElement = useRef<HTMLElement>(null);
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<MapKitMap | null>(null);
  const marker = useRef<MapKitMarker | null>(null);
  const [coordinate, setCoordinate] = useState<PickedCoordinate | null>(initialCoordinate);
  const [mapState, setMapState] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MapKitPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [mapView, setMapView] = useState<MapView>("Standard");

  useEffect(() => {
    if (pickerElement.current && window.visualViewport) {
      return fitPickerViewport(pickerElement.current, window.visualViewport);
    }
  }, [token]);

  useEffect(() => {
    if (!token || !mapElement.current) return;
    const preferredView = readMapView();
    let disposed = false;
    if (previewStub) {
      queueMicrotask(() => {
        if (disposed) return;
        setMapView(preferredView);
        setCoordinate(initialCoordinate ?? DEFAULT_COORDINATE);
        setMapState("ready");
      });
      return () => { disposed = true; };
    }

    const initialize = () => {
      if (disposed || map.current || !mapElement.current || !window.mapkit) return;
      try {
        const api = window.mapkit;
        const start = initialCoordinate ?? DEFAULT_COORDINATE;
        const startCoordinate = new api.Coordinate(start.latitude, start.longitude);
        const nextMap = new api.Map(mapElement.current, {
          colorScheme: api.ColorScheme.Adaptive,
          mapType: api.MapType[preferredView],
          showsMapTypeControl: false,
        });
        nextMap.center = startCoordinate;
        nextMap.cameraDistance = initialCoordinate ? 2_500 : 12_000;
        const nextMarker = new api.MarkerAnnotation(startCoordinate, {
          title: "Pitch location",
          color: "#62d584",
        });
        nextMarker.draggable = true;
        nextMarker.accessibilityLabel = "Draggable pitch location pin";
        nextMarker.addEventListener("drag-end", (event) => {
          setCoordinate({
            latitude: event.coordinate.latitude,
            longitude: event.coordinate.longitude,
          });
        });
        nextMap.addAnnotation(nextMarker);
        map.current = nextMap;
        marker.current = nextMarker;
        setMapView(preferredView);
        setCoordinate(start);
        setMapState("ready");
      } catch {
        setMapState("error");
      }
    };

    window.__ballersMapKitReady = initialize;
    if (window.mapkit?.loadedLibraries.length) {
      initialize();
    } else {
      const existing = document.querySelector<HTMLScriptElement>("script[data-ballers-mapkit]");
      const script = existing ?? document.createElement("script");
      script.addEventListener("error", () => setMapState("error"), { once: true });
      if (!existing) {
        script.src = MAPKIT_SCRIPT;
        script.async = true;
        script.crossOrigin = "anonymous";
        script.dataset.callback = "__ballersMapKitReady";
        // MapKit JS v6 names: search lives in "services" ("search" is not a library and stops the whole load).
        script.dataset.libraries = "map,annotations,services";
        script.dataset.token = token;
        script.dataset.ballersMapkit = "true";
        document.head.appendChild(script);
      }
    }

    return () => {
      disposed = true;
      delete window.__ballersMapKitReady;
      map.current?.destroy?.();
      map.current = null;
      marker.current = null;
    };
  }, [initialCoordinate, previewStub, token]);

  if (!token) {
    return (
      <main data-mode={previewTheme} className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-7 px-5 py-10">
        <div className="flex items-center gap-2.5">
          <BallMark size={28} className="text-primary" />
          <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
        </div>
        <Panel className="p-6 sm:p-8">
          <p className="label-caps">Choose a pitch</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">The map is not set up yet</h1>
          <p className="mt-3 leading-relaxed text-foreground-muted">
            Go back to {APP_NAME} and choose <strong>I&apos;m at the pitch now</strong> instead.
          </p>
        </Panel>
      </main>
    );
  }

  async function searchPlaces(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const api = window.mapkit;
    const currentMap = map.current;
    const trimmed = query.trim();
    if (!api || !currentMap || !trimmed) return;
    setSearching(true);
    setMessage(null);
    try {
      const response = await new api.Search({ region: currentMap.region })
        .search(trimmed, { region: currentMap.region });
      setResults(response.places.slice(0, 5));
      if (response.places.length === 0) setMessage("No places found. Try a wider search.");
    } catch {
      setResults([]);
      setMessage("Search is unavailable right now. You can still drag the pin.");
    } finally {
      setSearching(false);
    }
  }

  function choosePlace(place: MapKitPlace) {
    const next = { latitude: place.coordinate.latitude, longitude: place.coordinate.longitude };
    if (marker.current) marker.current.coordinate = place.coordinate;
    map.current?.setCenterAnimated(place.coordinate);
    setCoordinate(next);
    setResults([]);
    setQuery(place.name ?? place.formattedAddress ?? "");
  }

  function useSpot() {
    if (!coordinate) return;
    const destination = pickerReturnUrl(coordinate);
    if (!destination) {
      setMessage("That pin is outside the map. Move it and try again.");
      return;
    }
    window.location.assign(destination);
  }

  function chooseMapView(view: MapView) {
    if (map.current && window.mapkit) map.current.mapType = window.mapkit.MapType[view];
    setMapView(view);
    rememberMapView(view);
  }

  return (
    <main ref={pickerElement} data-mode={previewTheme} className={`${styles.viewport} mx-auto flex w-full max-w-xl flex-col px-4 sm:px-6`}>
      <header className={`${styles.brand} flex items-center gap-2.5 px-1 py-1`}>
        <BallMark size={26} className="text-primary" />
        <span className="text-sm font-bold uppercase tracking-[0.2em]">{APP_NAME}</span>
      </header>

      <section>
        <p className="label-caps">Choose a pitch</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Drop the pin on the pitch</h1>
        <p className={`${styles.description} mt-2 text-sm leading-relaxed text-foreground-muted`}>
          Search nearby, then drag the pin to the exact playing area.
        </p>
      </section>

      <form className="relative" onSubmit={searchPlaces}>
        <label className="sr-only" htmlFor="place-search">Search for a place</label>
        <div className="flex gap-2">
          <input
            id="place-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a park or address"
            className="min-w-0 flex-1 rounded-xl border border-border bg-panel px-4 py-3 text-base placeholder:text-foreground-muted"
            autoComplete="off"
          />
          <Button type="submit" variant="secondary" disabled={mapState !== "ready" || searching || !query.trim()}>
            {searching ? "Searching…" : "Search"}
          </Button>
        </div>
        {results.length > 0 ? (
          <ul className={`${styles.results} absolute z-20 mt-2 w-full rounded-xl border border-border bg-panel shadow-xl`}>
            {results.map((place, index) => (
              <li key={`${place.name ?? "place"}-${index}`} className="border-b border-divider last:border-0">
                <button
                  type="button"
                  className="w-full px-4 py-3 text-left hover:bg-panel-raised"
                  onClick={() => choosePlace(place)}
                >
                  <span className="block font-semibold">{place.name ?? "Search result"}</span>
                  {place.formattedAddress ? (
                    <span className="mt-0.5 block text-sm text-foreground-muted">{place.formattedAddress}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>

      <div className="flex gap-1" role="group" aria-label="Map view">
        {MAP_VIEWS.map(view => <Button key={view} type="button" size="sm"
          variant={mapView === view ? "primary" : "secondary"} className="min-w-0 flex-1 px-2"
          aria-pressed={mapView === view} disabled={mapState !== "ready"} onClick={() => chooseMapView(view)}>
          {view}
        </Button>)}
      </div>

      <div className={`${styles.mapSurface} relative flex-1 overflow-hidden rounded-2xl border border-border bg-panel-raised`}>
        <div ref={mapElement} className="absolute inset-0" aria-label="Pitch location map" />
        {previewStub ? (
          <div
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(35deg,transparent_48%,color-mix(in_oklab,var(--color-divider)_65%,transparent)_49%,color-mix(in_oklab,var(--color-divider)_65%,transparent)_51%,transparent_52%),linear-gradient(145deg,transparent_48%,color-mix(in_oklab,var(--color-divider)_65%,transparent)_49%,color-mix(in_oklab,var(--color-divider)_65%,transparent)_51%,transparent_52%)] bg-[length:72px_72px]"
            aria-hidden="true"
          >
            <div className="absolute left-[12%] top-[16%] h-[24%] w-[42%] rotate-[-8deg] rounded-lg border-2 border-primary/50 bg-primary/10" />
            <div className="absolute bottom-[12%] right-[8%] h-[28%] w-[48%] rotate-[7deg] rounded-lg border-2 border-primary/50 bg-primary/10" />
            <div className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none bg-primary text-xl font-black text-on-primary shadow-xl [transform:translate(-50%,-100%)_rotate(-45deg)]">
              <span className="[transform:rotate(45deg)]">●</span>
            </div>
          </div>
        ) : null}
        {mapState === "loading" ? (
          <div className="absolute inset-0 grid place-items-center bg-panel-raised text-sm font-semibold text-foreground-muted">
            Loading map…
          </div>
        ) : null}
        {mapState === "error" ? (
          <div className="absolute inset-0 grid place-items-center bg-panel-raised p-4 text-center text-sm font-semibold text-foreground-muted">
            The map could not load. Check your connection and try again.
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3 px-1 text-xs text-foreground-muted" aria-live="polite">
        <span>{coordinate ? displayCoordinate(coordinate) : "Waiting for the map"}</span>
        <span>Drag the green pin</span>
      </div>
      {message ? <p className="text-sm text-warning" role="status">{message}</p> : null}
      <Button size="lg" className={`${styles.confirm} w-full`} disabled={mapState !== "ready" || !coordinate} onClick={useSpot}>
        Use this spot
      </Button>
    </main>
  );
}
