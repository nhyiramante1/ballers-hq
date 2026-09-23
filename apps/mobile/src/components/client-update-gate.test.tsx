import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-blur` reads `__DEV__` at module load, like `expo-image` and `expo-symbols` before it, so a
 * suite that imports the dialog fails at collection rather than in a test. Same idiom as the others.
 */
vi.mock('expo-blur', () => ({ BlurView: () => null }));

vi.mock('@/lib/client-build', () => ({
  CLIENT_BUILD: 19,
  fetchClientBuildPolicy: vi.fn(),
}));

import { ClientUpdateGateScreen } from './client-update-gate';
import type { AlertDialogProps } from './ui/alert-dialog';

/**
 * **The gate composes one dialog; it no longer draws anything itself — CV-181.**
 *
 * So these read the props it hands to `AlertDialog`. That is the decision half, and the half a
 * redesign can quietly change: which actions exist, whether the thing can be dismissed, what the
 * copy says. **The mechanism half — that `dismissible: false` actually refuses the backdrop and
 * the hardware back button — is proved in `ui/alert-dialog.test.tsx`**, because a composition test
 * asserting a prop proves nothing about what the prop does.
 *
 * That split is CV-182's finding applied deliberately: a guard that pins a call is not a guard that
 * pins a result, and the two need separate homes.
 */
function props(node: unknown): AlertDialogProps {
  return (node as ReactElement<AlertDialogProps>).props;
}

function text(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join(' ');
  if (node === null || typeof node !== 'object') return '';
  return text((node as ReactElement<{ children?: unknown }>).props?.children);
}

const screen = (overrides: Partial<Parameters<typeof ClientUpdateGateScreen>[0]> = {}) =>
  props(ClientUpdateGateScreen({
    gate: 'blocked',
    updateUrl: 'https://apps.apple.com/app/id123',
    onUpdate: vi.fn(),
    onDismiss: vi.fn(),
    ...overrides,
  }));

const labels = (dialog: AlertDialogProps) => (dialog.actions ?? []).map((action) => action.label);

describe('the blocked state', () => {
  it('offers exactly one way forward', () => {
    const dialog = screen({ gate: 'blocked' });

    expect(dialog.title).toContain('Update Calvin Ballers to continue');
    expect(labels(dialog)).toEqual(['Update app']);
  });

  it('runs the update when that one action is taken', () => {
    const onUpdate = vi.fn();

    screen({ gate: 'blocked', onUpdate }).actions?.[0]?.onPress();

    expect(onUpdate).toHaveBeenCalledOnce();
  });

  /** **This is what makes it a block.** See `ui/alert-dialog` for what the flag then refuses. */
  it('cannot be dismissed', () => {
    expect(screen({ gate: 'blocked' }).dismissible).toBe(false);
  });
});

describe('the nudge state', () => {
  it('offers the update and a way to wave it away', () => {
    const dialog = screen({ gate: 'nudge' });

    expect(dialog.title).toContain('A newer Calvin Ballers is ready');
    expect(labels(dialog)).toEqual(['Not now', 'Update app']);
  });

  it('can be dismissed, and dismissing is what "Not now" does', () => {
    const onDismiss = vi.fn();
    const dialog = screen({ gate: 'nudge', onDismiss });

    expect(dialog.dismissible).toBe(true);
    dialog.actions?.[0]?.onPress();

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

/**
 * **No store link means no button** — the owner's instruction, and the reason the link is served
 * rather than compiled in. A button that opens nothing, on a dialog nobody can dismiss, strands
 * the person completely.
 */
describe('when there is nowhere to send anybody', () => {
  it('offers no action at all', () => {
    expect(labels(screen({ updateUrl: null }))).toEqual([]);
  });

  it('puts the instructions in the message instead', () => {
    const dialog = screen({ updateUrl: null });

    expect(dialog.message).toContain('search for');
    expect(dialog.message).toContain('Calvin Ballers');
  });
});

/**
 * **A store that refuses to open has to say so where it happened.** The person may be on a dialog
 * they cannot leave; a failure that only logs leaves them tapping a button that appears dead.
 */
describe('when the store refuses to open', () => {
  const failed = () => screen({
    updateError: 'Could not open the app store. Search for Calvin Ballers on your device.',
  });

  it('says so, as an alert', () => {
    const footnote = failed().footnote as ReactElement<{ accessibilityRole?: string }>;

    expect(footnote.props.accessibilityRole).toBe('alert');
    expect(text(footnote)).toContain('Could not open the app store');
  });

  it('stays blocked, with the same single action', () => {
    expect(failed().dismissible).toBe(false);
    expect(labels(failed())).toEqual(['Update app']);
  });

  it('says nothing when the store opened fine', () => {
    expect(screen().footnote).toBeUndefined();
  });
});
