/** Reserve ink room inside native Text before fitting a heavy monospaced score. */
export const DAY_RATING_INK_INSET = 8;
export const DAY_RATING_TRACKING = 0.5;

export function dayRatingFontSize(columnWidth: number, characters: number, fontScale = 1): number {
  const scale = Math.max(1, fontScale), count = Math.max(1, characters);
  // 0.67em safely covers the advances of the system mono faces, including their bold ink.
  const available = Math.max(1, columnWidth - DAY_RATING_INK_INSET * 2 - DAY_RATING_TRACKING * count * scale);
  return Math.max(1, Math.min(64, Math.floor(available / (0.67 * count * scale))));
}
