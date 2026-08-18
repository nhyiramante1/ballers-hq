/**
 * The two calls a keychain needs to expose — CV-83.
 *
 * **Lifted out of `theme-store.ts` because it was never about themes.** It was declared there
 * when the theme preference was the only thing stored; CV-79 then stored the selected squad
 * through the same adapter, correctly, and left a type describing a keychain living in a file
 * named for one of its two callers.
 *
 * The rename is the whole fix: nothing was broken, but somebody refactoring theme storage would
 * have broken squad selection without touching anything called squad.
 */
export type SecureStoreLike = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
};
