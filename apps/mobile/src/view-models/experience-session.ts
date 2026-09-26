import { type ExperienceMode, unauthorizedClearsMode } from './experience-entry';

/**
 * **The launch session question, as a state machine — CV-180 round three.**
 *
 * Two patched versions of this logic shipped inside the provider and both were wrong in the same
 * way: the answer lived in closure variables (`settled`, `active`, a retry counter) that more than
 * one branch wrote, and no test could reach any of it because the provider is a React component in
 * a project with no renderer. Round two's defect was exactly that shape — exhausting the retries
 * set the same flag the recovery listener checked for, so the one path that existed to recover
 * could never run.
 *
 * So the decisions move here and become total: `(state, event) -> { state, effects }`, no timers,
 * no promises, no React. The provider keeps only what genuinely needs the platform — calling
 * `getSession`, holding `setTimeout`, listening to `AppState` — and every question of *whether*
 * something should happen is answered by a function a test can call directly.
 */

/** What one probe actually established, which is not always one of the two obvious answers. */
export type SessionProbeOutcome = 'signed-in' | 'signed-out' | 'indeterminate';

/**
 * **`{ data: null, error }` is the shape Better Auth returns when it could not reach the server**,
 * and reading only `data` turned that into "signed out" — which is the reported bug: a valid
 * session, an entry screen, and a person signing in again. A transport failure establishes
 * nothing, and the honest third answer is what makes a retry possible at all.
 */
export function sessionProbeOutcome(
  result: { data?: unknown; error?: unknown } | null | undefined,
): SessionProbeOutcome {
  if (result === null || result === undefined) return 'indeterminate';
  if (result.error) return 'indeterminate';
  return result.data ? 'signed-in' : 'signed-out';
}

/**
 * Backoff for indeterminate answers. Finite on purpose: a phone genuinely offline must reach the
 * choices rather than retry forever, and `foreground` below is what gives it another chance.
 */
const RETRY_DELAYS_MS = [400, 1200, 3000] as const;

export function sessionProbeRetryDelayMs(attempt: number): number | null {
  return RETRY_DELAYS_MS[attempt] ?? null;
}

/**
 * How long an unsigned launch stays covered before offering the choices.
 *
 * **CV-114 is preserved here and it is the reason this is not simply "cover while probing".**
 * Losing this race must not decide anything: the probe keeps running, and a session that arrives
 * afterwards still switches the app to the real account. A stored session does not use this timer
 * to expose signed-out choices; its finite retry cycle ends on a specific unreachable screen.
 */
export const SESSION_GRACE_MS = 1500;

export type SessionCycle =
  | { phase: 'idle' }
  | { phase: 'probing'; attempt: number }
  | { phase: 'waiting'; attempt: number }
  | { phase: 'settled' }
  | { phase: 'exhausted' };

export type ExperienceState = {
  mode: ExperienceMode | null;
  /** Drives `checkingSession`: whether the neutral cover is still over the restored route. */
  covered: boolean;
  cycle: SessionCycle;
  /**
   * Retires a probe or a timer that a *newer one of the same kind* has replaced. Only `foreground`
   * does that — it overtakes a scheduled retry — and bumping this is what makes the timer it
   * overtook harmless when it fires anyway, so the provider never has to cancel one precisely.
   * That bookkeeping is what both previous rounds got wrong.
   *
   * **It is deliberately not the guard for "nobody is asking any more".** `cycle` says that, and
   * one fact with one owner is the point of this rewrite: two flags meaning almost the same thing
   * is how round two ended up with a recovery path that could never run.
   */
  generation: number;
  /** A synchronous hint from native storage. It never proves authentication, only that we wait. */
  storedSession: boolean;
  /** The person chose Sign in while the launch probe was still capable of finding their session. */
  pendingRealChoice: boolean;
};

export const initialExperienceState: ExperienceState = {
  mode: null,
  covered: true,
  cycle: { phase: 'idle' },
  generation: 0,
  storedSession: false,
  pendingRealChoice: false,
};

export type ExperienceEvent =
  | { type: 'launch'; storedSession?: boolean }
  | { type: 'grace-elapsed' }
  | { type: 'probe-answered'; generation: number; outcome: SessionProbeOutcome }
  | { type: 'retry-due'; generation: number }
  | { type: 'foreground' }
  | { type: 'unauthorized'; pathname: string }
  /** `null` is "back to entry choices" — a button, not an expiry. */
  | { type: 'chose'; mode: ExperienceMode | null };

export type ExperienceEffect =
  | { type: 'probe'; generation: number }
  | { type: 'schedule-retry'; generation: number; delayMs: number }
  | { type: 'schedule-grace'; delayMs: number }
  | { type: 'enter-real-app' };

export type ExperienceStep = { state: ExperienceState; effects: ExperienceEffect[] };

function unchanged(state: ExperienceState): ExperienceStep {
  return { state, effects: [] };
}

export function experienceReducer(
  state: ExperienceState,
  event: ExperienceEvent,
): ExperienceStep {
  switch (event.type) {
    /** Idempotent, so a remount or a double-invoked effect cannot start two probe cycles. */
    case 'launch': {
      if (state.cycle.phase !== 'idle') return unchanged(state);
      return {
        state: {
          ...state,
          storedSession: event.storedSession ?? false,
          cycle: { phase: 'probing', attempt: 0 },
        },
        effects: [
          { type: 'probe', generation: state.generation },
          { type: 'schedule-grace', delayMs: SESSION_GRACE_MS },
        ],
      };
    }

    /** Uncovers the screen and nothing else: the cycle continues underneath. */
    case 'grace-elapsed':
      return state.storedSession
        ? unchanged(state)
        : { state: { ...state, covered: false }, effects: [] };

    case 'probe-answered': {
      if (event.generation !== state.generation) return unchanged(state);
      if (state.cycle.phase !== 'probing') return unchanged(state);

      if (event.outcome === 'signed-in') {
        return {
          state: {
            ...state,
            mode: 'real',
            covered: false,
            cycle: { phase: 'settled' },
            pendingRealChoice: false,
          },
          effects: state.pendingRealChoice ? [{ type: 'enter-real-app' }] : [],
        };
      }
      /**
       * **The only thing in the whole machine that signs somebody out.** At launch the mode is
       * already null and this changes nothing; after a 401 verification it is what turns a
       * refused request into an actual sign-out, once the session has been asked about directly
       * and answered for.
       */
      if (event.outcome === 'signed-out') {
        return {
          state: {
            ...state,
            mode: state.pendingRealChoice ? 'real' : null,
            covered: false,
            cycle: { phase: 'settled' },
            pendingRealChoice: false,
          },
          effects: [],
        };
      }

      const delayMs = sessionProbeRetryDelayMs(state.cycle.attempt);
      if (delayMs === null) {
        /**
         * **Exhausted is not settled, and keeping them separate is the whole of round three.**
         * We stop asking, but the question is still open — which is what `foreground` reads to
         * know a retry is worth anything. A stored session stays covered by the unreachable state;
         * a fresh visitor reaches the ordinary choices.
         */
        return {
          state: {
            ...state,
            covered: state.storedSession,
            cycle: { phase: 'exhausted' },
          },
          effects: [],
        };
      }
      return {
        state: { ...state, cycle: { phase: 'waiting', attempt: state.cycle.attempt + 1 } },
        effects: [{ type: 'schedule-retry', generation: state.generation, delayMs }],
      };
    }

    case 'retry-due': {
      if (event.generation !== state.generation) return unchanged(state);
      if (state.cycle.phase !== 'waiting') return unchanged(state);
      return {
        state: { ...state, cycle: { phase: 'probing', attempt: state.cycle.attempt } },
        effects: [{ type: 'probe', generation: state.generation }],
      };
    }

    /**
     * **Coming back to the app is the second chance a finite backoff needs.** Reprobing from
     * `exhausted` is the recovery path; reprobing from `waiting` is because a backgrounded phone
     * throttles timers, so the scheduled retry may be far away when the person is looking at the
     * screen right now. Both bump the generation, which is what retires the pending timer.
     *
     * `probing` is left alone so a foreground cannot stack a second live request on the first,
     * and `settled` is left alone because the question already has an answer — an expiring session
     * arrives as a 401, not as a foreground.
     */
    case 'foreground': {
      if (state.cycle.phase === 'exhausted') {
        const generation = state.generation + 1;
        return {
          state: { ...state, generation, cycle: { phase: 'probing', attempt: 0 } },
          effects: [{ type: 'probe', generation }],
        };
      }
      if (state.cycle.phase === 'waiting') {
        const generation = state.generation + 1;
        return {
          state: { ...state, generation, cycle: { phase: 'probing', attempt: state.cycle.attempt } },
          effects: [{ type: 'probe', generation }],
        };
      }
      return unchanged(state);
    }

    /**
     * **A 401 asks the question; it does not answer it — round four, and the defect round three
     * shipped.**
     *
     * Round three carried the old behaviour across faithfully: clear the mode, no probe. Codex
     * Third caught that faithfully carrying it across *is* the bug. **The whole of CV-180 is that
     * only an affirmative "no session" may sign somebody out**, and a 401 is not that — the
     * keychain is unreadable while the phone is locked, a request can race a token refresh, a
     * server can blip. Treating one as proof is the original defect wearing a different path.
     *
     * So the mode is left alone and a verification cycle starts. `signed-out` below is what
     * actually clears it; `signed-in` and `indeterminate` leave the person exactly where they
     * were. **A second 401 joins the cycle in flight rather than starting another**, which is why
     * `probing` returns early instead of reprobing.
     *
     * Only `real` is worth verifying: a guest has no session for a 401 to be about, and the
     * build-13 suppression on `/entry` and `/sign-in` stays exactly as it was.
     */
    case 'unauthorized': {
      if (!unauthorizedClearsMode(event.pathname)) return unchanged(state);
      if (state.mode !== 'real') return unchanged(state);
      if (state.cycle.phase === 'probing') return unchanged(state);
      const generation = state.generation + 1;
      return {
        state: { ...state, generation, cycle: { phase: 'probing', attempt: 0 } },
        effects: [{ type: 'probe', generation }],
      };
    }

    /**
     * **Browse as guest outranks an answer still in the air.** Sign in is different: if the launch
     * probe is already in flight and finds a valid session, that answer should take the person
     * into the app rather than leave them typing a password for a session they already have.
     */
    case 'chose':
      if (event.mode === 'real' && state.cycle.phase === 'probing') {
        return {
          state: { ...state, mode: 'real', covered: false, pendingRealChoice: true },
          effects: [],
        };
      }
      return {
        state: {
          ...state,
          mode: event.mode,
          covered: false,
          cycle: { phase: 'settled' },
          pendingRealChoice: false,
        },
        effects: [],
      };
  }
}
