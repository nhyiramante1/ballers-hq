/**
 * **A light/dark choice for the site (owner, 2026-10-10).** `globals.css` already themes every token for
 * `prefers-color-scheme` and for an explicit `data-mode="dark" | "light"` on `<html>`; nothing ever set
 * that attribute, so the only way to see dark mode was a dark device. The choice is stored per browser,
 * and `THEME_MODE_SCRIPT` applies it before the first paint so a stored choice never flashes the other
 * theme.
 */
export type ThemeMode = "light" | "dark";

export const THEME_MODE_STORAGE_KEY = "ballers-theme-mode";

/** The opposite of what is showing, which is what the switch offers. */
export function nextThemeMode(current: ThemeMode): ThemeMode {
  return current === "dark" ? "light" : "dark";
}

export function parseThemeMode(value: string | null | undefined): ThemeMode | null {
  return value === "dark" || value === "light" ? value : null;
}

/**
 * Inline in `<head>`, before any CSS paints. Storage can throw (private windows, blocked site data);
 * then the page simply follows the device.
 */
export const THEME_MODE_SCRIPT = `try{var m=localStorage.getItem("${THEME_MODE_STORAGE_KEY}");if(m==="dark"||m==="light")document.documentElement.dataset.mode=m}catch(e){}`;
