import { describe, expect, it } from 'vitest';

import {
  SESSION_GRACE_MS,
  type ExperienceEffect,
  type ExperienceEvent,
  type ExperienceState,
  experienceReducer,
  initialExperienceState,
  sessionProbeOutcome,
  sessionProbeRetryDelayMs,
} from './experience-session';

/**
 * Drives a sequence of events the way the provider would, keeping every effect it emitted so a
 * test can assert on the whole launch rather than one transition at a time. The bugs in rounds one
 * and two were both *between* transitions — a flag one branch set and another read — so a single
 * step is the wrong unit to test here.
 */
function run(events: ExperienceEvent[], from: ExperienceState = initialExperienceState) {
  let state = from;
  const effects: ExperienceEffect[] = [];
  for (const event of events) {
    const step = experienceReducer(state, event);
    state = step.state;
    effects.push(...step.effects);
  }
  return { state, effects };
}

/** The generation the outstanding probe was issued under. */
function liveProbeGeneration(effects: ExperienceEffect[]): number {
  const probes = effects.filter((effect) => effect.type === 'probe');
  const last = probes.at(-1);
  if (last === undefined) throw new Error('no probe was issued');
  return last.generation;
}

function answer(effects: ExperienceEffect[], outcome: 'signed-in' | 'signed-out' | 'indeterminate') {
  return { type: 'probe-answered', generation: liveProbeGeneration(effects), outcome } as const;
}

describe('sessionProbeOutcome', () => {
  it('reads a session as signed in and an empty answer as signed out', () => {
    expect(sessionProbeOutcome({ data: { user: { id: 'u1' } } })).toBe('signed-in');
    expect(sessionProbeOutcome({ data: null })).toBe('signed-out');
  });

  /**
   * The reported bug, at its source. Better Auth answers a transport failure with
   * `{ data: null, error }` rather than rejecting, so a reader that looks only at `data` cannot
   * tell "there is no session" from "I could not ask" — and the app showed the entry screen to
   * somebody who was signed in the whole time.
   */
  it('refuses to read a failed request as an answer', () => {
    expect(sessionProbeOutcome({ data: null, error: { message: 'Network request failed' } }))
      .toBe('indeterminate');
  });

  /** What the provider passes when `getSession` rejects outright. */
  it('has no answer when there is no response at all', () => {
    expect(sessionProbeOutcome(null)).toBe('indeterminate');
    expect(sessionProbeOutcome(undefined)).toBe('indeterminate');
  });

  /** `error` is checked before `data`, so a partial answer is still not an answer. */
  it('treats an errored response carrying data as indeterminate', () => {
    expect(sessionProbeOutcome({ data: { user: { id: 'u1' } }, error: { message: 'stale' } }))
      .toBe('indeterminate');
  });
});

describe('sessionProbeRetryDelayMs', () => {
  it('backs off and then stops', () => {
    expect(sessionProbeRetryDelayMs(0)).toBe(400);
    expect(sessionProbeRetryDelayMs(1)).toBe(1200);
    expect(sessionProbeRetryDelayMs(2)).toBe(3000);
    expect(sessionProbeRetryDelayMs(3)).toBeNull();
  });

  it('increases, so a failing service is asked less often rather than more', () => {
    const delays = [0, 1, 2].map((attempt) => sessionProbeRetryDelayMs(attempt) ?? 0);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays).size).toBe(delays.length);
  });
});

describe('launch', () => {
  it('probes once and arms the grace window, with the screen covered', () => {
    const { state, effects } = run([{ type: 'launch', storedSession: false }]);

    expect(state.covered).toBe(true);
    expect(state.mode).toBeNull();
    expect(state.cycle).toEqual({ phase: 'probing', attempt: 0 });
    expect(effects).toEqual([
      { type: 'probe', generation: 0 },
      { type: 'schedule-grace', delayMs: SESSION_GRACE_MS },
    ]);
  });

  /** A remount, or React double-invoking the mount effect, must not open a second cycle. */
  it('is idempotent', () => {
    const { effects } = run([
      { type: 'launch', storedSession: false },
      { type: 'launch', storedSession: false },
    ]);

    expect(effects.filter((effect) => effect.type === 'probe')).toHaveLength(1);
  });

  it('switches to the real account when a session comes back', () => {
    const launched = run([{ type: 'launch', storedSession: false }]);
    const { state } = run([answer(launched.effects, 'signed-in')], launched.state);

    expect(state.mode).toBe('real');
    expect(state.covered).toBe(false);
  });

  it('offers the choices when there is genuinely no session', () => {
    const launched = run([{ type: 'launch', storedSession: false }]);
    const { state, effects } = run([answer(launched.effects, 'signed-out')], launched.state);

    expect(state.mode).toBeNull();
    expect(state.covered).toBe(false);
    expect(effects).toEqual([]);
  });
});

/**
 * CV-114, which this rewrite has to carry forward intact: the 1500 ms window exists so an
 * unreachable auth service cannot pin somebody to a spinner, and **it must not answer the
 * question**. The production damage from getting this wrong was one account issuing eleven session
 * rows in a fortnight, almost all never used again.
 */
describe('the grace window', () => {
  it('uncovers the screen without ending the cycle', () => {
    const launched = run([{ type: 'launch' }]);
    const { state } = run([{ type: 'grace-elapsed' }], launched.state);

    expect(state.covered).toBe(false);
    expect(state.cycle).toEqual({ phase: 'probing', attempt: 0 });
  });

  it('still lets a slow session take over the app once it arrives', () => {
    const launched = run([{ type: 'launch' }]);
    const { state } = run(
      [{ type: 'grace-elapsed' }, answer(launched.effects, 'signed-in')],
      launched.state,
    );

    expect(state.mode).toBe('real');
  });

  it('never uncovers the signed-out choices while a stored session is being checked', () => {
    const launched = run([{ type: 'launch', storedSession: true }]);
    const { state } = run([{ type: 'grace-elapsed' }], launched.state);

    expect(state.covered).toBe(true);
    expect(state.cycle).toEqual({ phase: 'probing', attempt: 0 });
  });
});

describe('an indeterminate answer', () => {
  it('schedules a retry rather than deciding', () => {
    const launched = run([{ type: 'launch' }]);
    const { state, effects } = run([answer(launched.effects, 'indeterminate')], launched.state);

    expect(state.mode).toBeNull();
    expect(state.cycle).toEqual({ phase: 'waiting', attempt: 1 });
    expect(effects).toEqual([{ type: 'schedule-retry', generation: 0, delayMs: 400 }]);
  });

  /**
   * **A deliberate change from the version this replaces**, which dropped the cover the moment
   * `getSession` rejected. A retry may still answer, and uncovering first would show the entry
   * choices to somebody who is about to be signed in — the flash this item was raised for. The
   * cost is that a genuinely offline launch sits on the neutral cover for the whole grace window
   * rather than a few milliseconds; the window is bounded, and it is the same 1500 ms CV-114
   * already imposed on a slow answer.
   */
  it('keeps the screen covered while a retry is still coming', () => {
    const launched = run([{ type: 'launch' }]);
    const { state } = run([answer(launched.effects, 'indeterminate')], launched.state);

    expect(state.covered).toBe(true);
  });

  it('reprobes when the retry falls due', () => {
    const launched = run([{ type: 'launch' }]);
    const failed = run([answer(launched.effects, 'indeterminate')], launched.state);
    const { state, effects } = run([{ type: 'retry-due', generation: 0 }], failed.state);

    expect(state.cycle).toEqual({ phase: 'probing', attempt: 1 });
    expect(effects).toEqual([{ type: 'probe', generation: 0 }]);
  });

  /** Three failures in a row is a phone that is offline, not a service that is slow. */
  it('walks the whole backoff and then stops asking', () => {
    const events: ExperienceEvent[] = [{ type: 'launch' }];
    let session = run(events);
    const delays: number[] = [];

    for (let attempt = 0; attempt < 4; attempt += 1) {
      session = run([answer(session.effects, 'indeterminate')], session.state);
      const scheduled = session.effects.filter((effect) => effect.type === 'schedule-retry').at(-1);
      if (session.state.cycle.phase === 'exhausted') break;
      delays.push(scheduled?.delayMs ?? -1);
      session = run([{ type: 'retry-due', generation: 0 }], session.state);
    }

    expect(delays).toEqual([400, 1200, 3000]);
    expect(session.state.cycle).toEqual({ phase: 'exhausted' });
    expect(session.state.covered).toBe(false);
    expect(session.state.mode).toBeNull();
  });

  it('shows an unreachable state, not entry choices, after retries with a stored session', () => {
    let session = run([{ type: 'launch', storedSession: true }]);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      session = run([answer(session.effects, 'indeterminate')], session.state);
      if (session.state.cycle.phase === 'exhausted') break;
      session = run([{ type: 'retry-due', generation: session.state.generation }], session.state);
    }

    expect(session.state.cycle).toEqual({ phase: 'exhausted' });
    expect(session.state.covered).toBe(true);
    expect(session.state.mode).toBeNull();
  });
});

/**
 * **The round-two defect, pinned.** That version set one `settled` flag both when the backoff ran
 * out and when an answer arrived, and the foreground listener bailed out on that same flag — so
 * the recovery path could not fire in the single situation it was written for. A phone that
 * launched with no signal stayed on the entry screen for the rest of the process.
 */
describe('recovery after the retries run out', () => {
  function exhausted() {
    let session = run([{ type: 'launch' }]);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      session = run([answer(session.effects, 'indeterminate')], session.state);
      if (session.state.cycle.phase === 'exhausted') return session;
      session = run([{ type: 'retry-due', generation: session.state.generation }], session.state);
    }
    throw new Error('the cycle never exhausted');
  }

  it('asks again when the person comes back to the app', () => {
    const spent = exhausted();
    const { state, effects } = run([{ type: 'foreground' }], spent.state);

    expect(state.cycle).toEqual({ phase: 'probing', attempt: 0 });
    expect(effects).toEqual([{ type: 'probe', generation: spent.state.generation + 1 }]);
  });

  it('signs the person in when that later probe finds the session', () => {
    const spent = exhausted();
    const resumed = run([{ type: 'foreground' }], spent.state);
    const { state } = run([answer(resumed.effects, 'signed-in')], resumed.state);

    expect(state.mode).toBe('real');
  });

  it('does not re-cover an app the person is already using', () => {
    const spent = exhausted();
    const { state } = run([{ type: 'foreground' }], spent.state);

    expect(state.covered).toBe(false);
  });
});

describe('foreground', () => {
  it('brings a throttled retry forward instead of waiting out the timer', () => {
    const launched = run([{ type: 'launch' }]);
    const waiting = run([answer(launched.effects, 'indeterminate')], launched.state);
    const { state, effects } = run([{ type: 'foreground' }], waiting.state);

    expect(state.cycle.phase).toBe('probing');
    expect(effects).toEqual([{ type: 'probe', generation: waiting.state.generation + 1 }]);
  });

  /** The timer from before the foreground still fires; it must land on nothing. */
  it('retires the retry it overtook', () => {
    const launched = run([{ type: 'launch' }]);
    const waiting = run([answer(launched.effects, 'indeterminate')], launched.state);
    const resumed = run([{ type: 'foreground' }], waiting.state);
    const { state, effects } = run(
      [{ type: 'retry-due', generation: waiting.state.generation }],
      resumed.state,
    );

    expect(state).toBe(resumed.state);
    expect(effects).toEqual([]);
  });

  it('does not stack a second request on one already in flight', () => {
    const launched = run([{ type: 'launch' }]);
    const { effects } = run([{ type: 'foreground' }], launched.state);

    expect(effects).toEqual([]);
  });

  it('leaves a settled question alone', () => {
    const launched = run([{ type: 'launch' }]);
    const settled = run([answer(launched.effects, 'signed-out')], launched.state);
    const { state, effects } = run([{ type: 'foreground' }], settled.state);

    expect(effects).toEqual([]);
    expect(state).toBe(settled.state);
  });
});

/**
 * A choice is a person acting, and it has to beat anything still in the air. Without this, tapping
 * *Browse as guest* during a slow launch drops you into your real account a second later.
 */
describe('choosing an experience', () => {
  it('records each choice and uncovers the screen', () => {
    const launched = run([{ type: 'launch' }]);

    expect(run([{ type: 'chose', mode: 'guest' }], launched.state).state.mode).toBe('guest');
    expect(run([{ type: 'chose', mode: 'real' }], launched.state).state.mode).toBe('real');
    expect(run([{ type: 'chose', mode: null }], launched.state).state.mode).toBeNull();
    expect(run([{ type: 'chose', mode: 'guest' }], launched.state).state.covered).toBe(false);
  });

  it('lets a valid in-flight session win after the person taps Sign in', () => {
    const launched = run([{ type: 'launch', storedSession: true }]);
    const chosen = run([{ type: 'chose', mode: 'real' }], launched.state);
    const answered = run([answer(launched.effects, 'signed-in')], chosen.state);

    expect(chosen.state.cycle).toEqual({ phase: 'probing', attempt: 0 });
    expect(answered.state.mode).toBe('real');
    expect(answered.effects).toContainEqual({ type: 'enter-real-app' });
  });

  it('still lets Browse as guest cancel a probe in flight', () => {
    const launched = run([{ type: 'launch', storedSession: true }]);
    const chosen = run([{ type: 'chose', mode: 'guest' }], launched.state);
    const answered = run([answer(launched.effects, 'signed-in')], chosen.state);

    expect(answered.state.mode).toBe('guest');
    expect(answered.effects).toEqual([]);
  });
});

/**
 * The build-13 device bug, carried over. Choosing "Sign in" sets the mode to `real` before
 * navigating, so `/entry` and `/sign-in` both run a real client with no session yet — and every
 * background 401 used to reset the mode, which the entry redirect turned into a bounce.
 */
describe('a 401', () => {
  /** A signed-in app, which is the only state where a 401 means anything. */
  function signedIn() {
    const launched = run([{ type: 'launch' }]);
    const live = run([answer(launched.effects, 'signed-in')], launched.state);
    expect(live.state.mode).toBe('real');
    return live;
  }

  /**
   * **The regression round three shipped, and the reason round four exists.**
   *
   * That version cleared the mode here with no probe, faithfully carrying the old behaviour
   * across — and faithfully carrying it across is the bug. **CV-180 is the rule that only an
   * affirmative "no session" signs somebody out**, and a 401 is not one: the keychain is
   * unreadable while the phone is locked, a request can race a refresh, a server can blip. The
   * suite stayed green because the test was edited alongside the code, which is why this block
   * now asserts the invariant rather than the implementation.
   */
  it('verifies the session instead of concluding from the refusal', () => {
    const live = signedIn();
    const { state, effects } = run([{ type: 'unauthorized', pathname: '/account' }], live.state);

    expect(state.mode).toBe('real');
    expect(state.cycle.phase).toBe('probing');
    expect(effects).toEqual([{ type: 'probe', generation: live.state.generation + 1 }]);
  });

  it('signs the person out once the session is verified gone', () => {
    const live = signedIn();
    const checking = run([{ type: 'unauthorized', pathname: '/account' }], live.state);
    const { state } = run([answer(checking.effects, 'signed-out')], checking.state);

    expect(state.mode).toBeNull();
  });

  it('keeps the person signed in when the session turns out to be fine', () => {
    const live = signedIn();
    const checking = run([{ type: 'unauthorized', pathname: '/account' }], live.state);
    const { state } = run([answer(checking.effects, 'signed-in')], checking.state);

    expect(state.mode).toBe('real');
  });

  /** A phone that cannot reach the server has not been signed out by it. */
  it('keeps the person signed in when the check cannot be completed', () => {
    const live = signedIn();
    const checking = run([{ type: 'unauthorized', pathname: '/account' }], live.state);
    let session = run([answer(checking.effects, 'indeterminate')], checking.state);

    expect(session.state.mode).toBe('real');

    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (session.state.cycle.phase === 'exhausted') break;
      session = run([{ type: 'retry-due', generation: session.state.generation }], session.state);
      session = run([answer(session.effects, 'indeterminate')], session.state);
    }

    expect(session.state.cycle).toEqual({ phase: 'exhausted' });
    expect(session.state.mode).toBe('real');
  });

  /** Several protected calls fail together all the time; they are one question, not four. */
  it('joins the check already running rather than stacking another', () => {
    const live = signedIn();
    const checking = run([{ type: 'unauthorized', pathname: '/account' }], live.state);
    const { state, effects } = run(
      [{ type: 'unauthorized', pathname: '/account' }, { type: 'unauthorized', pathname: '/' }],
      checking.state,
    );

    expect(effects).toEqual([]);
    expect(state).toBe(checking.state);
  });

  /** And a foreground during that check must not start a second one either. */
  it('is not stacked on by a foreground while the check runs', () => {
    const live = signedIn();
    const checking = run([{ type: 'unauthorized', pathname: '/account' }], live.state);
    const { effects } = run([{ type: 'foreground' }], checking.state);

    expect(effects).toEqual([]);
  });

  /** A guest has no session for a 401 to be about. */
  it('does nothing to a guest', () => {
    const launched = run([{ type: 'launch' }]);
    const guest = run([{ type: 'chose', mode: 'guest' }], launched.state);
    const { state, effects } = run([{ type: 'unauthorized', pathname: '/account' }], guest.state);

    expect(state.mode).toBe('guest');
    expect(effects).toEqual([]);
  });

  it('is ignored on the two screens where being signed out is normal', () => {
    const live = signedIn();

    for (const pathname of ['/entry', '/sign-in']) {
      const { state, effects } = run([{ type: 'unauthorized', pathname }], live.state);
      expect(state).toBe(live.state);
      expect(effects).toEqual([]);
    }
  });
});

/**
 * Two different things can make an answer irrelevant, and they are kept apart on purpose: the
 * **cycle** says nobody is asking any more, the **generation** says a newer request of the same
 * kind replaced this one. Each test below turns on exactly one of them, so neither can pass by
 * standing in for the other — which is how round two hid a dead branch behind a live one.
 */
describe('stale answers', () => {
  /**
   * The cycle is still `probing` here — a foreground reprobe is genuinely outstanding — so only
   * the generation distinguishes the overtaken request's answer from the live one's.
   */
  it('ignores the answer to a probe a foreground reprobe overtook', () => {
    const launched = run([{ type: 'launch' }]);
    const waiting = run([answer(launched.effects, 'indeterminate')], launched.state);
    const overtaken = waiting.state.generation;
    const resumed = run([{ type: 'foreground' }], waiting.state);

    expect(resumed.state.cycle.phase).toBe('probing');

    const { state, effects } = run(
      [{ type: 'probe-answered', generation: overtaken, outcome: 'signed-in' }],
      resumed.state,
    );

    expect(state).toBe(resumed.state);
    expect(effects).toEqual([]);
  });

  /** Generations match here; the closed cycle is the only thing that can drop this. */
  it('ignores the answer to a probe outstanding when the person chose for themselves', () => {
    const launched = run([{ type: 'launch' }]);
    const chosen = run([{ type: 'chose', mode: 'guest' }], launched.state);
    const { state } = run([answer(launched.effects, 'signed-in')], chosen.state);

    expect(state.mode).toBe('guest');
  });

  /** Same again for the other kind of outstanding work: a retry timer already ticking. */
  it('drops a retry scheduled before the person chose for themselves', () => {
    const launched = run([{ type: 'launch' }]);
    const waiting = run([answer(launched.effects, 'indeterminate')], launched.state);
    const chosen = run([{ type: 'chose', mode: 'guest' }], waiting.state);
    const { state, effects } = run(
      [{ type: 'retry-due', generation: chosen.state.generation }],
      chosen.state,
    );

    expect(effects).toEqual([]);
    expect(state).toBe(chosen.state);
  });

  /** A timer that somehow fires twice must not put two requests on the wire. */
  it('probes once when a retry falls due twice', () => {
    const launched = run([{ type: 'launch' }]);
    const waiting = run([answer(launched.effects, 'indeterminate')], launched.state);
    const due: ExperienceEvent = { type: 'retry-due', generation: waiting.state.generation };
    const { effects } = run([due, due], waiting.state);

    expect(effects).toEqual([{ type: 'probe', generation: waiting.state.generation }]);
  });

  it('ignores an answer that arrives when no probe is outstanding', () => {
    const launched = run([{ type: 'launch' }]);
    const settled = run([answer(launched.effects, 'signed-out')], launched.state);
    const { state } = run(
      [{ type: 'probe-answered', generation: settled.state.generation, outcome: 'signed-in' }],
      settled.state,
    );

    expect(state.mode).toBeNull();
  });
});
