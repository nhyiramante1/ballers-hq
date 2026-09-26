import type { SquadSearchResult } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { canShareSquadLink, linkHandle, publicSquadUrl, resolveSquadLink, squadSharePayload } from './share-squad';

const row = (handle: string, name = handle): SquadSearchResult =>
  ({ id: `id-${handle}`, name, handle, crest: null, memberCount: 3 }) as SquadSearchResult;

describe('squad invite links', () => {
  it('points at /s/{handle} on the public site', () => {
    expect(publicSquadUrl('mandem-fc')).toMatch(/^https:\/\/[^/]+\/s\/mandem-fc$/);
  });

  it('is offered only for a public squad that is still active', () => {
    // Private squads are invite-only by design; a link would be a way round that. Archived squads take nobody.
    expect(canShareSquadLink({ visibility: 'public', isArchived: false })).toBe(true);
    expect(canShareSquadLink({ visibility: 'private', isArchived: false })).toBe(false);
    expect(canShareSquadLink({ visibility: 'public', isArchived: true })).toBe(false);
  });

  it('opens the squad whose handle is exactly the link, never one that merely contains it', () => {
    // searchSquads matches by substring: a link to "fc" must not open "mandem-fc".
    const results = [row('mandem-fc', 'Mandem FC'), row('fc', 'FC')];
    expect(resolveSquadLink('fc', results)?.name).toBe('FC');
    expect(resolveSquadLink('fc', [row('mandem-fc')])).toBeNull();
  });

  it('reads a handle however it arrived — case, padding, spaces and punctuation', () => {
    expect(linkHandle('  Mandem-FC ')).toBe('mandem-fc');
    expect(resolveSquadLink('MANDEM-FC', [row('mandem-fc')])?.handle).toBe('mandem-fc');
    expect(linkHandle(' Link United! ')).toBe('link-united');
    expect(resolveSquadLink('Link United!', [row('link-united')])?.handle).toBe('link-united');
  });

  it('shares a message that carries the link itself', () => {
    const payload = squadSharePayload({ name: 'Mandem FC', handle: 'mandem-fc' });
    expect(payload.message).toContain('Mandem FC');
    expect(payload.message).toContain(payload.url);
    expect(payload.url).toBe(publicSquadUrl('mandem-fc'));
  });
});
