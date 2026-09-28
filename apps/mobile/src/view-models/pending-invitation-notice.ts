import type { MyProfile, SquadInvitation } from '@campus-ball/shared/contract';

import type { ExperienceMode } from '@/providers/experience-mode-provider';
import { needsOnboarding } from '@/view-models/onboarding';
import { needsRoleChoice } from '@/view-models/role-choice';
import { needsTour, tourAppliesTo } from '@/view-models/tour';

/** Entry/setup surfaces finish before a product-level invitation can interrupt the account. */
const ENTRY_PATHS = new Set(['/entry', '/sign-in', '/welcome', '/onboarding', '/tour']);

export type PendingInvitationNoticeCopy = {
  title: string;
  message: string;
};

type NoticeProfile = Pick<MyProfile, 'appMode' | 'onboardingVersion'> & {
  appModeChosen?: boolean;
};

/**
 * The cheap gate, before any account request.
 *
 * Guest invitations belong only to the disposable demo world. A real-account notice must never
 * make that world look like it has sent somebody a real request, and entry/setup screens already
 * own the question in front of the person.
 */
export function pendingInvitationNoticeMayProbe(
  mode: ExperienceMode | null,
  pathname: string,
): boolean {
  return mode === 'real' && !ENTRY_PATHS.has(pathname);
}

/**
 * The account gate, after the profile and local tour version are known.
 *
 * Role choice, setup and the walkthrough are ordered entry obligations. The notice waits for them
 * rather than racing a modal against their redirects. When any one finishes and returns to the
 * product tree, the runtime probes again in the same launch.
 */
export function pendingInvitationNoticeAccountReady(
  profile: NoticeProfile,
  seenTourVersion: number | null,
): boolean {
  if (needsRoleChoice(profile) || needsOnboarding(profile.onboardingVersion)) return false;
  return !(tourAppliesTo(profile.appMode) && needsTour(seenTourVersion));
}

/** Copy is derived from the complete pending list, never from a cached count. */
export function pendingInvitationNoticeCopy(
  invitations: readonly SquadInvitation[],
): PendingInvitationNoticeCopy | null {
  const first = invitations[0];
  if (!first) return null;
  if (invitations.length === 1) {
    return {
      title: 'Squad invitation',
      message: `${first.invitedByName} invited you to join ${first.squad.name}.`,
    };
  }
  return {
    title: `${invitations.length} squad invitations`,
    message: `You have ${invitations.length} squad invitations waiting for your answer.`,
  };
}
