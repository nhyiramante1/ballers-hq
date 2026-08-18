import { nativeThemeStorage } from './theme-secure-store';

/**
 * Where the Squad tab's chosen squad is kept — CV-79.
 *
 * **Reuses CV-51's keychain adapter rather than adding a second platform split.**
 * `theme-secure-store` already resolves `expo-secure-store` on device and a null on every other
 * target, and it is already trusted with the session cookie. A parallel adapter would be a
 * second place to get the `.native` resolution wrong for no gain.
 *
 * **Unlike the theme preference, this has no `persists` gate and does not need one.** CV-51
 * hid its control where storage would forget, because a toggle that silently reverts is worse
 * than no toggle. Here forgetting is harmless: the resolver falls back to the legacy squad,
 * which is a squad you are certainly in and cannot leave. **The failure mode is a default, not
 * a lie**, so the switcher stays visible either way.
 */

/** Namespaced like `THEME_PREFERENCE_KEY`, so nothing on a shared origin can collide. */
export const SELECTED_SQUAD_KEY = 'campus-ball.selected-squad';

export async function readSelectedSquad(): Promise<string | null> {
  const store = nativeThemeStorage();
  if (!store) return null;
  try {
    return await store.getItemAsync(SELECTED_SQUAD_KEY);
  } catch {
    // A read failure is a default, not an error worth surfacing on a roster screen.
    return null;
  }
}

export async function writeSelectedSquad(squadId: string): Promise<void> {
  const store = nativeThemeStorage();
  if (!store) return;
  try {
    await store.setItemAsync(SELECTED_SQUAD_KEY, squadId);
  } catch {
    // Swallowed for the same reason: the choice still applies for this session.
  }
}
