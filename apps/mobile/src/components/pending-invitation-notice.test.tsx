import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-blur', () => ({ BlurView: () => null }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() }, usePathname: () => '/' }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({}) }));
vi.mock('@/hooks/use-tour-store', () => ({ useTourStore: () => ({ read: vi.fn() }) }));
vi.mock('@/providers/experience-mode-provider', () => ({
  useExperienceMode: () => ({ mode: 'real' }),
}));

import { PendingInvitationNoticeDialog } from './pending-invitation-notice';
import type { AlertDialogProps } from './ui/alert-dialog';

function props(node: unknown): AlertDialogProps {
  return (node as ReactElement<AlertDialogProps>).props;
}

describe('pending invitation notice actions', () => {
  it('offers the existing invitation list and an explicit deferral', () => {
    const dialog = props(PendingInvitationNoticeDialog({
      notice: { title: 'Squad invitation', message: 'Ada invited you to join Riverside FC.' },
      onDismiss: vi.fn(),
      onView: vi.fn(),
    }));

    expect(dialog.dismissible).toBe(true);
    expect(dialog.actions?.map((action) => action.label)).toEqual(['Later', 'View invitations']);
    expect(dialog.actions?.[1]?.emphasis).toBe('preferred');
  });

  it('maps Later and View invitations to different outcomes', () => {
    const onDismiss = vi.fn();
    const onView = vi.fn();
    const dialog = props(PendingInvitationNoticeDialog({
      notice: { title: 'Squad invitation', message: 'Ada invited you to join Riverside FC.' },
      onDismiss,
      onView,
    }));

    dialog.actions?.[0]?.onPress();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onView).not.toHaveBeenCalled();

    dialog.actions?.[1]?.onPress();
    expect(onView).toHaveBeenCalledOnce();
  });
});
