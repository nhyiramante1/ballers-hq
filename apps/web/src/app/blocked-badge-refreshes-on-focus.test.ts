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
 * **Comments are stripped before anything is asserted.** The first version of this file did not do
 * that and its failure-path assertion matched prose in the hook's own docblock. It also carried a
 * corrupted `\b` that made the pattern unmatchable, so the assertion was **vacuously true** and
 * passed on the exact regression it existed to catch. Both are why `code()` exists.
 */
const HOOK = join(process.cwd(), 'apps', 'mobile', 'src', 'hooks', 'use-blocked-ids.ts');

/** Source with comments removed and whitespace flattened, so prose cannot satisfy a guard. */
const code = () =>
  readFileSync(HOOK, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, ' ');


describe('the blocked-id set refreshes on focus — CV-169', () => {
  it('drives the read from focus rather than from mount', () => {
    const source = code();

    expect(/useFocusEffect\s*\(/.test(source)).toBe(true);
    expect(/useFocusEffect\((?:(?!\)\s*;)[\s\S])*?listUserBlocks/.test(source)).toBe(true);
  });

  it('does not leave a bare mount effect as the trigger', () => {
    const source = code();

    expect(/(?<!useFocus)\buseEffect\s*\(/.test(source)).toBe(false);
  });

  it('keeps the marks it already had when a refresh fails', () => {
    const source = code();

    /**
     * **Asserted as one shape rather than by carving out the catch block.** Nothing reads
     * `.state`, so an empty set *is* "nobody is blocked" at every call site; what matters is that
     * the failure path hands the previous ids back. The parameter's name is not part of that, and
     * neither is the quote style.
     */
    expect(/=>\s*\(\{\s*state:\s*['"]unknown['"],\s*ids:\s*\w+\.ids\s*\}\)/.test(source)).toBe(true);
  });
});
