import { SITE_URL } from '@campus-ball/shared/config';
import { publicMatchUrl } from '@campus-ball/shared/linking';

export function podiumCardUrl(slug: string, theme: 'dark' | 'light', version: string): string {
  const url = new URL(`/api/og/match/${encodeURIComponent(slug)}/podium`, SITE_URL);
  url.searchParams.set('theme', theme);
  url.searchParams.set('v', version);
  return url.toString();
}

export type PodiumShareAdapter = {
  shareLink: (url: string) => Promise<void>;
} & ({
  kind: 'ios';
  download: (url: string, filename: string) => Promise<string>;
  shareFile: (uri: string) => Promise<void>;
} | {
  kind: 'web';
  load: (url: string) => Promise<Blob>;
  shareFile: (blob: Blob) => Promise<void>;
} | { kind: 'link' });

export async function executePodiumShare(
  slug: string,
  theme: 'dark' | 'light',
  version: string | null | undefined,
  adapter: PodiumShareAdapter,
): Promise<'image' | 'link'> {
  if (!version || adapter.kind === 'link') {
    await adapter.shareLink(publicMatchUrl(slug));
    return 'link';
  }
  const url = podiumCardUrl(slug, theme, version);
  if (adapter.kind === 'ios') {
    let uri: string;
    try {
      uri = await adapter.download(url, `ballers-podium-${version}.png`);
    } catch {
      await adapter.shareLink(publicMatchUrl(slug));
      return 'link';
    }
    await adapter.shareFile(uri);
  } else {
    let blob: Blob;
    try {
      blob = await adapter.load(url);
    } catch {
      await adapter.shareLink(publicMatchUrl(slug));
      return 'link';
    }
    await adapter.shareFile(blob);
  }
  return 'image';
}
