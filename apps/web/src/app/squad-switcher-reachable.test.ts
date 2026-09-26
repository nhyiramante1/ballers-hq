import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * **The one-squad switcher rule must be invoked — CV-95.**
 *
 * CV-183 replaced the check-in composition guard that previously shared its file with this
 * unrelated assertion. This remains a source guard until CV-183b names a render conversion for
 * these two squad surfaces; moving it preserves its lane and behavior without widening this slice.
 */
/*
 * **The Squad tab left this list on 2026-09-25, on purpose.** Its card now always renders, because at
 * one squad it leads to joining or starting another (`joinOrStart`) instead of offering a switch with
 * nothing to switch to — so it is no longer the stranded control CV-79 hid. That behaviour is proved
 * by rendering, in `apps/mobile/src/screen-tests/squad-tab-actions.test.tsx`. Manage keeps the rule.
 */
const VIEWING_SURFACES = [
  join(process.cwd(), 'apps', 'mobile', 'src', 'app', 'squad', 'manage.tsx'),
];

describe('the squad-viewing surfaces hide a one-option switcher', () => {
  it.each(VIEWING_SURFACES)('%s gates SquadSelector on showsSquadSwitcher', (file) => {
    const source = readFileSync(file, 'utf8');

    expect(source).toContain('showsSquadSwitcher');
    const gatesInline = /showsSquadSwitcher\(mine\)\s*&&/.test(source);
    const binding = source.match(/const\s+(\w+)\s*=\s*showsSquadSwitcher\(mine\)\s*;/);
    const gatesViaBinding = binding !== null && source.includes(`{${binding[1]} &&`);

    expect(gatesInline || gatesViaBinding).toBe(true);
  });
});

/**
 * **Invite opens its own screen — owner 2026-09-25.** A static render cannot see where a tap goes, so
 * this stays a source check: the Squad tab's Invite must not route back into Manage, which is the
 * "two doors to one room" the owner asked to be rid of.
 */
describe('the Squad tab invites on its own screen', () => {
  it('routes Invite to /squad/invite, not to Manage', () => {
    const source = readFileSync(join(process.cwd(), 'apps', 'mobile', 'src', 'app', '(tabs)', 'squad.tsx'), 'utf8');

    expect(source).toContain("router.push('/squad/invite'");
    expect(source).not.toContain('invite=1');
  });
});
