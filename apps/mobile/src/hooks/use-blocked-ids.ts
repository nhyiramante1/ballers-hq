import { useEffect, useState } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';

/**
 * `'unknown'` until the read resolves, and it stays `'unknown'` if the read fails — CV-165.
 *
 * **Deliberately not a bare `Set`.** The profile screen learned this the expensive way: an
 * unreadable block state that defaults to "not blocked" is not a safe default, it is a confident
 * wrong answer. Here the consequence is milder than the no-op Block button that lesson came from
 * — an absent mark, not a broken control — but the shape should be the same one, so a caller has
 * to look at `state` to distinguish *"nobody is blocked"* from *"we could not find out"*.
 */
export type BlockedIds =
  | { state: 'unknown'; ids: ReadonlySet<string> }
  | { state: 'ready'; ids: ReadonlySet<string> };

const NONE: ReadonlySet<string> = new Set();

/**
 * The ids the viewer has blocked, for marking them wherever they are listed — CV-165.
 *
 * **`listUserBlocks` is what makes the badge one-directional, and that is not a coincidence.**
 * The endpoint returns rows where the caller is the *blocker*, so there is no shape of client bug
 * that can show somebody a mark for a block pointing at them. The rule — *a blocked person is
 * never told* — is enforced by which data exists here rather than by a filter a later change
 * could invert. The server's list query holds the matching half: it still hides anybody who
 * blocked the viewer, so those people never reach a row that could be marked at all.
 *
 * **Read per screen rather than through a provider.** The block set changes only when this viewer
 * blocks or unblocks someone, which happens on the profile screen and returns here through the
 * normal remount. A shared cache would need invalidating from that screen, and a stale cache
 * would mark the wrong people.
 */
export function useBlockedIds(): BlockedIds {
  const api = useMatchApi();
  const [blocked, setBlocked] = useState<BlockedIds>({ state: 'unknown', ids: NONE });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const blocks = await api.listUserBlocks();
        if (!cancelled) {
          setBlocked({ state: 'ready', ids: new Set(blocks.map((block) => block.blockedUserId)) });
        }
      } catch {
        // Left `'unknown'`: a list that quietly drops its marks is better than one that asserts
        // nobody is blocked because a request failed.
        if (!cancelled) setBlocked({ state: 'unknown', ids: NONE });
      }
    })();
    return () => { cancelled = true; };
  }, [api]);

  return blocked;
}
