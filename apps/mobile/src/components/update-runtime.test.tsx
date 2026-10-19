import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-network', () => ({}));
vi.mock('expo-router', () => ({ usePathname: () => '/' }));
vi.mock('expo-updates', () => ({}));
vi.mock('@/components/ui/loading-ball', () => ({ LoadingBall: ({ label }: { label: string }) => <span>{label}</span> }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#101713' }) }));
vi.mock('@/lib/launch-splash', () => ({ launchSplash: { release: vi.fn() } }));

import { UpdateGateSurface } from './update-runtime';

describe('update gate surface', () => {
  it('only covers mounted children after an explicit restart request', () => {
    const markup = renderToStaticMarkup(<UpdateGateSurface phase="ready" opened restarting onInteraction={() => undefined}>
      <span>APP</span>
    </UpdateGateSurface>);
    expect(markup).toContain('APP');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('Restarting…');
  });
  it('keeps interactive children unmounted on cold launch and shows the branded download label', () => {
    const markup = renderToStaticMarkup(<UpdateGateSurface phase="downloading" opened={false} onInteraction={() => undefined}>
      <span>APP</span>
    </UpdateGateSurface>);
    expect(markup).toContain('Downloading update…');
    expect(markup).not.toContain('APP');
  });

  it('preserves mounted children but hides them from accessibility during a foreground check', () => {
    const markup = renderToStaticMarkup(<UpdateGateSurface phase="checking" opened onInteraction={() => undefined}>
      <span>APP</span>
    </UpdateGateSurface>);
    expect(markup).toContain('APP');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain('Checking for updates…');
  });

  it('does not flash a loading screen for a short background transition', () => {
    const markup = renderToStaticMarkup(<UpdateGateSurface phase="covered" opened onInteraction={() => undefined}>
      <span>APP</span>
    </UpdateGateSurface>);
    expect(markup).toContain('APP');
    expect(markup).not.toContain('updates…');
  });

  it('releases all loading and accessibility holds when ready', () => {
    const markup = renderToStaticMarkup(<UpdateGateSurface phase="ready" opened onInteraction={() => undefined}>
      <span>APP</span>
    </UpdateGateSurface>);
    expect(markup).toContain('APP');
    expect(markup).not.toContain('aria-hidden="true"');
    expect(markup).not.toContain('updates…');
  });
});
