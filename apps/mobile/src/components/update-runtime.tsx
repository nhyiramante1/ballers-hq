import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, TextInput, View } from 'react-native';

import { LoadingBall } from '@/components/ui/loading-ball';
import { useTheme } from '@/hooks/use-theme';
import { appMutationPending } from '@/lib/app-update-safety';
import { checkAndApplyLaunchUpdate, type LaunchUpdateResult } from '@/lib/app-updates';
import { launchSplash } from '@/lib/launch-splash';
import { createLaunchUpdateController, safeForegroundUpdate, updatesAllowed, type UpdateLaunchPhase } from '@/lib/launch-update-controller';
import { nativeSecureStore } from '@/lib/secure-store';
import { createUpdateBannerController, type UpdateBannerState } from '@/lib/update-banner';
import { createRequiredUpdateController } from '@/lib/required-update';
import { subscribeRequiredUpdate } from '@/lib/required-update-signal';
import { UpdateBannerContext } from '@/providers/update-banner-context';

const ATTEMPT_KEY = 'ballers-update-reload-attempt';

export function LaunchUpdateGate({ children }: { children: ReactNode }) {
  const enabled = updatesAllowed(Platform.OS, __DEV__, Updates.isEnabled);
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  currentPath.current = pathname;
  const interacted = useRef(false);
  const [phase, setPhase] = useState<UpdateLaunchPhase>(enabled ? 'checking' : 'ready');
  const [opened, setOpened] = useState(!enabled);
  const [banner, setBanner] = useState<UpdateBannerState>(null);
  const bannerController = useRef<ReturnType<typeof createUpdateBannerController> | null>(null);

  useEffect(() => {
    console.info('[launch-update] mounted', { enabled, platform: Platform.OS, development: __DEV__,
      nativeEnabled: Updates.isEnabled, channel: Updates.channel, state: AppState.currentState,
      runtimeVersion: Updates.runtimeVersion, updateId: Updates.updateId });
    const attemptStore = {
      async get() {
        const store = nativeSecureStore();
        if (!store) throw new Error('Update attempt storage unavailable');
        return store.getItemAsync(ATTEMPT_KEY);
      },
      async set(target: string) {
        const store = nativeSecureStore();
        if (!store) throw new Error('Update attempt storage unavailable');
        await store.setItemAsync(ATTEMPT_KEY, target);
      },
    };
    const updates = createUpdateBannerController({ client: Updates, attemptStore, onChange: setBanner,
      isSafe: () => AppState.currentState === 'active' && safeForegroundUpdate(
        currentPath.current, appMutationPending(), Boolean(TextInput.State.currentlyFocusedInput()),
      ),
    });
    bannerController.current = updates;
    // Cold/foreground and required checks share one flight, including the check-before-fetch gap.
    let checking: Promise<LaunchUpdateResult> | null = null;
    const run = (options: Parameters<typeof checkAndApplyLaunchUpdate>[1]) => {
      if (checking) return checking;
      if (updates.hasPending()) return Promise.resolve('deferred' as const);
      checking = checkAndApplyLaunchUpdate(updates.client, { ...options, attemptStore }).then(result => {
        updates.automaticResult(result);
        return result;
      }).finally(() => { checking = null; });
      return checking;
    };
    const required = createRequiredUpdateController({
      isActive: () => AppState.currentState === 'active',
      isSafe: () => safeForegroundUpdate(currentPath.current, appMutationPending(), Boolean(TextInput.State.currentlyFocusedInput())),
      hasPending: () => updates.hasPending(),
      hasAttempted: () => updates.hasAttempted(),
      requireUpdate: () => updates.requireUpdate(),
      restartPending: () => updates.restart(true),
      run,
    });
    const controller = createLaunchUpdateController({
      enabled,
      foregroundAllowed: () => !interacted.current && safeForegroundUpdate(
        currentPath.current, appMutationPending(), Boolean(TextInput.State.currentlyFocusedInput()),
      ),
      isActive: () => AppState.currentState === 'active',
      onPhase(next) {
        if (next === 'ready') setOpened(true);
        if (next === 'checking' || next === 'downloading') launchSplash.release();
        console.info('[launch-update] phase', { phase: next, state: AppState.currentState });
        setPhase(next);
      },
      run: async options => {
        if (updates.hasPending()) return 'deferred';
        const startedAt = Date.now();
        console.info('[launch-update] check started', { budgetMs: options.budgetMs, state: AppState.currentState });
        const result = await run(options);
        console.info('[launch-update] check finished', { result, elapsedMs: Date.now() - startedAt });
        return result;
      },
    });
    const subscription = enabled ? AppState.addEventListener('change', next => {
      controller.appState(next); required.stateChanged();
    }) : undefined;
    controller.start();
    const unsubscribe = enabled ? subscribeRequiredUpdate(required.signal) : undefined;
    // A focused input or pending write can clear without a route/AppState event. Poll only
    // safety, never the network; the required controller stays inert until a flagged response.
    const safetyTimer = enabled ? setInterval(required.stateChanged, 1000) : undefined;
    return () => {
      unsubscribe?.(); clearInterval(safetyTimer); required.stop();
      subscription?.remove(); controller.stop(); updates.stop(); bannerController.current = null;
    };
  }, [enabled]);

  return <UpdateBannerContext.Provider value={{ state: enabled && phase === 'ready' ? banner : null,
    restart: () => { void bannerController.current?.restart(); }, dismiss: () => bannerController.current?.dismiss() }}>
    <UpdateGateSurface phase={phase} opened={opened} restarting={banner?.status === 'restarting'}
      onInteraction={() => { interacted.current = true; }}>{children}</UpdateGateSurface>
  </UpdateBannerContext.Provider>;
}

export function UpdateGateSurface({ children, phase, opened, onInteraction, restarting = false }: {
  children: ReactNode; phase: UpdateLaunchPhase; opened: boolean; onInteraction: () => void; restarting?: boolean;
}) {
  const theme = useTheme();
  const blocked = phase !== 'ready' || restarting;
  return <View style={styles.fill} onTouchStart={onInteraction}>
    {opened && <View style={[styles.fill, { pointerEvents: blocked ? 'none' : 'auto' }]}
      aria-hidden={blocked} accessibilityElementsHidden={blocked} importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>}
    {(restarting || (phase !== 'ready' && phase !== 'covered')) && <View style={[styles.overlay, { backgroundColor: theme.background }]}>
      <LoadingBall label={restarting ? 'Restarting…' : phase === 'downloading' ? 'Downloading update…' : 'Checking for updates…'} />
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
});
