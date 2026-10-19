import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Colors } from '@/constants/theme';
import { UpdateBannerContext } from '@/providers/update-banner-context';
import { UpdateReadyBanner } from './update-ready-banner';
import type { UpdateBannerState } from '@/lib/update-banner';

const theme = vi.hoisted(() => ({ mode: 'dark' as 'dark' | 'light' }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[theme.mode] };
});
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));

describe('quiet update banner surface', () => {
  const render = (state: UpdateBannerState) => renderToStaticMarkup(<UpdateBannerContext.Provider
    value={{ state, restart: vi.fn(), dismiss: vi.fn() }}><UpdateReadyBanner /></UpdateBannerContext.Provider>);
  it.each(['dark', 'light'] as const)('uses the app theme without a blocking dialog (%s)', mode => {
    theme.mode = mode;
    const html = render({ status: 'ready' });
    expect(html).toContain('Update ready · Restart to get the latest');
    expect(html).toContain('Restart to get the latest update');
    expect(html).toContain('Dismiss update banner');
    const hex = Colors[mode].backgroundElement;
    const channels = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
    expect(html).toContain(`background-color:rgba(${channels.join(',')},1.00)`);
    expect(html).not.toContain('role="dialog"');
    theme.mode = 'dark';
  });
  it('only offers dismiss while downloading and preserves safe-action guidance', () => {
    const html = render({ status: 'downloading' });
    expect(html).toContain('Downloading update…');
    expect(html).not.toContain('Restart to get the latest update');
    expect(render({ status: 'ready', note: 'Return Home to restart safely.' })).toContain('Return Home to restart safely.');
  });
  it('does not reserve space when absent or restarting and has a terminal no-loop fallback', () => {
    expect(render(null)).toBe('');
    expect(render({ status: 'restarting' })).toBe('');
    const failed = render({ status: 'restart_failed' });
    expect(failed).toContain('Close and reopen the app');
    expect(failed).not.toContain('Restart to get the latest update');
  });
});
