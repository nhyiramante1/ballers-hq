export type FootballNamedPlayer = {
  displayName: string;
  nickname: string | null;
};

/** A short football-facing label, falling back safely for every existing profile. */
export function footballDisplayName(player: FootballNamedPlayer): string {
  return player.nickname?.trim() || player.displayName;
}
