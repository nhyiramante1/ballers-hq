import type { ThemeMode } from '@/lib/theme-store';

/**
 * Keep native tab chrome aligned with the app's resolved preference without sacrificing the
 * translucent iOS material that lets content remain visible beneath the bar.
 */
export function nativeTabChrome(mode: ThemeMode, platform: string, background: string) {
  return {
    backgroundColor: platform === 'android' ? background : undefined,
    blurEffect: mode === 'light' ? 'systemMaterialLight' as const : 'systemMaterialDark' as const,
  };
}
