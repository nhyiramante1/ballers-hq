"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  nextThemeMode,
  parseThemeMode,
  THEME_MODE_STORAGE_KEY,
  type ThemeMode,
} from "./theme-mode";

/** What is on screen now: an explicit choice on `<html>`, else the device's preference. */
function shownMode(): ThemeMode {
  const chosen = parseThemeMode(document.documentElement.dataset.mode);
  if (chosen) return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * The header's light/dark switch. It renders a neutral placeholder on the server, because the server
 * cannot know the browser's choice, and takes the real state once mounted.
 */
export function ThemeModeToggle() {
  const [mode, setMode] = useState<ThemeMode | null>(null);

  useEffect(() => {
    setMode(shownMode());
  }, []);

  function toggle() {
    const next = nextThemeMode(mode ?? shownMode());
    document.documentElement.dataset.mode = next;
    try {
      localStorage.setItem(THEME_MODE_STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the switch still works for this visit.
    }
    setMode(next);
  }

  const label = mode === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-theme-toggle
    >
      {mode === "dark" ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
