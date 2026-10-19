import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const runtime = vi.hoisted(() => ({
  listMyInvitations: vi.fn(),
  me: vi.fn(),
  mode: 'real' as 'real' | 'guest' | null,
  notice: null as null | { title: string; message: string },
  pathname: '/',
  probe: { current: 'idle' as 'idle' | 'checking' | 'done' },
  push: vi.fn(),
  readTour: vi.fn(),
  appStateListener: null as null | ((state: string) => void),
  readAnnounced: vi.fn(async () => [] as string[]),
  writeAnnounced: vi.fn(async () => undefined),
  setNotice: vi.fn(),
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useEffect: ((effect: () => void | (() => void)) => { effect(); }) as typeof actual.useEffect,
    useRef: (() => runtime.probe) as typeof actual.useRef,
    useState: (() => [runtime.notice, runtime.setNotice]) as typeof actual.useState,
  };
});

vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    AppState: {
      addEventListener: (_event: string, listener: (state: string) => void) => {
        runtime.appStateListener = listener;
        return { remove: () => { runtime.appStateListener = null; } };
      },
    },
  };
});
vi.mock('expo-router', () => ({ router: { push: runtime.push }, usePathname: () => runtime.pathname }));
vi.mock('@/hooks/use-match-api', () => ({
  useMatchApi: () => ({ me: runtime.me, listMyInvitations: runtime.listMyInvitations }),
}));
vi.mock('@/hooks/use-tour-store', () => ({ useTourStore: () => ({ read: runtime.readTour }) }));
vi.mock('@/lib/dismissed-invitations-store', () => ({
  dismissedInvitationsStore: () => ({ read: runtime.readAnnounced, write: runtime.writeAnnounced }),
}));
vi.mock('@/providers/experience-mode-provider', () => ({
  useExperienceMode: () => ({ mode: runtime.mode }),
}));

import { PendingInvitationNotice, PendingInvitationNoticeDialog } from './pending-invitation-notice';
import type { AlertDialogProps } from './ui/alert-dialog';

function props(node: unknown): AlertDialogProps {
  return (node as ReactElement<AlertDialogProps>).props;
}

function runtimeProps(node: unknown): {
  onDismiss: () => void;
  onView: () => void;
} {
  return (node as ReactElement<{ onDismiss: () => void; onView: () => void }>).props;
}

describe('pending invitation notice actions', () => {
  it('offers the existing invitation list and an explicit deferral', () => {
    const dialog = props(PendingInvitationNoticeDialog({
      notice: { title: 'Squad invitation', message: 'Ada invited you to join Riverside FC.' },
      onDismiss: vi.fn(),
      onView: vi.fn(),
    }));

    expect(dialog.dismissible).toBe(true);
    expect(dialog.actions?.map((action) => action.label)).toEqual(['Later', 'View']);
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

describe('pending invitation notice runtime', () => {
  beforeEach(() => {
    runtime.listMyInvitations.mockReset();
    runtime.me.mockReset();
    runtime.mode = 'real';
    runtime.notice = null;
    runtime.pathname = '/';
    runtime.probe.current = 'idle';
    runtime.push.mockReset();
    runtime.appStateListener = null;
    runtime.readAnnounced.mockReset();
    runtime.readAnnounced.mockResolvedValue([]);
    runtime.readTour.mockReset();
    runtime.setNotice.mockReset();
  });

  it('reads the viewer list once and does not probe again after navigation', async () => {
    runtime.me.mockResolvedValue({ appMode: 'playing', appModeChosen: true, onboardingVersion: 999 });
    runtime.readTour.mockResolvedValue(999);
    runtime.listMyInvitations.mockResolvedValue([{
      id: 'invite-one',
      squad: { id: 'squad-one', name: 'Riverside FC', handle: 'riverside-fc', crest: null, memberCount: 4 },
      invitedByName: 'Ada Keeper',
      createdAt: '2026-09-28T12:00:00.000Z',
    }]);

    expect(PendingInvitationNotice()).toBeNull();
    await vi.waitFor(() => expect(runtime.setNotice).toHaveBeenCalledWith({
      title: 'Squad invitation',
      message: 'Ada Keeper invited you to join Riverside FC.',
      ids: ['invite-one'],
    }));
    expect(runtime.probe.current).toBe('done');

    runtime.pathname = '/match/one';
    PendingInvitationNotice();
    expect(runtime.me).toHaveBeenCalledOnce();
    expect(runtime.listMyInvitations).toHaveBeenCalledOnce();
  });

  it('does not read real invitations from the guest world', () => {
    runtime.mode = 'guest';

    expect(PendingInvitationNotice()).toBeNull();
    expect(runtime.me).not.toHaveBeenCalled();
    expect(runtime.listMyInvitations).not.toHaveBeenCalled();
  });

  it('leaves the probe available after an entry obligation redirects', async () => {
    runtime.me.mockResolvedValue({ appMode: 'playing', appModeChosen: false, onboardingVersion: 999 });
    runtime.readTour.mockResolvedValue(999);

    PendingInvitationNotice();
    await vi.waitFor(() => expect(runtime.me).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(runtime.probe.current).toBe('idle'));
    expect(runtime.listMyInvitations).not.toHaveBeenCalled();
  });

  it('falls through after a failed account read without opening a notice loop', async () => {
    runtime.me.mockRejectedValue(new Error('offline'));
    runtime.readTour.mockResolvedValue(999);

    expect(PendingInvitationNotice()).toBeNull();
    await vi.waitFor(() => expect(runtime.probe.current).toBe('done'));
    expect(runtime.listMyInvitations).not.toHaveBeenCalled();
    expect(runtime.setNotice).not.toHaveBeenCalled();
  });

  it('routes the preferred action to the existing answer screen and closes the notice', () => {
    runtime.notice = { title: 'Squad invitation', message: 'Ada invited you to join Riverside FC.', ids: ['invite-one'] } as never;
    runtime.probe.current = 'done';
    const dialog = runtimeProps(PendingInvitationNotice());

    dialog.onView();

    expect(runtime.setNotice).toHaveBeenCalledWith(null);
    expect(runtime.push).toHaveBeenCalledWith('/squads');
    // Either answer records the invitation as announced, so it is not raised again next launch.
    expect(runtime.writeAnnounced).toHaveBeenCalledWith(['invite-one']);
  });
});

describe('pending invitation notice on returning to the app (owner, 2026-09-28)', () => {
  beforeEach(() => {
    runtime.listMyInvitations.mockReset();
    runtime.me.mockReset();
    runtime.mode = 'real';
    runtime.notice = null;
    runtime.pathname = '/';
    runtime.probe.current = 'idle';
    runtime.appStateListener = null;
    runtime.readAnnounced.mockReset();
    runtime.readAnnounced.mockResolvedValue([]);
    runtime.readTour.mockReset();
    runtime.setNotice.mockReset();
  });

  it('looks again when the app returns to the foreground after the launch probe found nothing', async () => {
    runtime.me.mockResolvedValue({ appMode: 'playing', appModeChosen: true, onboardingVersion: 999 });
    runtime.readTour.mockResolvedValue(999);
    runtime.listMyInvitations.mockResolvedValueOnce([]).mockResolvedValueOnce([{
      id: 'invite-late',
      squad: { id: 'squad-one', name: 'Jama Black Stars', handle: 'jama', crest: null, memberCount: 9 },
      invitedByName: 'Nhyira',
      createdAt: '2026-09-29T02:36:49.083Z',
    }]);

    PendingInvitationNotice();
    await vi.waitFor(() => expect(runtime.probe.current).toBe('done'));
    expect(runtime.setNotice).toHaveBeenLastCalledWith(null);

    runtime.appStateListener?.('active');
    await vi.waitFor(() => expect(runtime.setNotice).toHaveBeenLastCalledWith({
      title: 'Squad invitation',
      message: 'Nhyira invited you to join Jama Black Stars.',
      ids: ['invite-late'],
    }));
    expect(runtime.listMyInvitations).toHaveBeenCalledTimes(2);
  });

  it('ignores background transitions and coalesces active signals while a re-check is pending', async () => {
    let finish!: (invitations: never[]) => void;
    runtime.me.mockResolvedValue({ appMode: 'playing', appModeChosen: true, onboardingVersion: 999 });
    runtime.readTour.mockResolvedValue(999);
    runtime.listMyInvitations
      .mockResolvedValueOnce([])
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));

    PendingInvitationNotice();
    await vi.waitFor(() => expect(runtime.probe.current).toBe('done'));

    runtime.appStateListener?.('background');
    runtime.appStateListener?.('inactive');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(runtime.listMyInvitations).toHaveBeenCalledOnce();

    runtime.appStateListener?.('active');
    runtime.appStateListener?.('active');
    await vi.waitFor(() => expect(runtime.listMyInvitations).toHaveBeenCalledTimes(2));
    expect(runtime.probe.current).toBe('checking');

    finish([]);
    await vi.waitFor(() => expect(runtime.probe.current).toBe('done'));
    expect(runtime.listMyInvitations).toHaveBeenCalledTimes(2);
  });

  it('keeps an already-announced invitation quiet when foreground discovers it again', async () => {
    runtime.me.mockResolvedValue({ appMode: 'playing', appModeChosen: true, onboardingVersion: 999 });
    runtime.readTour.mockResolvedValue(999);
    runtime.readAnnounced.mockResolvedValue(['invite-late']);
    runtime.listMyInvitations.mockResolvedValueOnce([]).mockResolvedValueOnce([{
      id: 'invite-late',
      squad: { id: 'squad-one', name: 'Jama Black Stars', handle: 'jama', crest: null, memberCount: 9 },
      invitedByName: 'Nhyira',
      createdAt: '2026-09-29T02:36:49.083Z',
    }]);

    PendingInvitationNotice();
    await vi.waitFor(() => expect(runtime.probe.current).toBe('done'));
    runtime.appStateListener?.('active');
    await vi.waitFor(() => expect(runtime.listMyInvitations).toHaveBeenCalledTimes(2));

    expect(runtime.setNotice).not.toHaveBeenCalledWith(expect.objectContaining({ ids: ['invite-late'] }));
    expect(runtime.setNotice).toHaveBeenLastCalledWith(null);
  });
});
