import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { executeTeamOfTheGameShare } from '@/lib/share-team-of-the-game';
import { shareRevealImage } from '@/lib/share-reveal-image';
import { clientBuildHeaders } from '@/lib/client-build';

export function ShareTeamOfTheGameButton({ slug }: { slug: string }) {
  const { mode } = useThemePreference();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  async function share() {
    setPending(true); setMessage('');
    const shareLink = async (url: string) => { await Share.share({ message: url }); };
    try {
      const result = await executeTeamOfTheGameShare(slug, mode, Platform.OS === 'web' ? {
        kind: 'web', shareLink,
        load: async url => { const response = await fetch(url); if (!response.ok) throw new Error('Image not available'); return response.blob(); },
        shareFile: async blob => { await shareRevealImage(blob, 'team-of-the-game'); },
      } : Platform.OS === 'ios' ? {
        kind: 'ios', shareLink,
        download: async (url, filename) => {
          const { File, Paths } = await import('expo-file-system');
          return (await File.downloadFileAsync(url, new File(Paths.cache, filename), { idempotent: true, headers: clientBuildHeaders(undefined, Platform.OS) })).uri;
        },
        shareFile: async uri => { await Share.share({ url: uri }); },
      } : { kind: 'link', shareLink });
      if (result === 'link') setMessage('Shared the match link. The image is not available yet.');
      if (result === 'image-link') setMessage('Shared the Team of the Game image link.');
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setMessage('Could not share Team of the Game. Try again.');
    } finally { setPending(false); }
  }
  return <View>
    <ActionButton label={pending ? 'Preparing image...' : 'Share Team of the Game'} tone="secondary" disabled={pending}
      icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} onPress={() => { void share(); }} />
    {message ? <ThemedText type="small" themeColor="textSecondary">{message}</ThemedText> : null}
  </View>;
}
