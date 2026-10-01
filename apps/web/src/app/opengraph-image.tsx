import { APP_NAME, APP_TAGLINE } from "@campus-ball/shared/config";
import { ImageResponse } from "next/og";

import { SiteCard } from "@/og/SiteCard";

export const alt = `${APP_NAME} — ${APP_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<SiteCard />, size);
}
