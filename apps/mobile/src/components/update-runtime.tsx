import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, TextInput, View } from 'react-native';

import { LoadingBall } from '@/components/ui/loading-ball';
import { useTheme } from '@/hooks/use-theme';
import { appMutationPending } from '@/lib/app-update-safety';
import { checkAndApplyLaunchUpdate } from '@/lib/app-updates';
import { launchSplash } from '@/lib/launch-splash';
import { createLaunchUpdateController, safeForegroundUpdate, updatesAllowed, type UpdateLaunchPhase } from '@/lib/launch-update-controller';
import { nativeSecureStore } from '@/lib/secure-store';

const ATTEMPT_KEY = 'ballers-update-reload-attempt';

export function LaunchUpdateGate({ children }: { children: ReactNode }) {
  const enabled = updatesAllowed(Platform.OS, __DEV__, Updates.isEnabled);
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  currentPath.current = pathname;
  const interacted = useRef(false);
  const [phase, setPhase] = useState<UpdateLaunchPhase>(enabled ? 'checking' : 'ready');
  const [opened, setOpened] = useState(!enabled);

  useEffect(() => {
    console.info('[launch-update] mounted', { enabled, platform: Platform.OS, development: __DEV__,
      nativeEnabled: Updates.isEnabled, channel: Updates.channel, state: AppState.currentState,
      runtimeVersion: Updates.runtimeVersion, updateId: Updates.updateId });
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
        const startedAt = Date.now();
        console.info('[launch-update] check started', { budgetMs: options.budgetMs, state: AppState.currentState });
        const result = await checkAndApplyLaunchUpdate(Updates, {
          ...options,
          attemptStore: {
            async get() {
              const store = nativeSecureStore();
              if (!store) throw new Error('Update attempt storage unavailable');
              return store.getItemAsync(ATTEMPT_KEY);
            },
            async set(target) {
              const store = nativeSecureStore();
              if (!store) throw new Error('Update attempt storage unavailable');
              await store.setItemAsync(ATTEMPT_KEY, target);
            },
          },
        });
        console.info('[launch-update] check finished', { result, elapsedMs: Date.now() - startedAt });
        return result;
      },
    });
    const subscription = enabled ? AppState.addEventListener('change', controller.appState) : undefined;
    controller.start();
    return () => { subscription?.remove(); controller.stop(); };
  }, [enabled]);

  return <UpdateGateSurface phase={phase} opened={opened} onInteraction={() => { interacted.current = true; }}>
    {children}
  </UpdateGateSurface>;
}

export function UpdateGateSurface({ children, phase, opened, onInteraction }: {
  children: ReactNode; phase: UpdateLaunchPhase; opened: boolean; onInteraction: () => void;
}) {
  const theme = useTheme();
  const blocked = phase !== 'ready';
  return <View style={styles.fill} onTouchStart={onInteraction}>
    {opened && <View style={[styles.fill, { pointerEvents: blocked ? 'none' : 'auto' }]}
      aria-hidden={blocked} accessibilityElementsHidden={blocked} importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>}
    {phase !== 'ready' && phase !== 'covered' && <View style={[styles.overlay, { backgroundColor: theme.background }]}>
      <LoadingBall label={phase === 'downloading' ? 'Downloading update…' : 'Checking for updates…'} />
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlay: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
});
