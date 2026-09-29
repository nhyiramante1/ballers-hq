import type { PlayerSummary, UpdateProfileInput } from '@campus-ball/shared/contract';
import { POSITION } from '@campus-ball/shared';
import { normalizeSnapHandle } from '@campus-ball/shared/handles';

import type { NamedSocialPlatform } from '@/view-models/social-platform';

/**
 * Editing your own profile — CB-31.
 *
 * **All the logic lives here rather than in the screen**, because the mobile test project has
 * no renderer (CN-15): anything decided in a component is unreachable to a test, and what
 * this feature is *about* is deciding what to send. The screen holds text and calls these.
 *
 * The rule the whole file exists to serve, from `updateProfileInput`'s own docblock:
 * **absent means leave it alone, `null` means clear it.** A settings screen sends what
 * changed, so a field the reader never touched must not appear in the payload at all — and a
 * field they emptied must appear as `null` rather than as `""`, which would be a name of
 * length zero rather than an instruction to clear.
 */

export type ProfileForm = {
  displayName: string;
  nickname: string;
  snapHandle: string;
  socialPlatform: NamedSocialPlatform;
  jerseyNo: string;
  positions: readonly (typeof POSITION)[number][];
};

/** The form as it should first appear: the stored values, with nulls as empty text. */
export function profileFormFrom(player: PlayerSummary): ProfileForm {
  return {
    displayName: player.displayName,
    nickname: player.nickname ?? '',
    snapHandle: player.snapHandle ?? '',
    socialPlatform: player.socialPlatform ?? 'snapchat',
    jerseyNo: player.jerseyNo === null ? '' : String(player.jerseyNo),
    positions: player.positions,
  };
}

export type ProfileFormError =
  | 'display_name_too_short'
  | 'nickname_too_long'
  | 'snap_handle_too_short'
  | 'jersey_not_a_number'
  | 'jersey_out_of_range'
  | 'too_many_positions';

/**
 * Mirrors `updateProfileInput` so the screen can refuse before the server does.
 *
 * **Not a substitute for it.** The server validates the same bounds and is the authority;
 * this exists so a reader is told which field is wrong while they are looking at it, rather
 * than receiving one `validation_failed` for a form with four inputs.
 *
 * **An empty `displayName` is an error, and an empty handle or jersey is not.** There is no
 * such thing as having no display name, so blanking it is a mistake to catch. The other two
 * are nullable in the contract, so emptying them is a real instruction.
 */
export function profileFormErrors(form: ProfileForm): ProfileFormError[] {
  const errors: ProfileFormError[] = [];
  const name = form.displayName.trim();
  if (name.length < 2 || name.length > 40) errors.push('display_name_too_short');
  if (form.nickname.trim().length > 24) errors.push('nickname_too_long');

  /**
   * **Normalised before it is measured, and that is the blocker Codex New found.** `"@@"` is
   * two characters, so a raw `min(2)` accepts it — and the server strips leading `@` and
   * stores an empty handle from a request that looked valid at every layer. Measuring the
   * value the server will actually keep is the only check that means anything.
   */
  const typedHandle = form.snapHandle.trim();
  const handle = normalizeSnapHandle(form.snapHandle);
  if (typedHandle !== '' && handle === '') {
    /**
     * **Typed something, meant nothing — and this is not the same as clearing.** Writing the
     * test for the blocker turned up a sharper case than the blocker described: `"@@"`
     * normalises to `""`, and an empty handle is a valid instruction to *clear*. So without
     * this branch, typing `@@` would silently wipe a handle the person was trying to set.
     * Emptying the field is how you clear it; anything else that reduces to nothing is a
     * mistake worth naming.
     */
    errors.push('snap_handle_too_short');
  } else if (handle !== '' && (handle.length < 2 || handle.length > 40)) {
    errors.push('snap_handle_too_short');
  }

  const jersey = form.jerseyNo.trim();
  if (jersey !== '') {
    // Rejected rather than coerced: `Number('')` is 0 and `Number('12abc')` is NaN, and both
    // would otherwise reach the server as a number it refuses for a reason the reader cannot
    // see. `/^\d+$/` also rejects `1.5` and `-3`, which `Number` accepts happily.
    if (!/^\d+$/.test(jersey)) errors.push('jersey_not_a_number');
    else {
      const value = Number(jersey);
      if (value < 1 || value > 99) errors.push('jersey_out_of_range');
    }
  }

  // Two, per the owner's 2026-08-15 decision — a primary and a secondary. The contract
  // enforces the same bound; this says so before the round trip.
  if (form.positions.length > 2) errors.push('too_many_positions');

  return errors;
}

/**
 * What to send, or `null` when nothing changed.
 *
 * **`null` for "nothing changed" is the point, not a convenience.** A settings screen whose
 * Save button always posts will rewrite every field on every tap — which is harmless until
 * two people edit the same profile, and is dishonest immediately: it reports success for an
 * operation that did nothing. The screen can disable Save on `null`.
 *
 * Compares against the *loaded* player rather than tracking touched fields, because a reader
 * who edits a value and puts it back has changed nothing, and a dirty-flag approach would
 * send it anyway.
 */
export function profileUpdateFrom(
  original: PlayerSummary,
  form: ProfileForm,
): UpdateProfileInput | null {
  const update: UpdateProfileInput = {};

  const name = form.displayName.trim();
  if (name !== original.displayName) update.displayName = name;

  const nickname = form.nickname.trim();
  const nextNickname = nickname === '' ? null : nickname;
  if (nextNickname !== original.nickname) update.nickname = nextNickname;

  /**
   * Emptied means cleared, and the contract distinguishes the two: `snapHandle` is
   * `.nullable().optional()`, so `null` erases and absence leaves it. Sending `""` would
   * pass neither — it is a handle of length zero and the schema's `.min(2)` refuses it.
   */
  // Normalised here too, and for a second reason beyond validity: the comparison decides
  // whether anything is sent. Comparing raw text against a stored normalised handle reports
  // a change every time somebody retypes their own handle with an `@`, and sends a no-op.
  const handle = normalizeSnapHandle(form.snapHandle);
  const nextHandle = handle === '' ? null : handle;
  if (nextHandle !== original.snapHandle) update.snapHandle = nextHandle;
  if (form.socialPlatform !== (original.socialPlatform ?? 'snapchat')) update.socialPlatform = form.socialPlatform;

  const jersey = form.jerseyNo.trim();
  const nextJersey = jersey === '' ? null : Number(jersey);
  if (nextJersey !== original.jerseyNo) update.jerseyNo = nextJersey;

  // Order is meaningful — index 0 is the primary — so this is a positional comparison and
  // deliberately not a set comparison. Swapping primary and secondary is a real change.
  const changed =
    form.positions.length !== original.positions.length ||
    form.positions.some((position, index) => position !== original.positions[index]);
  if (changed) update.positions = [...form.positions];

  return Object.keys(update).length === 0 ? null : update;
}

/**
 * Toggling a position chip, keeping the cap and the ordering rule in one place.
 *
 * At the cap the **oldest** selection is dropped rather than the tap being ignored. A chip
 * that silently does nothing reads as broken — F-2's finding — and a reader at two positions
 * who taps a third has plainly told you what they want.
 */
export function togglePosition(
  positions: readonly (typeof POSITION)[number][],
  position: (typeof POSITION)[number],
): (typeof POSITION)[number][] {
  if (positions.includes(position)) return positions.filter((entry) => entry !== position);
  return [...positions, position].slice(-2);
}

export type AccountControls = {
  fieldsDisabled: boolean;
  /** Absent, not disabled, when there is nothing to save. */
  saveVisible: boolean;
  saveDisabled: boolean;
  signOutDisabled: boolean;
};

/**
 * What the Account screen's controls should do, as data — CB-31.
 *
 * **Extracted because the fix for the save race was untestable where it lived.** Codex New's
 * round-two finding: changing `busy` back to `pending` in the screen recreated the original
 * behaviour — fields, Save and Sign out all live during a write — and all 162 mobile tests
 * stayed green. CN-15 means no test can render the screen, so a decision expressed only in
 * JSX props is a decision nothing can hold.
 *
 * This is the same lesson CV-43 learned one level down: extract the rule, and the extract is
 * tested while the caller drifts. The answer both times is that the *caller's* decision has to
 * be the thing under test.
 *
 * **`signOutDisabled` includes a save in flight**, which is the non-obvious one: signing out
 * mid-write drops the session under a request whose response then arrives for a screen that
 * has navigated away.
 */
export function accountControls(args: {
  signingOut: boolean;
  saving: boolean;
  hasChanges: boolean;
  errorCount: number;
}): AccountControls {
  const busy = args.signingOut || args.saving;
  return {
    fieldsDisabled: busy,
    saveVisible: args.hasChanges,
    saveDisabled: busy || args.errorCount > 0,
    signOutDisabled: busy,
  };
}
