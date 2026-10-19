import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Colors } from '@/constants/theme';
import { UpdateBannerContext } from '@/providers/update-banner-context';
import { ThemedText } from './themed-text';
import { Screen } from './ui/screen';
import type { UpdateBannerState } from '@/lib/update-banner';

const theme = vi.hoisted(() => ({ mode: 'dark' as 'dark' | 'light' }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[theme.mode] };
});
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ ready: true, persists: true }) }));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => false }));
vi.mock('@/hooks/wide-tab-bar-context', () => ({ useWideTabBarOwnsTheme: () => false }));
vi.mock('@/components/ui/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));

describe('update banner in the actual shared screen', () => {
  const render = (state: UpdateBannerState, modal = false) => renderToStaticMarkup(
    <UpdateBannerContext.Provider value={{ state, restart: vi.fn(), dismiss: vi.fn() }}>
      <Screen presentedAsModal={modal}><ThemedText type="title">Home</ThemedText>
        <ThemedText>Keep using the app while your update downloads.</ThemedText>
      </Screen>
    </UpdateBannerContext.Provider>,
  );
  it.each(['dark', 'light'] as const)('puts the banner ahead of content without duplicating it in a sheet (%s)', mode => {
    theme.mode = mode;
    for (const status of ['downloading', 'ready', 'restart_failed'] as const) {
      const html = render({ status });
      const text = status === 'ready' ? 'Update ready' : status === 'downloading' ? 'Downloading update' : 'Close and reopen';
      expect(html.indexOf(text)).toBeGreaterThan(-1);
      expect(html.indexOf(text)).toBeLessThan(html.indexOf('Home'));
      expect(render({ status }, true)).not.toContain(text);
      const output = process.env.UPDATE_BANNER_VISUAL_DIR;
      if (output) {
        const { mkdirSync, writeFileSync } = require('node:fs');
        mkdirSync(output, { recursive: true });
        const sheet = (StyleSheet as unknown as { getSheet(): { textContent: string } }).getSheet();
        writeFileSync(`${output}/${mode}-${status}.html`, `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>${sheet.textContent}html,body{margin:0;height:100%;background:${Colors[mode].background}}#root{height:100%;display:flex}</style><div id="root">${html}</div>`);
      }
    }
    expect(render(null)).not.toContain('Dismiss update banner');
    theme.mode = 'dark';
  });
});
