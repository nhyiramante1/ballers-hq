import type { PublicMatchResult } from '@campus-ball/shared/contract';
import type { ResultCardMvp, ResultCardScore } from './result-card';

export type RatingHighlight = { kind: 'rise'; subject: string; points: number } | { kind: 'sweep'; subject: string };
export type HeadlineFacts = {
  matchId: string; venueName: string; homeName: string; awayName: string | null;
  title?: string | null; result: PublicMatchResult | null; score?: ResultCardScore | null;
  attendance: number; mvp: ResultCardMvp | null; ratingsRevealed?: boolean;
  ratingHighlight?: RatingHighlight | null;
  /** Zero-based chronological position among this owning squad's renderable cards. */
  ordinal?: number;
  offAppOpponent?: boolean;
};
export const HEADLINE_MAX_LENGTH = 90;
const label = (value: string, max = 24) => {
  const clean = value.trim().replace(/\s+/g, ' ');
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
};
type Context = { home: string; away: string; venue: string; title: string; winner: string; loser: string;
  score: string; reported: string; goals: number; attendance: number; mvp: string; rating: string; subject: string; points: number };
type Template = { id: string; kind: string; render: (facts: Context) => string };
// Adjacent entries are the two alternating pools. Every situation has an option in both.
export const HEADLINE_TEMPLATES: readonly Template[] = [
  { id: 'full-0', kind: 'full', render: c => `Full time at ${c.venue}.` },
  { id: 'full-1', kind: 'full', render: c => `The final whistle at ${c.venue}.` },
  { id: 'played-0', kind: 'full', render: c => `${c.attendance} players took part at ${c.venue}.` },
  { id: 'played-1', kind: 'full', render: c => `${c.venue}: ${c.attendance} players on the day.` },
  { id: 'big-0', kind: 'big', render: c => `${c.attendance} turned out at ${c.venue}.` },
  { id: 'big-1', kind: 'big', render: c => `A ${c.attendance}-player turnout at ${c.venue}.` },
  { id: 'small-0', kind: 'small', render: c => `${c.attendance} took part. Full time at ${c.venue}.` },
  { id: 'small-1', kind: 'small', render: c => `Full time, with ${c.attendance} players taking part.` },
  { id: 'title-0', kind: 'single', render: c => `${c.title}: full time.` },
  { id: 'title-1', kind: 'single', render: c => `Full time for ${c.title}.` },
  { id: 'win-0', kind: 'win', render: c => `${c.winner} win ${c.score}.` },
  { id: 'win-1', kind: 'win', render: c => `${c.score} to ${c.winner} at full time.` },
  { id: 'win-2', kind: 'win', render: c => `${c.winner} take the win at ${c.venue}.` },
  { id: 'win-3', kind: 'win', render: c => `${c.venue}: a ${c.score} win for ${c.winner}.` },
  { id: 'narrow-0', kind: 'narrow', render: c => `One goal separates ${c.home} and ${c.away}.` },
  { id: 'narrow-1', kind: 'narrow', render: c => `${c.winner} win by a single goal.` },
  { id: 'big-win-0', kind: 'thrashing', render: c => `${c.winner} finish ${c.score} winners.` },
  { id: 'big-win-1', kind: 'thrashing', render: c => `Four or more clear: ${c.winner} win ${c.score}.` },
  { id: 'clean-0', kind: 'clean', render: c => `${c.winner} win ${c.score} with a clean sheet.` },
  { id: 'clean-1', kind: 'clean', render: c => `A clean sheet and a ${c.score} win for ${c.winner}.` },
  { id: 'high-draw-0', kind: 'high-draw', render: c => `${c.home} and ${c.away} share it ${c.score}.` },
  { id: 'high-draw-1', kind: 'high-draw', render: c => `${c.goals} goals, all square at ${c.venue}.` },
  { id: 'high-draw-2', kind: 'high-draw', render: c => `An even split of ${c.goals} goals at ${c.venue}.` },
  { id: 'high-draw-3', kind: 'high-draw', render: c => `${c.score}: level after ${c.goals} goals.` },
  { id: 'zero-0', kind: 'zero', render: c => `No goals separate ${c.home} and ${c.away}.` },
  { id: 'zero-1', kind: 'zero', render: c => `Goalless at ${c.venue}: 0-0.` },
  { id: 'draw-0', kind: 'draw', render: c => `${c.home} and ${c.away} finish level at ${c.score}.` },
  { id: 'draw-1', kind: 'draw', render: c => `All square, ${c.score} at ${c.venue}.` },
  { id: 'walkover-0', kind: 'walkover', render: c => `A walkover for ${c.winner}.` },
  { id: 'walkover-1', kind: 'walkover', render: c => `${c.winner} awarded the walkover.` },
  { id: 'opponent-0', kind: 'off-app', render: c => `${c.home} v ${c.away}: ${c.reported} at full time.` },
  { id: 'opponent-1', kind: 'off-app', render: c => `${c.reported} in ${c.home} v ${c.away}.` },
  { id: 'mvp-0', kind: 'mvp', render: c => `${c.mvp} is the match MVP.` },
  { id: 'mvp-1', kind: 'mvp', render: c => `Match MVP: ${c.mvp}.` },
  { id: 'rated-0', kind: 'rated', render: c => `${c.mvp} leads with a rating of ${c.rating}.` },
  { id: 'rated-1', kind: 'rated', render: c => `MVP ${c.mvp}, rated ${c.rating} on the day.` },
  { id: 'perfect-0', kind: 'perfect', render: c => `${c.mvp} steals the show with a ${c.rating}.` },
  { id: 'perfect-1', kind: 'perfect', render: c => `Out of 100, MVP ${c.mvp} records ${c.rating}.` },
  { id: 'perfect-2', kind: 'perfect', render: c => `${c.mvp}: MVP with ${c.rating} out of 100.` },
  { id: 'perfect-3', kind: 'perfect', render: c => `${c.rating} on the day. ${c.mvp} takes MVP.` },
  { id: 'losing-0', kind: 'losing', render: c => `${c.mvp} takes MVP despite the defeat.` },
  { id: 'losing-1', kind: 'losing', render: c => `MVP goes to ${c.mvp} on the losing side.` },
  { id: 'joint-0', kind: 'joint', render: c => `${c.mvp} share MVP.` },
  { id: 'joint-1', kind: 'joint', render: c => `Joint MVP honours for ${c.mvp}.` },
  { id: 'rise-0', kind: 'rise', render: c => `${c.subject} rises ${c.points} rating points.` },
  { id: 'rise-1', kind: 'rise', render: c => `A ${c.points}-point rating rise for ${c.subject}.` },
  { id: 'sweep-0', kind: 'sweep', render: c => `${c.subject} fill the top three rating spots.` },
  { id: 'sweep-1', kind: 'sweep', render: c => `The top-rated trio all play for ${c.subject}.` },
];
function stableIndex(seed: string, length: number) {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % length;
}

export function selectResultCardHeadline(args: HeadlineFacts) {
  // An explicitly null score is authoritative (e.g. a dispute). Never resurrect match.result.
  const score = args.score === undefined ? args.result && args.result.homeScore !== null && args.result.awayScore !== null
    ? { home: args.result.homeScore, away: args.result.awayScore, pending: false } : null : args.score;
  const revealed = args.ratingsRevealed ?? args.mvp !== null;
  const mvp = revealed ? args.mvp : null;
  const highlight = revealed ? args.ratingHighlight : null;
  const rating = mvp?.dayRating != null ? Math.round(mvp.dayRating * 10) : mvp?.dayRating === undefined ? mvp?.score : null;
  const win = score && score.home !== score.away;
  const homeWins = score ? score.home > score.away : args.result?.forfeitedSide === 'away';
  const kinds = new Set<string>();
  let stage: 'template' | 'score' | 'ratings' = 'template';
  if (highlight || mvp) {
    stage = 'ratings';
    if (mvp && !mvp.name.includes(' & ') && rating != null && rating >= 95) kinds.add('perfect');
    else if (mvp && win && mvp.side && mvp.side !== (homeWins ? 'home' : 'away')) kinds.add('losing');
    else if (highlight) kinds.add(highlight.kind);
    else if (mvp!.name.includes(' & ')) kinds.add('joint');
    else kinds.add(rating != null ? 'rated' : 'mvp');
  } else if (score || (args.result?.forfeitedSide === 'home' || args.result?.forfeitedSide === 'away') && args.result.status === 'final') {
    stage = 'score';
    if (!score) kinds.add('walkover');
    else if (!win) kinds.add(score.home === 0 ? 'zero' : score.home + score.away >= 6 ? 'high-draw' : 'draw');
    else {
      kinds.add('win');
      if (Math.abs(score.home - score.away) === 1) kinds.add('narrow');
      if (Math.abs(score.home - score.away) >= 4) kinds.add('thrashing');
      if (Math.min(score.home, score.away) === 0) kinds.add('clean');
    }
    if (score && args.offAppOpponent) kinds.add('off-app');
  } else {
    kinds.add(!args.awayName && args.title?.trim() ? 'single' : 'full');
    if (args.attendance >= 16) kinds.add('big');
    if (args.attendance > 0 && args.attendance <= 8) kinds.add('small');
  }
  const c: Context = { home: label(args.homeName), away: label(args.awayName ?? 'Visitors'), venue: label(args.venueName, 28),
    title: label(args.title?.trim() || args.homeName, 32), winner: label(homeWins ? args.homeName : args.awayName ?? 'Visitors'),
    loser: label(homeWins ? args.awayName ?? 'Visitors' : args.homeName), score: score ? `${Math.max(score.home, score.away)}-${Math.min(score.home, score.away)}` : '',
    reported: score ? `${score.home}-${score.away}` : '',
    goals: score ? score.home + score.away : 0, attendance: args.attendance, mvp: label(mvp?.name ?? '', 32), rating: String(rating ?? ''),
    subject: label(highlight?.subject ?? ''), points: highlight?.kind === 'rise' ? highlight.points : 0 };
  const pool = (args.ordinal ?? 0) % 2;
  const options = HEADLINE_TEMPLATES.filter((template, index) => index % 2 === pool && kinds.has(template.kind));
  const template = options[stableIndex(args.matchId, options.length)]!;
  return { stage, templateId: template.id, text: template.render(c) };
}
