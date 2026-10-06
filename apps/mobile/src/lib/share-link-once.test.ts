/**
 * **A copied share pastes one link — owner, 2026-10-05.** Copying from the iOS share sheet after
 * "Share link" on the Invite screen pasted the squad link twice: the link was in the message and was also
 * passed as `url`, and iOS copies every item it is given. The message carries the link exactly once, and
 * no `Share.share` call in the app passes a separate `url`.
 */
import { describe, expect, it } from 'vitest';

import type { MatchSummary } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';

import { buildSharePayload } from './share-match';
import { squadSharePayload } from './share-squad';

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe('share sheets carry the link once', () => {
  it('the squad message contains its link exactly once', () => {
    const payload = squadSharePayload({ name: 'Mandem FC', handle: 'mandem-fc' });
    expect(occurrences(payload.message, payload.url)).toBe(1);
  });

  it('the match message contains its link exactly once', async () => {
    const [match] = (await createMockApi().listMatches()) as MatchSummary[];
    if (!match) throw new Error('the mock needs a match');
    const payload = buildSharePayload(match);
    expect(occurrences(payload.message, payload.publicUrl)).toBe(1);
  });

});
