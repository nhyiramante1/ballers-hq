import type { Metadata } from "next";
import { APP_NAME, APP_TAGLINE, SITE_URL } from "@campus-ball/shared";

export const SITE_PREVIEW_IMAGE = "/opengraph-image";
export const SITE_PREVIEW_ALT = `${APP_NAME}: ${APP_TAGLINE}`;

export const siteMetadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
  metadataBase: new URL(SITE_URL),
  openGraph: {
    siteName: APP_NAME,
    type: "website",
    title: APP_NAME,
    description: APP_TAGLINE,
    images: [
      {
        url: SITE_PREVIEW_IMAGE,
        width: 1200,
        height: 630,
        alt: SITE_PREVIEW_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: APP_NAME,
    description: APP_TAGLINE,
    images: [SITE_PREVIEW_IMAGE],
  },
};
