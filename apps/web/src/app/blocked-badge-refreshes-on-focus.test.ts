import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * **The blocked badge must refresh when a screen is re-focused, not only when it mounts — CV-169.**
 *
 * **Owner, device pass:** *"when you block a player, you'd have to back out of the screen and come
 * back before the blocked label shows."* A profile is pushed over a list, so returning re-focuses a
 * screen that never unmounted; a mount effect does not re-run and the badge stays stale.
 *
 * **Asserted as a source guard because the mobile test project has no renderer** — components here
 * are called as plain functions, and a hook's *trigger* cannot be exercised that way. Same reason
 * `pitch-backdrop-token.test.ts` and the CV-93 guard live in this tree.
 *
 * **Written to pin the property, not a spelling**, per the lesson CV-163 and CV-164a paid for:
 * whitespace is normalised, and what is asserted is that the read is *driven by focus* and that no
 * bare mount effect drives it instead. Renaming the state, reordering imports or reformatting the
 * callback all leave it green.
 */
const HOOK = join(process.cwd(), 'apps', 'mobile', 'src', 'hooks', 'use-blocked-ids.ts');

const source = () => readFileSync(HOOK, 'utf8').replace(/\s+/g, ' ');

describe('the blocked-id set refreshes on focus — CV-169', () => {
  it('drives the read from focus rather than from mount', () => {
    const s = source();

    // The read itself, wherever it sits, must be inside a focus effect.
    expect(/useFocusEffect\s*\(/.test(s)).toBe(true);
    expect(/useFocusEffect\((?:(?!\)\s*;)[\s\S])*?listUserBlocks/.test(s)).toBe(true);
  });

  it('does not leave a bare mount effect as the trigger', () => {
    const s = source();

    // `useEffect(...)` anywhere in this hook would mean the stale path is still reachable.
    expect(/(?<!useFocus)\buseEffect\s*\(/.test(s)).toBe(false);
  });

  it('still refuses to claim nobody is blocked when the read fails', () => {
    const s = source();

    // CV-156's lesson: an unreadable state must not render as a known answer.
    expect(/catch\s*\{[\s\S]*?setBlocked\(\{ state: 'unknown'/.test(s)).toBe(true);
  });
});
