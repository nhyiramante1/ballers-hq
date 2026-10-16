import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  canRateMatch,
  canStepStars,
  matchAwaitingRating,
  mvpCandidates,
  opponentRatingConsentNotice,
  rateableTeammates,
  ratingEmptyNotice,
  ratingMark,
  starRefusal,
  starsAsTenScale,
  starsLabel,
  stepStars,
  tenScaleRefusal, rateableSquadGroups } from './rating';

const player = (overrides: Partial<MatchPlayer> & { id: string }): MatchPlayer =>
  ({
    userId: `user-${overrides.id}`,
    displayName: overrides.id,
    checkedInAt: '2026-08-16T19:00:00.000Z',
    showAsRatingCandidateToViewer: true,
    ...overrides,
  } as unknown as MatchPlayer);

const detail = (players: MatchPlayer[], canRate = true): MatchDetail =>
  ({ players, viewer: { canRate } } as unknown as MatchDetail);

describe('canRateMatch', () => {
  /**
   * The server computes this from the window being open and the viewer having checked in —
   * neither visible from here. A second opinion would be a copy that can disagree.
   */
  it('defers to the server rather than re-deriving', () => {
    expect(canRateMatch(detail([], true))).toBe(true);
    expect(canRateMatch(detail([], false))).toBe(false);
  });
});

describe('rateableTeammates', () => {
  it('offers the checked-in members who are not you', () => {
    const list = rateableTeammates(
      detail([player({ id: 'a' }), player({ id: 'b' })]),
      'user-a',
    );

    expect(list.map((p) => p.id)).toEqual(['b']);
  });

  /** Attendance is what makes a rating about a game somebody actually played. */
  it('excludes anybody who did not check in', () => {
    const list = rateableTeammates(
      detail([player({ id: 'here' }), player({ id: 'absent', checkedInAt: null })]),
      'user-me',
    );

    expect(list.map((p) => p.id)).toEqual(['here']);
  });

  it('offers a player whose attendance was vouched present', () => {
    const list = rateableTeammates(
      detail([player({ id: 'vouched', checkedInAt: null, attendance: 'present' })]),
      'user-me',
    );

    expect(list.map((p) => p.id)).toEqual(['vouched']);
  });

  /** Guests and host-added players have no account to carry a rating. */
  it('excludes players with no account', () => {
    const list = rateableTeammates(
      detail([player({ id: 'member' }), player({ id: 'guest', userId: null })]),
      'user-me',
    );

    expect(list.map((p) => p.id)).toEqual(['member']);
  });

  /**
   * `ratePlayer` refuses this, so offering it would be an invitation to a refusal. Asserted
   * separately from the general case because self-exclusion is the one that looks redundant
   * and gets removed.
   */
  it('never offers you yourself', () => {
    const list = rateableTeammates(detail([player({ id: 'me' })]), 'user-me');

    expect(list).toEqual([]);
  });

  it('trusts the private server projection instead of offering an unavailable opponent', () => {
    const list = rateableTeammates(detail([
      player({ id: 'available' }),
      player({ id: 'private', showAsRatingCandidateToViewer: false }),
    ]), 'user-me');

    expect(list.map((entry) => entry.id)).toEqual(['available']);
  });

  /**
   * The case the screen has to have copy for: you checked in and nobody else did. Returning a
   * list rather than filtering inside the component is what makes this assertable at all.
   */
  it('returns nothing when you were the only one who checked in', () => {
    const list = rateableTeammates(
      detail([player({ id: 'me' }), player({ id: 'ghost', checkedInAt: null })]),
      'user-me',
    );

    expect(list).toEqual([]);
  });
});

describe('mvpCandidates', () => {
  it('trusts the server projection and keeps an eligible accountless guest', () => {
    const candidates = mvpCandidates(detail([
      player({ id: 'member', showAsMvpCandidateToViewer: true }),
      player({ id: 'guest', userId: null, showAsMvpCandidateToViewer: true }),
      player({ id: 'hidden', showAsMvpCandidateToViewer: false }),
    ]));
    expect(candidates.map((candidate) => candidate.id)).toEqual(['member', 'guest']);
  });
});

describe('ratingEmptyNotice', () => {
  it('distinguishes nobody checked in from a generic unavailable result without naming why', () => {
    expect(ratingEmptyNotice(detail([player({ id: 'me' })]), 'user-me'))
      .toBe('Nobody else checked in to this match.');
    expect(ratingEmptyNotice(detail([
      player({ id: 'me' }),
      player({ id: 'opponent', showAsRatingCandidateToViewer: false }),
    ]), 'user-me')).toBe('No players are available to rate.');
  });
});

describe('starRefusal', () => {
  it('accepts the whole stars the control offers', () => {
    for (const stars of [1, 2, 3, 4, 5]) expect(starRefusal(stars)).toBeNull();
  });

  it('accepts a tenth, which the contract allows even though this control cannot produce one', () => {
    expect(starRefusal(3.5)).toBeNull();
  });

  it('refuses values outside the scale', () => {
    expect(starRefusal(0)).not.toBeNull();
    expect(starRefusal(5.1)).not.toBeNull();
  });

  /**
   * `multipleOf(0.05)` on the contract since 2026-08-25. Asserted because floating point makes
   * it easy to break — and `3.25` moved from refused to accepted in that pass, since it is
   * `6.5/10` on the ten-point scale the owner wanted typeable.
   */
  it('refuses a precision the server would reject', () => {
    expect(starRefusal(3.25)).toBeNull();
    expect(starRefusal(3.23)).toBe('Ratings go in whole points out of 100.');
    expect(starRefusal(4.375)).toBe('Ratings go in whole points out of 100.');
  });

  it('refuses a missing value rather than sending NaN', () => {
    expect(starRefusal(Number.NaN)).toBe('Pick a rating.');
  });
});

describe('the one-decimal stepper — CV-100', () => {
  /**
   * **The test the obvious implementation fails.** `current + 0.1` gives
   * `4.199999999999999` for 4.1, which `starRefusal` rejects as not a whole tenth — so a
   * stepper written that way is refused by the rule that exists to allow it, and only at some
   * values. Asserting the refusal rather than only the number is the point: the two are the
   * same requirement and a bare `toBe(4.2)` would not say why.
   */
  it('produces values the submit rule actually accepts, across the whole scale', () => {
    let value = 1;
    for (let i = 0; i < 40; i += 1) {
      value = stepStars(value, 1);
      expect(starRefusal(value), `stepping up reached an unsubmittable ${value}`).toBeNull();
    }
    // Forty tenths from 1.0 lands exactly on the top of the scale, not near it.
    expect(value).toBe(5);
  });

  it('reaches the value the brief names, which naive addition cannot', () => {
    expect(stepStars(stepStars(stepStars(4, 1), 1), 1)).toBe(4.3);
    // The defect this guards, stated so it cannot be re-introduced quietly.
    expect(4.1 + 0.1).not.toBe(4.2);
  });

  it('clamps at both ends rather than wrapping or overshooting', () => {
    expect(stepStars(5, 1)).toBe(5);
    expect(stepStars(1, -1)).toBe(1);
    expect(canStepStars(5, 1)).toBe(false);
    expect(canStepStars(1, -1)).toBe(false);
    expect(canStepStars(5, -1)).toBe(true);
    expect(canStepStars(1, 1)).toBe(true);
  });

  it('steps down in tenths too, not only up', () => {
    expect(stepStars(4.3, -1)).toBe(4.2);
    expect(starRefusal(stepStars(4.3, -1))).toBeNull();
  });

  it('shows a whole tap as whole and a stepped value as a decimal', () => {
    expect(starsLabel(4)).toBe('4');
    expect(starsLabel(4.3)).toBe('4.3');
    // A trailing zero would make a plain tap look like a measurement.
    expect(starsLabel(5)).toBe('5');
  });
});

/**
 * CV-131. Rating was reachable only by tapping an unlabelled icon on a recent row, so somebody
 * who did not already know the feature existed would never rate at all.
 */
describe('matchAwaitingRating', () => {
  const match = (
    id: string,
    canRate: boolean,
    hasRatedTeammates?: boolean,
    hasRatingCandidates?: boolean,
    hasVotedMvp?: boolean,
  ) => ({ id, viewer: { canRate, hasRatedTeammates, hasRatingCandidates, hasVotedMvp } });

  it('offers the most recent match the viewer can still rate', () => {
    expect(matchAwaitingRating([match('a', true), match('b', true)])?.id).toBe('a');
  });

  /** `canRate` is the window and stays true afterwards, so the prompt needs the second question. */
  it('stops asking once the viewer has rated that match', () => {
    expect(matchAwaitingRating([match('a', true, true)])).toBeNull();
    expect(matchAwaitingRating([match('a', true, true), match('b', true, false)])?.id).toBe('b');
  });

  it('stops asking once the viewer has completed the MVP ballot', () => {
    expect(matchAwaitingRating([match('a', true, false, true, true)])).toBeNull();
  });

  it('says nothing when the rating window is shut', () => {
    expect(matchAwaitingRating([match('a', false)])).toBeNull();
    expect(matchAwaitingRating([])).toBeNull();
  });

  /** An older server omits the field; a prompt that shows is better than a match nobody rates. */
  it('treats an absent answer as not yet rated', () => {
    expect(matchAwaitingRating([match('a', true, undefined)])?.id).toBe('a');
  });

  it('does not prompt when nobody is available to rate, and returns when a candidate appears', () => {
    expect(matchAwaitingRating([match('alone', true, false, false)])).toBeNull();
    expect(matchAwaitingRating([match('vouched', true, false, true)])?.id).toBe('vouched');
  });
});

/**
 * CV-130. The owner wanted football's conventional notation beside the stars and was explicit
 * that the two must agree: *"the same looking rating on both surfaces must be applied the same
 * in the backend."* So this is a change of units, never a second opinion.
 */
describe('tenScaleRefusal', () => {
  it('halves the ten-point figure to stars, so 10.0 is five stars and 4.0 is two', () => {
    expect(tenScaleRefusal('10.0')).toEqual({ stars: 5 });
    expect(tenScaleRefusal('4.0')).toEqual({ stars: 2 });
    expect(tenScaleRefusal('2')).toEqual({ stars: 1 });
  });

  /** The whole reason the column and the contract were widened in the same pass. */
  it('accepts an odd tenth like 8.7, which tenths of a star could not express', () => {
    expect(tenScaleRefusal('8.7')).toEqual({ stars: 4.35 });
  });

  /** STARS_MIN is 1, so one star is the worst rating the scale can hold and 2.0 is its name. */
  it('refuses anything below 2.0 rather than promising a range it cannot store', () => {
    expect(tenScaleRefusal('1.5')).toMatchObject({ message: expect.stringContaining('2.0') });
    expect(tenScaleRefusal('0')).toMatchObject({ message: expect.stringContaining('2.0') });
    expect(tenScaleRefusal('10.5')).toMatchObject({ message: expect.stringContaining('10.0') });
  });

  it('refuses what is not a one-decimal number', () => {
    expect(tenScaleRefusal('8.75')).toMatchObject({ message: expect.any(String) });
    expect(tenScaleRefusal('eight')).toMatchObject({ message: expect.any(String) });
    expect(tenScaleRefusal('')).toMatchObject({ message: expect.any(String) });
  });

  it('round-trips a stored rating back to the figure that was typed', () => {
    const parsed = tenScaleRefusal('8.7');
    expect('stars' in parsed && starsAsTenScale(parsed.stars)).toBe(8.7);
  });

  it('shows a received 3.9-star average as 7.8 out of 10', () => {
    expect(starsAsTenScale(3.9)).toBe(7.8);
  });
});

describe('ratingMark', () => {
  it('says rated once you have answered, even after the window shuts', () => {
    expect(ratingMark({ canRate: true, hasRatedTeammates: true })).toBe('rated');
    // The reveal has passed, so `canRate` is false — but having rated is not undone by that, and
    // this is exactly when somebody scrolling back wants the badge.
    expect(ratingMark({ canRate: false, hasRatedTeammates: true })).toBe('rated');
  });

  it('says unrated only while the window is still open', () => {
    expect(ratingMark({ canRate: true, hasRatedTeammates: false })).toBe('unrated');
    expect(ratingMark({
      canRate: true, hasRatedTeammates: false, hasRatingCandidates: false,
    })).toBeNull();
  });

  /**
   * **The case the brief singled out: absent is not pending.** A match you never checked into, or
   * one whose ratings are already revealed, is not an unmet obligation — marking it "not rated"
   * would advertise a duty nobody can discharge.
   */
  it('says nothing about a match this viewer was never able to rate', () => {
    expect(ratingMark({ canRate: false, hasRatedTeammates: false })).toBeNull();
    expect(ratingMark({ canRate: false })).toBeNull();
  });
});

describe('rateableSquadGroups', () => {
  const HOME = { id: 'home', name: 'Riverside FC', crest: null, timezone: 'UTC' };
  const AWAY = { id: 'away', name: 'Knollcrest United', crest: null, timezone: 'UTC' };

  /** `offered` is the server's projection for this viewer — the screen must not second-guess it. */
  function player(id: string, squadId: string | null, offered = true): MatchPlayer {
    return {
      id,
      squadId,
      userId: id,
      displayName: id,
      avatarUrl: null,
      rsvp: 'in',
      rsvpAt: '2026-09-13T10:00:00.000Z',
      source: 'app',
      isVerified: true,
      checkedInAt: '2026-09-13T10:00:00.000Z',
      attendance: 'present',
      team: null,
      lineupSlot: null,
      badge: 'new',
      showAsRatingCandidateToViewer: offered,
    };
  }

  const detail = (over: Partial<MatchDetail>) => ({
    squad: HOME,
    awaySquad: AWAY,
    players: [
      player('me', 'home', false),
      player('mate', 'home'),
      player('rival', 'away'),
    ],
    ...over,
  } as MatchDetail);

  /**
   * Codex Third's P1, as it stands after consent: an opposition card is offered exactly when the
   * server marked that opponent rateable for this viewer, and never otherwise.
   */
  it('offers an opponent only when the server marked them rateable', () => {
    const consenting = rateableSquadGroups(detail({}), 'me').flatMap((group) => group.players);
    expect(consenting.map((entry) => entry.id)).toEqual(['mate', 'rival']);

    const privateOpponent = rateableSquadGroups(
      detail({ players: [player('me', 'home', false), player('mate', 'home'), player('rival', 'away', false)] }),
      'me',
    ).flatMap((group) => group.players);
    expect(privateOpponent.map((entry) => entry.id)).toEqual(['mate']);
  });

  it('puts the viewer own squad first and marks it', () => {
    const groups = rateableSquadGroups(detail({}), 'me');
    expect(groups.map((group) => group.squad?.name)).toEqual(['Riverside FC', 'Knollcrest United']);
    expect(groups.map((group) => group.isViewers)).toEqual([true, false]);
  });

  it('reads the side from the viewer, not from whoever called the ball', () => {
    const groups = rateableSquadGroups(
      detail({ players: [player('me', 'home'), player('rival', 'away', false), player('rival2', 'away')] }),
      'rival',
    );
    expect(groups.map((group) => group.squad?.name)).toEqual(['Knollcrest United', 'Riverside FC']);
    expect(groups.map((group) => group.isViewers)).toEqual([true, false]);
    expect(groups[0]?.players.map((entry) => entry.id)).toEqual(['rival2']);
  });

  it('never offers the viewer themselves, even if marked', () => {
    const offered = rateableSquadGroups(
      detail({ players: [player('me', 'home'), player('mate', 'home')] }),
      'me',
    ).flatMap((group) => group.players);
    expect(offered.some((entry) => entry.id === 'me')).toBe(false);
  });

  it('offers nothing when the server marked nobody', () => {
    expect(rateableSquadGroups(
      detail({ players: [player('me', 'home', false), player('mate', 'home', false)] }),
      'me',
    )).toEqual([]);
  });

  /** Nothing changes for matches that were never two squads. */
  it('keeps one unlabelled group for an ordinary match', () => {
    const groups = rateableSquadGroups(detail({ awaySquad: null }), 'me');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.squad).toBeNull();
    expect(groups[0]?.players.map((entry) => entry.id)).toEqual(['mate', 'rival']);
  });
});

describe('opponentRatingConsentNotice', () => {
  const HOME = { id: 'home', name: 'Riverside FC', crest: null, timezone: 'UTC' };
  const AWAY = { id: 'away', name: 'Northgate Athletic', crest: null, timezone: 'UTC' };
  const candidate = (id: string, squadId: string, offered: boolean): MatchPlayer => ({
    id,
    userId: id,
    squadId,
    displayName: id,
    checkedInAt: '2026-09-13T10:00:00.000Z',
    showAsRatingCandidateToViewer: offered,
  } as MatchPlayer);
  const squadMatch = (players: MatchPlayer[]) => ({
    squad: HOME,
    awaySquad: AWAY,
    players,
  } as MatchDetail);

  it('names the other squad when no opponent card is offered from either chair', () => {
    expect(opponentRatingConsentNotice(squadMatch([
      candidate('home-viewer', 'home', false),
      candidate('home-peer', 'home', true),
      candidate('away-private', 'away', false),
    ]), 'home-viewer')).toBe(
      'Northgate Athletic players appear here if they allow cross-squad ratings.',
    );
    expect(opponentRatingConsentNotice(squadMatch([
      candidate('away-viewer', 'away', false),
      candidate('away-peer', 'away', true),
      candidate('home-private', 'home', false),
    ]), 'away-viewer')).toBe(
      'Riverside FC players appear here if they allow cross-squad ratings.',
    );
  });

  it('stays quiet once an opponent is offered and for an ordinary match', () => {
    const players = [
      candidate('home-viewer', 'home', false),
      candidate('away-consenting', 'away', true),
    ];
    expect(opponentRatingConsentNotice(squadMatch(players), 'home-viewer')).toBeNull();
    expect(opponentRatingConsentNotice({ ...squadMatch(players), awaySquad: null }, 'home-viewer'))
      .toBeNull();
  });
});
