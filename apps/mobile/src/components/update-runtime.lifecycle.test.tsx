import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({
  state: 'inactive' as string | null,
  focused: false,
  effects: [] as Array<() => void | (() => void)>,
  listener: null as null | ((state: string) => void),
  remove: vi.fn(), release: vi.fn(),
  check: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
  fetch: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } })),
  reload: vi.fn(async () => undefined),
  get: vi.fn(async (): Promise<string | null> => null),
  set: vi.fn(async () => undefined),
}));
vi.mock('react', async importOriginal => ({ ...await importOriginal<typeof import('react')>(),
  useEffect: (effect: () => void | (() => void)) => { seams.effects.push(effect); },
}));
vi.mock('react-native', () => ({
  View: ({ children }: { children?: unknown }) => children ?? null,
  StyleSheet: { create: (styles: unknown) => styles },
  Platform: { OS: 'ios' }, TextInput: { State: { currentlyFocusedInput: () => seams.focused ? {} : null } },
  AppState: { get currentState() { return seams.state; }, addEventListener: (_event: string, listener: (state: string) => void) => {
    seams.listener = listener; return { remove: seams.remove };
  } },
}));
vi.mock('expo-router', () => ({ usePathname: () => '/' }));
vi.mock('expo-updates', () => ({ isEnabled: true, channel: null, updateId: 'installed', runtimeVersion: '0b4273df-test-runtime',
  checkForUpdateAsync: seams.check, fetchUpdateAsync: seams.fetch, reloadAsync: seams.reload,
}));
vi.mock('@/components/ui/loading-ball', () => ({ LoadingBall: ({ label }: { label: string }) => <span>{label}</span> }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#101713' }) }));
vi.mock('@/lib/launch-splash', () => ({ launchSplash: { release: seams.release } }));
vi.mock('@/lib/secure-store', () => ({ nativeSecureStore: () => ({ getItemAsync: seams.get, setItemAsync: seams.set }) }));

import { LaunchUpdateGate } from './update-runtime';
import { observeRequiredUpdate } from '@/lib/required-update-signal';
import { trackAppMutation } from '@/lib/app-update-safety';

describe('real native launch wiring with simulated SDK and AppState', () => {
  let cleanup: void | (() => void);
  beforeEach(() => {
    vi.useFakeTimers(); vi.stubGlobal('__DEV__', false); vi.clearAllMocks();
    seams.state = 'inactive'; seams.effects.length = 0; seams.listener = null;
    seams.focused = false;
    seams.check.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
    seams.fetch.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } });
    seams.get.mockResolvedValue(null);
  });
  afterEach(() => { cleanup?.(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const mount = () => {
    const markup = renderToStaticMarkup(<LaunchUpdateGate><span>APP</span></LaunchUpdateGate>);
    cleanup = seams.effects[0]!();
    return markup;
  };
  const activate = () => { seams.state = 'active'; seams.listener!('active'); };

  it('wires a mid-session flagged response directly to the real check/fetch/reload path', async () => {
    seams.state = 'active'; seams.check.mockResolvedValueOnce({ isAvailable: false, isRollBackToEmbedded: false });
    mount(); await vi.advanceTimersByTimeAsync(0);
    expect(seams.check).toHaveBeenCalledOnce(); expect(seams.reload).not.toHaveBeenCalled();
    observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': '1' } }));
    observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': '1' } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(seams.check).toHaveBeenCalledTimes(2); expect(seams.fetch).toHaveBeenCalledOnce();
    expect(seams.set).toHaveBeenCalledWith('ballers-update-reload-attempt', 'new');
    expect(seams.reload).toHaveBeenCalledOnce();
  });

  it.each(['focused input', 'pending write'])('downloads immediately but the safety timer waits for %s to clear', async busy => {
    seams.state = 'active'; seams.check.mockResolvedValueOnce({ isAvailable: false, isRollBackToEmbedded: false });
    mount(); await vi.advanceTimersByTimeAsync(0);
    seams.focused = busy === 'focused input'; const finish = busy === 'pending write' ? trackAppMutation('POST') : () => undefined;
    try {
      observeRequiredUpdate(new Response(null, { headers: { 'X-Update-Required': '1' } }));
      await vi.advanceTimersByTimeAsync(0);
      expect(seams.fetch).toHaveBeenCalledOnce(); expect(seams.reload).not.toHaveBeenCalled();
      seams.focused = false; finish(); await vi.advanceTimersByTimeAsync(1000);
      expect(seams.reload).toHaveBeenCalledOnce();
    } finally { finish(); }
  });

  it.each(['unknown', 'inactive', null])('checks and applies from initial %s even with null channel metadata', async initial => {
    seams.state = initial;
    expect(mount()).toContain('Checking for updates…');
    expect(seams.release).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(500);
    expect(seams.check).not.toHaveBeenCalled();
    activate();
    await vi.advanceTimersByTimeAsync(0);
    expect(seams.check).toHaveBeenCalledOnce();
    expect(seams.fetch).toHaveBeenCalledOnce();
    expect(seams.release).toHaveBeenCalledTimes(3);
    expect(seams.set).toHaveBeenCalledWith('ballers-update-reload-attempt', 'new');
    expect(seams.reload).toHaveBeenCalledOnce();
  });

  it('contains an offline SDK error and tries again on the next cold mount', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    seams.check.mockRejectedValueOnce(new Error('offline'));
    seams.state = 'active'; mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(seams.reload).not.toHaveBeenCalled();
    cleanup?.(); seams.effects.length = 0;
    mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(seams.check).toHaveBeenCalledTimes(2);
    expect(seams.reload).toHaveBeenCalledOnce();
  });

  it('does not reload a download that finishes after the total launch hold expires', async () => {
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    seams.fetch.mockImplementation(async () => {
      await pending; return { isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } };
    });
    seams.state = 'active'; mount();
    await vi.advanceTimersByTimeAsync(8000);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(seams.check).toHaveBeenCalledOnce();
    expect(seams.fetch).toHaveBeenCalledOnce();
    expect(seams.set).not.toHaveBeenCalled();
    expect(seams.reload).not.toHaveBeenCalled();
  });
});
