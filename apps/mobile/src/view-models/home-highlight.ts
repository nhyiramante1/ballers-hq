import type { MatchSummary, PlayerSummary } from '@campus-ball/shared/contract';

import { showsPlayerHowItWorks } from '@/view-models/organiser-home';
import { showRateCopy } from '@/view-models/player';

export type HomeStat = { label: string; value: string };

export type HomeHighlight<T extends MatchSummary> =
  | { kind: 'last-match'; match: T }
  | { kind: 'record'; stats: HomeStat[] }
  | null;

/**
 * **What fills Home for an experienced player with nothing coming up — owner, 2026-09-27 (L6).**
 *
 * *"The screen just looks empty for an experienced player."* A newer player keeps the how-it-works
 * drawing (`showsPlayerHowItWorks`), so this answers only once they are past it. It alternates by
 * calendar day between **the last match they played** and **their record** — alternating, not
 * random per render, so the card does not change under someone while they look at it. With no
 * played match to show (or one already in the Recent list below), it is always the record.
 */
export function homeHighlight<T extends MatchSummary>(
  viewer: Pick<PlayerSummary, 'matchesPlayed' | 'showRate' | 'rating'> | null,
  matches: readonly T[],
  recentShown: boolean,
  now: Date = new Date(),
): HomeHighlight<T> {
  if (!viewer || showsPlayerHowItWorks(viewer)) return null;
  const last = [...matches]
    .filter((match) => match.status === 'completed' || match.status === 'settled')
    .filter((match) => new Date(match.kickoffAt).getTime() < now.getTime())
    .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime())[0];
  // Use the viewer's calendar day, not a UTC boundary that can switch the card during their
  // evening. Interpreting the local date parts as UTC gives a stable ordinal across DST changes.
  const localDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  const lastMatchDay = localDay % 2 === 0;
  if (last && !recentShown && lastMatchDay) return { kind: 'last-match', match: last };
  const stats: HomeStat[] = [
    { label: 'Matches', value: String(viewer.matchesPlayed) },
    { label: 'Show rate', value: showRateCopy(viewer.showRate, viewer.matchesPlayed) },
  ];
  if (viewer.rating !== null) stats.push({ label: 'Rating', value: String(Math.round(viewer.rating)) });
  return { kind: 'record', stats };
}
