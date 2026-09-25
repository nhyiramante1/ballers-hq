import type { MatchPlayer } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { invitationBanner, invitationSide, viewerSquadName, acceptChoice, organiserInvitationBanner, organiserAcceptChoice } from './invitation-banner';

const HOME = { id: 'squad-home', name: 'Riverside FC' };
const AWAY = { id: 'squad-away', name: 'Knollcrest United' };

function player(id: string, squadId: string | null): MatchPlayer {
  return {
    id,
    squadId,
    userId: id,
    displayName: 'Player',
    avatarUrl: null,
    rsvp: 'in',
    rsvpAt: '2026-09-13T10:00:00.000Z',
    source: 'app',
    isVerified: true,
    checkedInAt: null,
    attendance: 'unknown',
    team: null,
    lineupSlot: null,
    badge: 'new',
  };
}

const challenge = (over: Partial<{ canRespondForAwaySquad: boolean; players: MatchPlayer[] }> = {}) => ({
  squad: HOME,
  awaySquad: AWAY,
  players: over.players ?? [player('caller', HOME.id), player('invited', AWAY.id)],
  viewer: { canRespondForAwaySquad: over.canRespondForAwaySquad ?? false },
});

describe('invitationSide', () => {
  it('reads the away side from answer authority before any roster row', () => {
    const match = { ...challenge({ canRespondForAwaySquad: true }), players: [] };
    expect(invitationSide(match, 'nobody')).toBe('away');
  });

  it('falls back to the roster row when no authority is granted', () => {
    expect(invitationSide(challenge(), 'caller')).toBe('home');
    expect(invitationSide(challenge(), 'invited')).toBe('away');
  });

  it('treats someone on neither squad as an onlooker', () => {
    expect(invitationSide(challenge(), 'stranger')).toBe('onlooker');
    expect(viewerSquadName(challenge(), 'stranger')).toBeNull();
  });

  it('names the viewer their own squad, which the title alone does not', () => {
    expect(viewerSquadName(challenge(), 'caller')).toBe('Riverside FC');
    expect(viewerSquadName(challenge(), 'invited')).toBe('Knollcrest United');
  });
});

describe('invitationBanner', () => {
  /**
   * The reported defect: the invited squad was shown the caller's sentence. It named its own squad
   * as the one that had not answered, directly above an Accept button.
   */
  it('never tells the invited squad that it is waiting on itself', () => {
    const match = challenge({ canRespondForAwaySquad: true });
    const banner = invitationBanner(match, 'pending', 'invited');
    expect(banner.body).not.toContain('Knollcrest United have not answered');
    expect(banner.body).toContain('Riverside FC challenged you');
    expect(banner.showsAnswer).toBe(true);
  });

  it('tells the caller who they are waiting on, and offers them nothing to answer', () => {
    const banner = invitationBanner(challenge(), 'pending', 'caller');
    expect(banner.heading).toBe('AWAITING THEIR ANSWER');
    expect(banner.body).toContain('Knollcrest United have not answered yet');
    expect(banner.showsAnswer).toBe(false);
  });

  /**
   * The owner's question — "what does the accept on my screen do since I would have called the
   * match" — is answered by there being no accept on the caller's screen at all.
   */
  it('offers the answer to nobody but the invited squad', () => {
    expect(invitationBanner(challenge(), 'pending', 'caller').showsAnswer).toBe(false);
    expect(invitationBanner(challenge(), 'pending', 'stranger').showsAnswer).toBe(false);
    const onlooker = invitationBanner(challenge(), 'pending', 'stranger');
    expect(onlooker.body).toBe('Knollcrest United have not answered Riverside FC yet.');
  });

  it('withdraws the answer once it has been given', () => {
    const match = challenge({ canRespondForAwaySquad: true });
    expect(invitationBanner(match, 'accepted', 'invited').showsAnswer).toBe(false);
    expect(invitationBanner(match, 'declined', 'invited').showsAnswer).toBe(false);
  });

  it('speaks to each side in its own voice once answered', () => {
    /**
     * **Production state, not a convenient one.** `canRespondForAwaySquad` means *may answer now*
     * and both the server and the mock set it false once an answer exists. An earlier version of
     * this test left it true after answering, which quietly hid the defect below.
     */
    const answered = challenge({ canRespondForAwaySquad: false });
    expect(invitationBanner(answered, 'accepted', 'invited').body).toBe("You're in against Riverside FC");
    expect(invitationBanner(answered, 'accepted', 'caller').body).toContain('Knollcrest United are in');
    expect(invitationBanner(answered, 'declined', 'invited').body).toContain('You said no');
    expect(invitationBanner(answered, 'declined', 'caller').body).toContain('Knollcrest United said no');
  });

  /**
   * **The defect this used to document is closed, so the case is inverted — item 10.**
   *
   * It read: an away owner or manager who answers without separately RSVPing holds no
   * `matchPlayers` row, and their answer capability goes false the moment they use it, so the
   * client called them an onlooker — losing the own-squad star and speaking about them in the third
   * person. **The server now states `viewerSquadId`, and this asserts it is honoured.**
   */
  it('keeps an answered away controller on their own side with no roster row', () => {
    const answeredNoRow = {
      ...challenge({ canRespondForAwaySquad: false }),
      players: [player('caller', HOME.id)],
      viewer: { canRespondForAwaySquad: false, viewerSquadId: AWAY.id },
    };
    expect(invitationSide(answeredNoRow, 'invited')).toBe('away');
    expect(invitationBanner(answeredNoRow, 'accepted', 'invited').body)
      .toBe("You're in against Riverside FC");
    expect(viewerSquadName(answeredNoRow, 'invited')).toBe('Knollcrest United');
  });

  /** The stated side outranks a capability that only describes what may be done right now. */
  it('prefers the stated side over the answer capability', () => {
    const statedHome = {
      ...challenge({ canRespondForAwaySquad: true }),
      viewer: { canRespondForAwaySquad: true, viewerSquadId: HOME.id },
    };
    expect(invitationSide(statedHome, 'anyone')).toBe('home');
  });

  /**
   * An older payload cannot carry the field and must still produce a sensible screen, so the
   * inference stays — as a fallback, not as the answer.
   */
  it('still infers a side when the payload states none', () => {
    expect(invitationSide(challenge(), 'caller')).toBe('home');
    expect(invitationSide(challenge({ canRespondForAwaySquad: true }), 'nobody')).toBe('away');
  });

  it('marks only a decline as a warning', () => {
    expect(invitationBanner(challenge(), 'pending', 'caller').isWarning).toBe(false);
    expect(invitationBanner(challenge(), 'accepted', 'caller').isWarning).toBe(false);
    expect(invitationBanner(challenge(), 'declined', 'caller').isWarning).toBe(true);
  });
});

/** Owner, 2026-09-15: Accept failed on a screen that never asked for the away squad's number. */
describe('acceptChoice', () => {
  const squad = { name: 'Knollcrest United' };

  it('asks for a number within the capacity left by the home squad', () => {
    expect(acceptChoice({ squad, maxPlayers: 14, squadMatchSettings: { homeMinPlayers: 5 } }))
      .toEqual({ kind: 'number', min: 2, max: 9, initial: 5, opponentName: 'Knollcrest United' });
    expect(acceptChoice({ squad, maxPlayers: null, squadMatchSettings: { homeMinPlayers: 7 } }))
      .toEqual({ kind: 'number', min: 2, max: 30, initial: 7, opponentName: 'Knollcrest United' });
  });

  it('starts inside the range when home asked for more than is left', () => {
    expect(acceptChoice({ squad, maxPlayers: 10, squadMatchSettings: { homeMinPlayers: 7 } }))
      .toMatchObject({ kind: 'number', max: 3, initial: 3 });
  });

  it('says there is no room rather than offering an impossible accept', () => {
    expect(acceptChoice({ squad, maxPlayers: 6, squadMatchSettings: { homeMinPlayers: 5 } }))
      .toEqual({ kind: 'full', opponentName: 'Knollcrest United' });
  });

  it('keeps one-tap accept for a challenge without settings', () => {
    expect(acceptChoice({ squad, maxPlayers: 10, squadMatchSettings: null })).toEqual({ kind: 'plain' });
  });
});

describe('an organiser fixture, which both squads answer', () => {
  const organised = (over: Record<string, unknown> = {}) => ({
    squad: { id: 'home', name: 'Riverside FC' },
    awaySquad: { id: 'away', name: 'Knollcrest United' },
    players: [],
    organizerId: 'organiser-1',
    viewer: { viewerSquadId: 'home', canRespondForHomeSquad: true },
    homeSquadResponse: { status: 'pending' as const },
    opponentResponse: { status: 'pending' as const },
    ...over,
  });

  it('invites the home squad too, which a challenge never does', () => {
    expect(organiserInvitationBanner(organised(), null)).toEqual({
      heading: 'YOU HAVE BEEN INVITED',
      body: 'An organiser arranged this fixture against Knollcrest United. Knollcrest United have not answered yet either.',
      showsAnswer: true,
      isWarning: false,
    });
  });

  /**
   * The owner's original complaint about the challenge banner, arriving by a new road: most people
   * on the invited squad cannot answer for it, and a card headed "YOU HAVE BEEN INVITED" with no
   * buttons tells them to do something the screen will not let them do.
   */
  it('speaks to a player who cannot answer without offering them the answer', () => {
    const banner = organiserInvitationBanner(
      organised({ viewer: { viewerSquadId: 'home', canRespondForHomeSquad: false } }),
      null,
    );
    expect(banner.showsAnswer).toBe(false);
    expect(banner.heading).toBe('YOUR SQUAD HAS BEEN INVITED');
    expect(banner.body).toContain("Riverside FC's manager decides whether it happens");
    expect(banner.body).not.toContain('have not answered yet either');
  });

  /** Slice 3's "a match nobody you know arranged": the name is the point, once the wire carries it. */
  it('names the organiser when the server sends one, and does not invent one when it does not', () => {
    expect(organiserInvitationBanner(organised({ organizerName: 'Abena Boateng' }), null).body)
      .toContain('Abena Boateng arranged this fixture against Knollcrest United');
    expect(organiserInvitationBanner(organised(), null).body)
      .toContain('An organiser arranged this fixture against Knollcrest United');
  });

  it('says the squad is in rather than the viewer, because accepting is not playing', () => {
    const banner = organiserInvitationBanner(
      organised({ homeSquadResponse: { status: 'accepted' } }),
      null,
    );
    expect(banner.body).toContain('Riverside FC are in.');
    expect(banner.body).not.toContain("You're in");
  });

  /**
   * The fact worth saying: an organiser fixture stays `draft` until both accept, and draft refuses
   * check-in. The challenge banner's "keep filling meanwhile" would be exactly wrong here.
   */
  it('says nobody can say they are in while one side has not answered', () => {
    const banner = organiserInvitationBanner(
      organised({ homeSquadResponse: { status: 'accepted' } }),
      null,
    );
    expect(banner.heading).toBe('WAITING ON THEM');
    expect(banner.body).toContain('nobody can say they are in until both squads accept');
    expect(banner.showsAnswer).toBe(false);
  });

  it('reports both squads to an onlooker, which is the organiser\'s own view', () => {
    expect(organiserInvitationBanner(organised({
      viewer: {},
      homeSquadResponse: { status: 'accepted' },
      opponentResponse: { status: 'pending' },
    }), null)).toEqual({
      heading: 'BOTH SQUADS MUST ACCEPT',
      body: 'Riverside FC: accepted. Knollcrest United: not answered.',
      showsAnswer: false,
      isWarning: false,
    });
  });

  it('closes the fixture when the other side says no, and stops offering an answer', () => {
    const banner = organiserInvitationBanner(
      organised({ opponentResponse: { status: 'declined' } }),
      null,
    );
    expect(banner).toEqual({
      heading: 'FIXTURE OFF',
      body: 'Knollcrest United said no, so this fixture will not happen.',
      showsAnswer: false,
      isWarning: true,
    });
  });

  it('confirms the fixture once both have accepted', () => {
    expect(organiserInvitationBanner(organised({
      homeSquadResponse: { status: 'accepted' },
      opponentResponse: { status: 'accepted' },
    }), null).heading).toBe('FIXTURE ON');
  });
});

describe('organiserAcceptChoice', () => {
  const base = { squad: { name: 'Riverside FC' }, awaySquad: { name: 'Knollcrest United' } };

  /**
   * The bug this exists for: a fresh organiser fixture carries no settings, `acceptChoice` would
   * call that a one-tap accept, and the server refuses it for want of a number.
   */
  it('still asks for a number when no side has accepted and there are no settings', () => {
    expect(acceptChoice({ ...base, maxPlayers: 14, squadMatchSettings: null }))
      .toEqual({ kind: 'plain' });
    expect(organiserAcceptChoice({ ...base, maxPlayers: 14, squadMatchSettings: null }, 'home'))
      .toEqual({ kind: 'number', min: 2, max: 12, initial: 7, opponentName: 'Knollcrest United' });
  });

  it('mirrors the other squad once it has chosen its own number', () => {
    expect(organiserAcceptChoice({
      ...base, maxPlayers: 16, squadMatchSettings: { homeMinPlayers: null, awayMinPlayers: 6 },
    }, 'home')).toEqual({ kind: 'number', min: 2, max: 10, initial: 6, opponentName: 'Knollcrest United' });
  });

  it('names the home squad when the away side is the one answering', () => {
    expect(organiserAcceptChoice({
      ...base, maxPlayers: null, squadMatchSettings: { homeMinPlayers: 8, awayMinPlayers: null },
    }, 'away')).toEqual({ kind: 'number', min: 2, max: 30, initial: 8, opponentName: 'Riverside FC' });
  });

  it('reports a full fixture rather than offering an impossible number', () => {
    expect(organiserAcceptChoice({
      ...base, maxPlayers: 6, squadMatchSettings: { homeMinPlayers: null, awayMinPlayers: 5 },
    }, 'home')).toEqual({ kind: 'full', opponentName: 'Knollcrest United' });
  });
});
