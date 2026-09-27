import type { AppMode } from '@campus-ball/shared/contract';

export type ModeSwitchCopy = {
  /** The mode this would move to. */
  target: AppMode;
  label: string;
  /** What the mode named by the card currently shows. */
  current: string;
  /** What stops being pushed. Rule 1: nothing goes quiet without saying so. */
  goesQuiet: string;
  /** Rule 1 again, and the half people do not believe until it is written down. */
  keeps: string;
};

/**
 * **The switch appears only once it is not noise — owner, §7.**
 *
 * *"It appears only once you hold a fixture or an invitation to organise. Everybody else's app is
 * exactly what it is today."* The server decides that and sends `canOrganize`; the client does not
 * infer it from having seen an organiser fixture once, because the answer is about the account
 * rather than about what is on screen.
 */
export function showsModeSwitch(profile: { canOrganize?: boolean } | null): boolean {
  return profile?.canOrganize === true;
}

/**
 * **What switching costs you, said before you do it.**
 *
 * §7's first rule is that *"nothing goes quiet without saying so, and nothing is lost"*, and the
 * owner's reason is specific: **a missed at-risk match is invisible until somebody's evening
 * collapses** — the one failure this feature could cause and never be blamed for. So the copy has
 * two halves that must always travel together: what stops being pushed, and what still reaches you.
 *
 * **Suppressed means not pushed, never discarded.** The server queues it and replays it when the
 * mode changes, so "waits for you" is a promise the schema keeps rather than a reassurance.
 */
export function modeSwitchCopy(current: AppMode): ModeSwitchCopy {
  return current === 'playing'
    ? {
      target: 'organizing',
      label: 'Switch to organising',
      current: 'Your squads, matches and player profile are in view.',
      goesQuiet: 'Notifications about your squads’ matches stop being pushed while you organise.',
      keeps: 'Matches you are playing in still reach you, and anything held back is waiting when you switch back.',
    }
    : {
      target: 'playing',
      label: 'Switch to playing',
      current: 'The fixtures and competitions you run are in view.',
      goesQuiet: 'Notifications about fixtures you run stop being pushed while you play.',
      keeps: 'Nothing is lost — they are waiting when you switch back.',
    };
}

/** What the current mode is called where a person has to recognise it, not be taught it. */
export function modeName(mode: AppMode): string {
  return mode === 'organizing' ? 'Organising' : 'Playing';
}

/**
 * **The refusal the server can still give, in words that say what to do about it.**
 *
 * `canOrganize` normally keeps the switch off the screen entirely, but the two can disagree — the
 * last fixture someone organised can end between the profile load and the tap. The server answers
 * `forbidden`; on its own that reads as "you are not allowed", which is wrong. Organising is not a
 * permission somebody grants: it is a mode that exists once you have a fixture to run.
 */
export function modeSwitchRefusal(): string {
  return 'Organising mode appears once you are running a fixture. Arrange one, or accept an invitation to organise, and it will be here.';
}
