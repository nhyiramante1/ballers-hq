import type { MatchDetail } from '@campus-ball/shared/contract';
import { LEGACY_SQUAD_NAME } from '@campus-ball/shared/squad';
import { TIMEZONE } from '@campus-ball/shared/config';
import { nextZonedWeekdayAt } from '@campus-ball/shared/time';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MatchCard } from '@/components/ui/match-card';
import { Spacing } from '@/constants/theme';

const SATURDAY = 6;
const KICKOFF_HOUR = 16;

/**
 * The example match a new account sees before it has any of its own.
 *
 * **Bundled rather than seeded, and that is the whole design.** The public landing page's
 * demo is a real database row, because it doubles as a smoke test of the public read path.
 * This is not that. Nobody should have to run a script, or write to production on a timer,
 * for a new install to be able to see what a match looks like — so this is fixture data
 * that ships in the bundle. It cannot go stale, cannot write anything, works offline, and
 * works before sign-in.
 *
 * **The kickoff is computed, never a literal.** A hardcoded date is a fixed instant quietly
 * ageing into the past, and an example showing a match that already happened argues against
 * the product rather than for it. `nextZonedWeekdayAt` gives the squad's next Saturday at
 * 4 PM in their zone, so this is always plausibly next weekend.
 *
 * **It says outright that it is an example.** This product's entire pitch is that what it
 * tells you is true; a fake match rendered indistinguishably from a real one would undercut
 * that on the first screen a new account ever sees. So the caption states it in words rather
 * than encoding it in a visual convention the reader has to already know — see the note on
 * `frame` for what happened when that was tried.
 *
 * The card is deliberately not pressable. There is nothing behind it, and a control that
 * goes nowhere is the failure this codebase keeps arguing against.
 *
 * The numbers match the web landing page's example on purpose — 10 confirmed, ~8 likely,
 * 2 guests pending. Someone who reads the site and then installs the app should meet the
 * same match, not a second invented one.
 */
export function exampleMatch(now: Date = new Date()): MatchDetail {
  const kickoffAt = nextZonedWeekdayAt(SATURDAY, KICKOFF_HOUR, now).toISOString();
  return {
    id: '00000000-0000-4000-8000-00000000e0e1',
    slug: 'example',
    status: 'locked',
    // Named from the shared constant rather than typed again here. This example is what a
    // new arrival meets before they have a squad of their own, so it should read as the
    // squad they are about to join, not as a second invented one.
    squad: { id: '00000000-0000-4000-8000-00000000e0e4', name: LEGACY_SQUAD_NAME, timezone: TIMEZONE, crest: null },
    hostId: '00000000-0000-4000-8000-00000000e0e2',
    venue: {
      id: '00000000-0000-4000-8000-00000000e0e3',
      name: 'Phi Chi Field',
      area: 'Calvin University',
      lat: 42.9299,
      lng: -85.5872,
      checkinRadiusM: 120,
    },
    kickoffAt,
    durationMin: 90,
    minPlayers: 10,
    maxPlayers: 16,
    lockedAt: kickoffAt,
    teamMode: 'none',
    notes: null,
    counts: { confirmed: 10, guestsPending: 2, expectedTurnout: 8, checkedIn: 0 },
    ratingReceived: null,
    lineup: { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: 'green', b: 'white' } },
    // `in` rather than null: the card renders the viewer's own status, and the state worth
    // demonstrating is the one the product exists to produce — you are in, and it is on.
    viewer: { isHost: false, rsvp: 'in', canCheckIn: false, hasCheckedIn: false, canRate: false, hasRatedTeammates: false, attendance: "unknown", ratingsGiven: [] },
    players: [],
    // The ball is claimed. An example showing an unclaimed required role would be showing
    // a match that cannot lock, next to a pill saying it has.
    roles: [
      {
        kind: 'ball',
        isRequired: true,
        claimedBy: { id: '00000000-0000-4000-8000-00000000e0e2', displayName: 'Marcus Hale' },
      },
    ],
  };
}

export function ExampleMatch({ now }: { now?: Date }) {
  return (
    <View style={styles.frame}>
      <ThemedText type="caption" themeColor="textSecondary">
        EXAMPLE · NOT A REAL MATCH
      </ThemedText>
      {/* No `onPress`. There is nothing behind this card, and `MatchCard` renders a plain
          view rather than a Pressable when none is given — so it is not merely inert, it
          never offers itself as a control. */}
      <MatchCard match={exampleMatch(now)} />
      <ThemedText type="small" themeColor="textSecondary">
        Ten confirmed, and the app expects about eight to actually turn up — that estimate is
        each player&rsquo;s real attendance history, not the raw count.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  // **No border, deliberately.** A dashed frame was tried first, because "not a real thing"
  // is exactly what dashes conventionally mean. React Native ignores `borderStyle: 'dashed'`
  // when it is combined with `borderRadius` on Android and falls back to solid — so it would
  // have looked right in the web preview and shipped as a *solid* frame, which reads as one
  // more real grouped surface. That is worse than no frame at all.
  //
  // So the caption carries the distinction on its own. It is text, which renders the same
  // everywhere, and it says the thing outright rather than encoding it in a convention the
  // reader has to already know.
  frame: { gap: Spacing.two },
});
