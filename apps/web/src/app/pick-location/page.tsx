import type { Metadata } from "next";
import { APP_NAME } from "@campus-ball/shared/config";

import { parseInitialCoordinate } from "./location";
import { PickLocationClient } from "./pick-location-client";

export const metadata: Metadata = {
  title: "Choose a pitch location",
  description: `Place a pin on the pitch and return its coordinates to ${APP_NAME}.`,
};

export default async function PickLocationPage({
  searchParams,
}: {
  searchParams: Promise<{
    lat?: string | string[];
    lng?: string | string[];
    previewTheme?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const token = process.env.MAPKIT_JS_TOKEN?.trim() || null;
  const previewStub = process.env.NODE_ENV !== "production" && process.env.MAPKIT_JS_STUB === "1";
  const requestedTheme = Array.isArray(query.previewTheme) ? query.previewTheme[0] : query.previewTheme;
  const previewTheme = process.env.NODE_ENV !== "production" &&
    (requestedTheme === "light" || requestedTheme === "dark") ? requestedTheme : undefined;
  return (
    <PickLocationClient
      token={token}
      initialCoordinate={parseInitialCoordinate(query)}
      previewStub={previewStub}
      previewTheme={previewTheme}
    />
  );
}
