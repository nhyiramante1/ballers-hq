import { createContext, useContext } from 'react';

/**
 * **Whether the wide web tab bar is drawing the theme control above this screen.** Only the tab screens
 * sit under that bar; the stack screens (a match, Account, Create, …) do not, so at the same width they
 * must keep `Screen`'s own control or they would have none (review of the wide shell, 2026-10-10).
 */
export const WideTabBarThemeContext = createContext(false);

export function useWideTabBarOwnsTheme(): boolean {
  return useContext(WideTabBarThemeContext);
}
