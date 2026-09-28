/**
 * **"A few more diagrams or explanations below the Home page for a new person" — owner, 2026-09-28
 * (item 1.5, after first-visit hints).** Four drawn cards below the three-step strip, each one idea a
 * newcomer would not guess from the buttons alone. Shown only while `showsPlayerHowItWorks` holds, so
 * regulars never see it.
 */
export type GuideDrawing = 'rsvp' | 'lock' | 'teams' | 'after';

export type GuideCard = { drawing: GuideDrawing; title: string; body: string };

export const NEW_PLAYER_GUIDE: readonly GuideCard[] = [
  {
    drawing: 'rsvp',
    title: 'Three answers, not two',
    body: '“In if it locks” means you’ll play once enough others are in. You’re counted automatically when the number is reached.',
  },
  {
    drawing: 'lock',
    title: 'The match locks itself',
    body: 'When the number is hit, the match locks and every place is confirmed. No more “are we still on?”',
  },
  {
    drawing: 'teams',
    title: 'Teams pick themselves',
    body: 'Balanced teams are built from the people who confirmed, using their ratings. The host can still move anyone.',
  },
  {
    drawing: 'after',
    title: 'After the final whistle',
    body: 'Rate the people you played with, anonymously. Turning up builds your show rate, so squads know they can count on you.',
  },
] as const;
