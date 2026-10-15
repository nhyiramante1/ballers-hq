import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import { siteMetadata } from "./site-metadata";
import { THEME_MODE_SCRIPT } from "@/components/theme/theme-mode";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// `template` applies to child pages: a match page sets just its own title and
// gets "Sat 4pm at Commons · Ballers HQ" for free.
export const metadata: Metadata = siteMetadata;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // The stored light/dark choice is applied to <html> before React hydrates (owner, 2026-10-10).
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* Inline and `beforeInteractive`: Next injects it into the server HTML ahead of its own code. */}
        <Script id="theme-mode" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: THEME_MODE_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
