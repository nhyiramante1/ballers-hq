import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({
  state: 'active', enabled: true, path: '/', changes: vi.fn(),
  actions: null as null | { state: unknown; restart(): void; dismiss(): void },
  effects: [] as Array<() => void | (() => void)>,
  check: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
  fetch: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } })),
  reload: vi.fn(async () => undefined),
  get: vi.fn(async (): Promise<string | null> => null), set: vi.fn(async () => undefined),
}));
vi.mock('react', async importOriginal => {
  const original = await importOriginal<typeof import('react')>();
  return { ...original,
    useEffect: (effect: () => void | (() => void)) => { seams.effects.push(effect); },
    useState: ((initial: unknown) => {
      const [state, setState] = original.useState(initial);
      return [state, (next: unknown) => { seams.changes(next); setState(next); }];
    }) as typeof original.useState,
  };
});
vi.mock('react-native', () => ({
  View: ({ children }: { children?: unknown }) => children ?? null,
  StyleSheet: { create: (styles: unknown) => styles },
  Platform: { OS: 'ios' }, TextInput: { State: { currentlyFocusedInput: () => null } },
  AppState: { get currentState() { return seams.state; }, addEventListener: () => ({ remove: vi.fn() }) },
}));
vi.mock('expo-router', () => ({ usePathname: () => seams.path }));
vi.mock('expo-updates', () => ({ get isEnabled() { return seams.enabled; }, channel: 'production', updateId: 'installed', runtimeVersion: 'test-runtime',
  checkForUpdateAsync: seams.check, fetchUpdateAsync: seams.fetch, reloadAsync: seams.reload,
}));
vi.mock('expo-network', () => ({ getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock('@/components/ui/loading-ball', () => ({ LoadingBall: ({ label }: { label: string }) => <span>{label}</span> }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#101713' }) }));
vi.mock('@/lib/launch-splash', () => ({ launchSplash: { release: vi.fn() } }));
vi.mock('@/lib/secure-store', () => ({ nativeSecureStore: () => ({ getItemAsync: seams.get, setItemAsync: seams.set }) }));
vi.mock('@/providers/update-banner-context', () => ({ UpdateBannerContext: {
  Provider: ({ value, children }: { value: NonNullable<typeof seams.actions>; children: React.ReactNode }) => {
    seams.actions = value; return children;
  },
} }));

import { LaunchUpdateGate } from './update-runtime';

describe('update banner through the real launch controller and runtime', () => {
  let cleanup: void | (() => void);
  const mount = () => {
    const markup = renderToStaticMarkup(<LaunchUpdateGate><span>APP</span></LaunchUpdateGate>);
    cleanup = seams.effects[0]!();
    return markup;
  };
  beforeEach(() => {
    vi.useFakeTimers(); vi.stubGlobal('__DEV__', false); vi.clearAllMocks();
    seams.enabled = true; seams.state = 'active'; seams.path = '/'; seams.effects.length = 0;
    seams.check.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
    seams.fetch.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } });
    seams.get.mockResolvedValue(null);
  });
  afterEach(() => { cleanup?.(); cleanup = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('observes a fetch after the launch gate expires and restarts only on explicit request', async () => {
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    seams.fetch.mockImplementation(async () => {
      await pending; return { isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } };
    });
    mount();
    await vi.advanceTimersByTimeAsync(8000);
    expect(seams.changes).toHaveBeenCalledWith({ status: 'downloading' });
    expect(seams.changes).toHaveBeenCalledWith('ready');
    expect(seams.reload).not.toHaveBeenCalled();
    finish(); await vi.advanceTimersByTimeAsync(0);
    expect(seams.changes).toHaveBeenLastCalledWith({ status: 'ready' });
    expect(seams.reload).not.toHaveBeenCalled();
    seams.actions!.restart(); await vi.advanceTimersByTimeAsync(0);
    expect(seams.set).toHaveBeenCalledWith('ballers-update-reload-attempt', 'new');
    expect(seams.reload).toHaveBeenCalledOnce();
    expect(seams.changes).toHaveBeenLastCalledWith({ status: 'restarting' });
  });

  it('still auto-applies an in-budget update without leaving a ready banner', async () => {
    mount(); await vi.advanceTimersByTimeAsync(0);
    expect(seams.reload).toHaveBeenCalledOnce();
    expect(seams.changes).toHaveBeenLastCalledWith(null);
  });

  it.each([false, true])('does not check or show a banner when disabled or in development (%s)', development => {
    seams.enabled = development; vi.stubGlobal('__DEV__', development);
    expect(mount()).toContain('APP');
    expect(seams.check).not.toHaveBeenCalled();
    expect(seams.actions!.state).toBeNull();
  });
});
