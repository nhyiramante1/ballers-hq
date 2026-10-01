import { ImageResponse } from "next/og";

import { SiteCard } from "@/og/SiteCard";
import { SITE_PREVIEW_ALT } from "./site-metadata";

export const alt = SITE_PREVIEW_ALT;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<SiteCard />, size);
}
