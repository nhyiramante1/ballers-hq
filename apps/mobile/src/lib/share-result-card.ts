import { SITE_URL } from '@campus-ball/shared/config';
import { routes } from '@campus-ball/shared/contract';

export type ResultCardFormat = 'feed' | 'story';
export type ResultCardTheme = 'dark' | 'light';

export function resultCardUrl(
  slug: string,
  format: ResultCardFormat = 'feed',
  theme: ResultCardTheme = 'dark',
  version?: string | null,
): string {
  const url = new URL(routes.ogCard(slug), SITE_URL);
  url.searchParams.set('format', format);
  url.searchParams.set('theme', theme);
  if (version) url.searchParams.set('v', version);
  return url.toString();
}

export type ResultCardShareAdapter = {
  kind: 'ios' | 'web';
  downloadNative?: (url: string, filename: string) => Promise<string>;
  shareNativeFile?: (uri: string) => Promise<void>;
  loadWebFile?: (url: string, filename: string) => Promise<File>;
  shareWebFile?: (file: File) => Promise<boolean>;
  downloadWebFile?: (file: File) => void;
};

export async function executeResultCardShare(
  slug: string,
  adapter: ResultCardShareAdapter,
  theme: ResultCardTheme = 'dark',
  version?: string | null,
): Promise<'native-file' | 'web-file' | 'web-download'> {
  const filename = `ballers-hq-${slug}-result.png`;
  const url = resultCardUrl(slug, 'feed', theme, version);

  if (adapter.kind === 'ios') {
    if (!adapter.downloadNative || !adapter.shareNativeFile) {
      throw new Error('Native result-card sharing is unavailable');
    }
    const uri = await adapter.downloadNative(url, filename);
    await adapter.shareNativeFile(uri);
    return 'native-file';
  }

  if (!adapter.loadWebFile || !adapter.downloadWebFile) {
    throw new Error('Web result-card sharing is unavailable');
  }
  const file = await adapter.loadWebFile(url, filename);
  if (adapter.shareWebFile && await adapter.shareWebFile(file)) return 'web-file';
  adapter.downloadWebFile(file);
  return 'web-download';
}
