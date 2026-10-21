import { radii, spacing, typography } from '@campus-ball/shared/theme';
import type { TeamColour } from '@campus-ball/shared/contract';

/** Phone-layout units from Section, TeamOfTheGame, LineupMarkerContent and PlayerJersey.
 * The mobile parity test checks these against the actual components, not a second fixture. */
export const GAME_TEAM_PHONE = {
  width: 393, outerPadding: spacing.lg, cardPadding: spacing.lg, border: 1,
  cardRadius: radii.lg, pitchRadius: radii.md, gap: spacing.sm,
  title: typography.section, titleLine: 30, small: 14, smallLine: 20,
  markerFactor: 1.12,
  marker: { width: 72, height: 50 },
  shirt: { left: 17, top: 1, width: 38, height: 33, artWidth: 120, artHeight: 131 },
  number: { font: 13, line: 16, top: 9.5 },
  position: { left: 8, top: 27, width: 30, font: 7, fallbackFont: 6, line: 10 },
  score: { right: 14, top: 27, width: 18, font: 8, line: 10, shadow: 2 },
  name: { left: 1, top: 36, width: 70, font: 10, line: 12, shadow: 3 },
  form: { right: 2, top: 27, width: 10, line: 11, up: '#2ee66b', down: '#ff3b3b' },
} as const;

export const GAME_TEAM_NUMBER_INK: Record<TeamColour, string> = {
  green: '#12331e', white: '#12331e', blue: '#0b2748', red: '#451310', yellow: '#3f3300', black: '#ffffff',
};

export function compactPosterName(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? 'Player';
  return `${parts[0]} ${parts.at(-1)!.slice(0, 1).toUpperCase()}.`;
}

export function gameTeamPosterSize() {
  const phone = GAME_TEAM_PHONE;
  const width = 1080, scale = width / phone.width;
  const phonePitchWidth = phone.width - 2 * (phone.outerPadding + phone.cardPadding + phone.border);
  // Owner's latest decision: the anonymous poster always uses the full-size full pitch.
  const phonePitchHeight = phonePitchWidth / 0.7;
  const phoneHeaderHeight = phone.titleLine + 3 * phone.smallLine + 4 * phone.gap;
  return { width, height: Math.ceil((phonePitchHeight + phoneHeaderHeight + 2 * (phone.outerPadding + phone.cardPadding + phone.border)) * scale),
    scale, pitchTop: (phone.outerPadding + phone.border + phone.cardPadding + phoneHeaderHeight) * scale,
    pitchWidth: phonePitchWidth * scale, pitchHeight: phonePitchHeight * scale };
}
