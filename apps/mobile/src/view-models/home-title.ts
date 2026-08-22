import type { PlayerSummary } from '@campus-ball/shared/contract';
import { footballDisplayName } from '@campus-ball/shared/player-name';

export function homeTitle(viewer: Pick<PlayerSummary, 'displayName' | 'nickname'> | null): string {
  return viewer ? footballDisplayName(viewer) : 'Home';
}
