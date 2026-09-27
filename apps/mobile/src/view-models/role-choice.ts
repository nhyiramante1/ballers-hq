import type { AppMode, MyProfile } from '@campus-ball/shared/contract';

import { needsOnboarding } from '@/view-models/onboarding';

/**
 * **The first question the app asks — owner, 2026-09-26.**
 *
 * *"Are you going to be playing matches, or are you going to be organising matches for people to
 * play?"* One account can hold both roles, each with its own screens, so the answer is a starting
 * mode rather than an identity: it is stored on the account and switched later in Account → Mode.
 * This supersedes `ORGANISER_ROLE_DESIGN.md` §7's "the switch appears only once you hold a
 * fixture" — the choice is now offered up front, to everyone, once.
 */
export type RoleOption = {
  mode: AppMode;
  title: string;
  body: string;
};

/** Two cards and nothing else: the owner's rule is that first open must not overwhelm. */
export const ROLE_OPTIONS: readonly RoleOption[] = [
  {
    mode: 'playing',
    title: 'I’ll play',
    body: 'Join a squad, say you’re in, turn up.',
  },
  {
    mode: 'organizing',
    title: 'I’ll organise',
    body: 'Run matches, leagues and tournaments between squads.',
  },
] as const;

/**
 * **Playing is chosen before anyone taps — owner, 2026-09-26.** Most people who open the app are here
 * to play, so for them this screen is one tap ("Start playing"); organising stays one tap away.
 */
export const DEFAULT_ROLE: AppMode = 'playing';

/** Whether a card is the quieter one: the organiser card is shown compact, without its drawing. */
export function isCompactRoleCard(mode: AppMode): boolean {
  return mode !== DEFAULT_ROLE;
}

/** Where the answer can be changed, in the words of the path a person actually taps. */
export const ROLE_SWITCH_PATH = ['Profile', 'Account', 'Mode'] as const;

/**
 * Whether this account still has to answer.
 *
 * **Only an explicit `false` asks.** The contract reads a missing `appModeChosen` as answered, so a
 * server that has never heard of the question can never trap somebody on this screen — the same
 * rule as every other additive field: an older server means the older app, never a blocked one.
 */
export function needsRoleChoice(
  profile: Pick<MyProfile, 'onboardingVersion'> & { appModeChosen?: boolean },
): boolean {
  return profile.appModeChosen === false;
}

/**
 * Where the app goes once the answer is saved.
 *
 * A brand-new account still has setup to do, so the answer leads into it; an account that finished
 * setup long ago (everyone on build 19, asked once when build 20 arrives) goes straight to the app,
 * which by then shows the tabs of the mode it chose.
 */
export function roleChoiceDestination(onboardingVersion: number): '/onboarding' | '/' {
  return needsOnboarding(onboardingVersion) ? '/onboarding' : '/';
}

/** The primary control's words: it names what happens, and waits for a choice before offering it. */
export function roleChoiceContinueLabel(selected: AppMode | null, saving: boolean): string {
  if (saving) return 'Saving…';
  if (selected === 'organizing') return 'Start organising';
  if (selected === 'playing') return 'Start playing';
  return 'Choose one to continue';
}
