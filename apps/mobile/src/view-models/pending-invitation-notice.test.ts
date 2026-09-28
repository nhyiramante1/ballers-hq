import type { SquadInvitation } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  pendingInvitationNoticeAccountReady,
  pendingInvitationNoticeCopy,
  pendingInvitationNoticeMayProbe,
} from './pending-invitation-notice';

const invitation = (id: string, squadName: string, invitedByName: string): SquadInvitation => ({
  id,
  squad: {
    id: `squad-${id}`,
    name: squadName,
    handle: squadName.toLowerCase().replaceAll(' ', '-'),
    crest: null,
    memberCount: 4,
  },
  invitedByName,
  createdAt: '2026-09-28T12:00:00.000Z',
});

describe('pending invitation notice entry gates', () => {
  it('probes only for a real account on a settled product route', () => {
    expect(pendingInvitationNoticeMayProbe('real', '/')).toBe(true);
    expect(pendingInvitationNoticeMayProbe('real', '/match/one')).toBe(true);
    expect(pendingInvitationNoticeMayProbe('guest', '/')).toBe(false);
    expect(pendingInvitationNoticeMayProbe(null, '/')).toBe(false);
    for (const pathname of ['/entry', '/sign-in', '/welcome', '/onboarding', '/tour']) {
      expect(pendingInvitationNoticeMayProbe('real', pathname)).toBe(false);
    }
  });

  it('waits for role choice and setup before interrupting the account', () => {
    expect(pendingInvitationNoticeAccountReady({
      appMode: 'playing', onboardingVersion: 2, appModeChosen: false,
    }, 2)).toBe(false);
    expect(pendingInvitationNoticeAccountReady({
      appMode: 'playing', onboardingVersion: 0, appModeChosen: true,
    }, 2)).toBe(false);
  });

  it('waits for an owed player tour but does not invent an organiser tour', () => {
    expect(pendingInvitationNoticeAccountReady({
      appMode: 'playing', onboardingVersion: 2, appModeChosen: true,
    }, 1)).toBe(false);
    expect(pendingInvitationNoticeAccountReady({
      appMode: 'organizing', onboardingVersion: 2, appModeChosen: true,
    }, null)).toBe(true);
    expect(pendingInvitationNoticeAccountReady({
      appMode: 'playing', onboardingVersion: 2, appModeChosen: true,
    }, 2)).toBe(true);
  });
});

describe('pending invitation notice copy', () => {
  it('renders nothing for the ordinary empty state', () => {
    expect(pendingInvitationNoticeCopy([])).toBeNull();
  });

  it('names the sender and squad when one answer is waiting', () => {
    expect(pendingInvitationNoticeCopy([
      invitation('one', 'Riverside FC', 'Ada Keeper'),
    ])).toEqual({
      title: 'Squad invitation',
      message: 'Ada Keeper invited you to join Riverside FC.',
    });
  });

  it('states the complete count when several answers are waiting', () => {
    expect(pendingInvitationNoticeCopy([
      invitation('one', 'Riverside FC', 'Ada Keeper'),
      invitation('two', 'Northgate Athletic', 'Grace Striker'),
    ])).toEqual({
      title: '2 squad invitations',
      message: 'You have 2 squad invitations waiting for your answer.',
    });
  });
});
