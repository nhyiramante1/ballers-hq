import type { MatchDetail } from '@campus-ball/shared';

export function lineupEditorLabel(lineup: MatchDetail['lineup']): string {
  if (lineup.generatedAt === null) return 'MANUAL LINEUP';
  return lineup.generated ? 'EDIT AUTO LINEUP' : 'EDIT MANUAL LINEUP';
}
