import { APP_NAME, SITE_URL } from '@campus-ball/shared/config';
import type { Squad, SquadSearchResult } from '@campus-ball/shared/contract';
import { normalizeSquadHandle } from '@campus-ball/shared/squad';

/**
 * **Squad invite links — owner 2026-09-25, public squads only.**
 *
 * `https://…/s/{handle}` opens a squad somebody can join. The handle is the squad's `normalized_handle`,
 * which never changes when a squad is renamed, so a link sent last month still works. The web half
 * (`apps/web/src/app/s/[handle]`) serves the same path to anyone without the app; the two sides agree on
 * the prefix, not on shared code, because they ship on different lines (`main` and `release/19`).
 */
export const SQUAD_LINK_PREFIX = '/s/';

export function publicSquadUrl(handle: string): string {
  return new URL(`${SQUAD_LINK_PREFIX}${encodeURIComponent(handle)}`, SITE_URL).toString();
}

/**
 * **Only a public, active squad has a link.** A private squad is invite-only by the owner's design, and a
 * link would be a way round that; an archived squad takes no new members. Private-squad links need an
 * invite code of their own and are build 20 work.
 */
export function canShareSquadLink(squad: Pick<Squad, 'visibility' | 'isArchived'>): boolean {
  return squad.visibility === 'public' && !squad.isArchived;
}

export type SquadSharePayload = { title: string; message: string; url: string };

export function squadSharePayload(squad: Pick<Squad, 'name' | 'handle'>): SquadSharePayload {
  const url = publicSquadUrl(squad.handle);
  return { title: `Join ${squad.name}`, message: `Join ${squad.name} on ${APP_NAME}: ${url}`, url };
}

/** Apply the same normalization as squad creation and the web link resolver. */
export function linkHandle(raw: string): string {
  return normalizeSquadHandle(raw);
}

/**
 * **The whole handle, never a substring.** `searchSquads` matches names and handles by substring, so a
 * link to `fc` would otherwise open whichever public squad sorted first with "fc" anywhere in it. Only an
 * exact handle is the squad the link was made for.
 */
export function resolveSquadLink(handle: string, results: readonly SquadSearchResult[]): SquadSearchResult | null {
  const wanted = linkHandle(handle);
  return results.find((row) => row.handle === wanted) ?? null;
}
