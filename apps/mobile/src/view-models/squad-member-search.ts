import type { PlayerSummary } from '@campus-ball/shared/contract';

type MemberSearchOptions = {
  /** Search a social handle only when the row also shows that handle. */
  includeSocialHandle?: boolean;
};

/**
 * The Members view searches only identity text that the matching row exposes: the name, the
 * football nickname (shown on the row since the owner asked for nickname search, 2026-10-12) and,
 * when the row shows it, the social handle.
 *
 * NFKD plus removal of combining marks makes `zoe` find `Zoë`; the fixed locale keeps casing
 * stable across native and web. A handle can be searched with or without its visible `@` prefix.
 */
export function filterSquadMembers(
  players: readonly PlayerSummary[],
  query: string,
  { includeSocialHandle = false }: MemberSearchOptions = {},
): PlayerSummary[] {
  const needle = normalizeMemberSearchText(query.trim());
  if (needle === '') return [...players];

  return players.filter((player) => {
    const fields = [player.displayName];
    if (player.nickname) fields.push(player.nickname);
    if (includeSocialHandle && player.snapHandle) {
      fields.push(player.snapHandle, `@${player.snapHandle}`);
    }
    return fields.some((field) => normalizeMemberSearchText(field).includes(needle));
  });
}

function normalizeMemberSearchText(value: string): string {
  return value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLocaleLowerCase('en-US');
}
