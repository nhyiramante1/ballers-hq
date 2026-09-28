import type { PlayerSummary } from '@campus-ball/shared/contract';

/**
 * What the back of a player's shirt says, and what to nudge them to add when it cannot say it.
 *
 * **The jersey is identity, not assessment.** It carries the two things a squad shirt carries —
 * a name across the shoulders and a number below it — and nothing else. The rating, reliability
 * and stats live in the crest beneath it, deliberately: DESIGN_DIRECTION asks that reliability
 * never be framed as a grade, and a number stamped on a shirt is the least grade-like way to
 * show a jersey number the app already stores.
 *
 * **Both source fields are nullable, and most accounts today have neither.** `nickname` is the
 * optional football name; `jerseyNo` is the optional shirt number. So the empty state is the
 * common case, not the edge, and this returns what each state should render rather than leaving
 * a component to re-derive it. The presentation split — name big, number huge, real name in
 * script beneath — is the reference the owner chose; the rules for when each part appears are
 * here so they can be tested without a renderer.
 */
export type JerseyFace = {
  /** The block-capital name across the shoulders. Nickname when set, else the account name. */
  name: string;
  /** The shirt number, or null when the player has not set one. */
  number: number | null;
  /** The signature under the number — the real name, shown only when the big name is the nickname. */
  signature: string | null;
  /**
   * A single muted prompt when something is missing, or null when the shirt is complete.
   *
   * **One line, never two.** Two prompts stacked on one shirt turns a piece of identity into a
   * chore list the first time someone opens their profile. When both the nickname and the number
   * are absent the prompts collapse into one; when exactly one is missing it names that one.
   *
   * **Only ever on your own shirt — owner 2026-09-25.** Every prompt speaks to the shirt's owner
   * ("your shirt"), and nobody else can act on it. On a squadmate's shirt it read as an instruction
   * to the viewer; theirs shows exactly as it is.
   */
  prompt: string | null;
};

export function jerseyFace(
  player: Pick<PlayerSummary, 'displayName' | 'nickname' | 'jerseyNo'>,
  { isOwn }: { isOwn: boolean },
): JerseyFace {
  const hasNickname = player.nickname !== null && player.nickname.trim() !== '';
  const hasNumber = player.jerseyNo !== null;

  // The big name prefers the nickname; the signature only exists to disambiguate it from the
  // account name, so a shirt showing the account name in caps carries no signature — a script
  // line repeating the name above it reads as a rendering bug, not a flourish.
  const name = hasNickname ? player.nickname!.trim() : player.displayName;
  const signature = hasNickname ? player.displayName : null;

  let prompt: string | null = null;
  if (!isOwn) {
    prompt = null;
  } else if (!hasNickname && !hasNumber) {
    prompt = 'Add a nickname and number to finish your shirt';
  } else if (!hasNickname) {
    prompt = 'Add a nickname for the back of your shirt';
  } else if (!hasNumber) {
    prompt = 'Set a number to show it here';
  }

  return {
    name,
    number: hasNumber ? player.jerseyNo : null,
    signature,
    prompt,
  };
}

/**
 * **The shirt name's size, decided here rather than by iOS — owner-reported 2026-09-28.** A player's
 * six-letter nickname came out a fraction of its intended size: iOS's `adjustsFontSizeToFit` shrank
 * it far below `minimumFontScale` although it fitted. So the size is computed from the name: full
 * size when it fits the band, shrinking with length to a floor, then the ellipsis takes over.
 *
 * Units are percent of the shirt image's width, the unit the overlay is written in. The band is 46
 * (82% of the 56% text group); a heavy capital is about 0.72 of its font size wide.
 */
export const JERSEY_NAME_FULL = 6.5;
export const JERSEY_NAME_FLOOR = 6.5 * 0.82;
const JERSEY_NAME_BAND = 46;
const HEAVY_CAPITAL_WIDTH = 0.72;

export function jerseyNameFontUnits(name: string): number {
  const length = Math.max(1, name.trim().length);
  const fitted = JERSEY_NAME_BAND / (length * HEAVY_CAPITAL_WIDTH);
  return Math.min(JERSEY_NAME_FULL, Math.max(JERSEY_NAME_FLOOR, fitted));
}

