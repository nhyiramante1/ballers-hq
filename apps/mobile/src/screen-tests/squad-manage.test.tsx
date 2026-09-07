/**
 * **Lives outside `src/app/` on purpose — it broke the app when it did not.**
 *
 * Expo Router treats **every** file under `src/app/` as a route, so a `*.test.tsx` beside a screen
 * is bundled into the application, and its `import { vi } from 'vitest'` fails the *build* with
 * "Vitest failed to access its internal state". The owner hit exactly that: the dev server would
 * not compile at all.
 *
 * Screen tests therefore live here. `vitest.config.ts` includes `apps/mobile/src/**` so this is
 * still collected, and `screen-tests-are-outside-the-router.test.ts` in `apps/web` now fails if
 * another one is ever added under `src/app/`.
 */
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * **The third file to need this, so it is worth naming the pattern.** `expo-image` and
 * `expo-symbols` both read `__DEV__` at *module load*, which vitest does not define — so any suite
 * that transitively imports `PlayerBadge` fails at **collection**, not in a test, with a stack that
 * points at the library rather than at what pulled it in. This suite started needing it the moment
 * the founding badge landed on the manage tab.
 */
vi.mock('expo-image', () => ({ Image: 'Image' }));
vi.mock('expo-symbols', () => ({ SymbolView: (props: unknown) => ({ type: 'symbol-view', props }) }));


vi.mock('expo-router', () => ({
  router: { push: vi.fn() },
  useFocusEffect: vi.fn(),
}));
vi.mock('@/components/themed-text', () => ({ ThemedText: 'themed-text' }));
vi.mock('@/components/squad/squad-selector', () => ({ SquadSelector: 'squad-selector' }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: 'action-button' }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: 'avatar' }));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: 'centered-loading-screen' }));
vi.mock('@/components/player/squad-role-mark', () => ({ SquadRoleMark: 'squad-role-mark' }));
vi.mock('@/components/ui/screen', () => ({ Screen: 'screen' }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: vi.fn() }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: vi.fn() }));
vi.mock('@/lib/selected-squad-store', () => ({
  readSelectedSquad: vi.fn(),
  writeSelectedSquad: vi.fn(),
}));
vi.mock('@/view-models/selected-squad', () => ({
  resolveSelectedSquad: vi.fn(),
  showsSquadSwitcher: vi.fn(),
}));

import {
  ManageProfileButton,
  manageSquadForegroundState,
  manageSquadMembershipSummary,
  RemoveMemberButton,
} from '@/app/squad/manage';

type ButtonProps = {
  accessibilityLabel?: string;
  disabled?: boolean;
  label: string;
  onPress: () => void;
  tone: string;
};

describe('squad management member controls', () => {
  it('renders profile navigation as the same secondary button used by roster rows', () => {
    const onPress = vi.fn();
    const button = ManageProfileButton({ displayName: 'Ada Keeper', onPress }) as ReactElement<ButtonProps>;

    expect(button.props).toMatchObject({
      accessibilityLabel: "View Ada Keeper's profile",
      label: 'View profile',
      tone: 'secondary',
    });
    button.props.onPress();
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('uses a warning button for the recoverable first tap, red for the committing second tap', () => {
    const onPress = vi.fn();
    const firstTap = RemoveMemberButton({ confirming: false, disabled: false, onPress }) as ReactElement<ButtonProps>;
    const confirming = RemoveMemberButton({ confirming: true, disabled: true, onPress }) as ReactElement<ButtonProps>;

    expect(firstTap.props).toMatchObject({ label: 'Remove member', tone: 'warning', disabled: false });
    // Owner-reported 2026-08-24: the confirmation step should read red like this app's other
    // red tones. `dangerSoft`, not `danger` — removal is still recoverable by re-invite.
    expect(confirming.props).toMatchObject({ label: 'Tap again to remove', tone: 'dangerSoft', disabled: true });
    firstTap.props.onPress();
    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe('squad management foreground state', () => {
  it('does not call an unresolved squad selection empty', () => {
    expect(manageSquadForegroundState({ loading: true, hasSquad: false, hasError: false }))
      .toBe('loading');
    expect(manageSquadForegroundState({ loading: false, hasSquad: false, hasError: false }))
      .toBe('ready');
  });

  it('keeps a settled squad visible during focus refreshes', () => {
    expect(manageSquadForegroundState({ loading: true, hasSquad: true, hasError: false }))
      .toBe('ready');
  });
});

describe('squad management membership summary', () => {
  it('does not repeat the authoritative selector count when multiple squads make it visible', () => {
    expect(manageSquadMembershipSummary({
      memberCount: 8,
      viewerRole: 'owner',
      switcherVisible: true,
    })).toBe('You are owner');
  });

  it('keeps the authoritative membership count when the single-squad selector is hidden', () => {
    expect(manageSquadMembershipSummary({
      memberCount: 8,
      viewerRole: 'owner',
      switcherVisible: false,
    })).toBe('8 members · You are owner');
  });
});
