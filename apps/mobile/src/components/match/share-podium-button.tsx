import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { executePodiumShare } from '@/lib/share-podium';
import { shareRevealImage } from '@/lib/share-reveal-image';
import { Spacing } from '@/constants/theme';
import { clientBuildHeaders } from '@/lib/client-build';

export function SharePodiumButton({ slug, version }: { slug: string; version?: string | null }) {
  const { mode } = useThemePreference();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function share() {
    setPending(true);
    setMessage('');
    const shareLink = async (url: string) => { await Share.share({ message: url }); };
    try {
      const result = await executePodiumShare(slug, mode, version, Platform.OS === 'ios' ? {
        kind: 'ios',
        shareLink,
        download: async (url, filename) => {
          const { File, Paths } = await import('expo-file-system');
          const destination = new File(Paths.cache, filename);
          return (await File.downloadFileAsync(url, destination, { idempotent: true, headers: clientBuildHeaders(undefined, Platform.OS) })).uri;
        },
        shareFile: async uri => { await Share.share({ url: uri }); },
      } : Platform.OS === 'web' ? {
        kind: 'web',
        shareLink,
        load: async url => {
          const response = await fetch(url);
          if (!response.ok) throw new Error('The podium image is not available yet');
          return response.blob();
        },
        shareFile: async blob => { await shareRevealImage(blob, 'podium'); },
      } : { kind: 'link', shareLink });
      if (result === 'link') setMessage('Shared the match link. The podium image is not available to share yet.');
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setMessage('Could not share the podium. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={{ gap: Spacing.one }}>
      <ActionButton
        label={pending ? 'Preparing image…' : version && Platform.OS !== 'android' ? 'Share podium' : 'Share match link'}
        icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
        disabled={pending}
        onPress={() => { void share(); }}
      />
      {message ? <ThemedText type="small" themeColor="textSecondary">{message}</ThemedText> : null}
    </View>
  );
}
