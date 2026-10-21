import { SITE_URL } from '@campus-ball/shared/config';
import { publicMatchUrl } from '@campus-ball/shared/linking';
import type { PodiumShareAdapter } from './share-podium';

/** No fetch until Share is tapped. The server redirects to its anonymous content version. */
export function teamOfTheGameUrl(slug: string, theme: 'light' | 'dark') {
  const url = new URL(`/api/og/match/${encodeURIComponent(slug)}/team-of-the-game`, SITE_URL);
  url.searchParams.set('theme', theme);
  return url.toString();
}

export async function executeTeamOfTheGameShare(slug: string, theme: 'light' | 'dark', adapter: PodiumShareAdapter): Promise<'image' | 'image-link' | 'link'> {
  const url = teamOfTheGameUrl(slug, theme);
  if (adapter.kind === 'link') { await adapter.shareLink(url); return 'image-link'; }
  if (adapter.kind === 'ios') {
    let uri: string;
    try { uri = await adapter.download(url, 'ballers-team-of-the-game.png'); }
    catch { await adapter.shareLink(publicMatchUrl(slug)); return 'link'; }
    await adapter.shareFile(uri);
  } else {
    let blob: Blob;
    try { blob = await adapter.load(url); }
    catch { await adapter.shareLink(publicMatchUrl(slug)); return 'link'; }
    await adapter.shareFile(blob);
  }
  return 'image';
}
