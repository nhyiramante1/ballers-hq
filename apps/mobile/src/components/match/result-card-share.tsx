import type { MatchDetail } from '@campus-ball/shared/contract';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { executeResultCardShare, resultCardUrl } from '@/lib/share-result-card';
import { publicMatchUrl } from '@campus-ball/shared/linking';
import { useTheme } from '@/hooks/use-theme';
import { clientBuildHeaders } from '@/lib/client-build';

function saveWebFile(file: File): void {
  const href = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = file.name;
  anchor.click();
  URL.revokeObjectURL(href);
}

export function ResultCardPoster({
  slug,
  style,
  version,
}: {
  slug: string;
  style?: object | object[];
  /** Changes when the card would; part of the image URL so a cached old card is never shown. */
  version?: string;
}) {
  const { mode } = useThemePreference();
  const theme = useTheme();
  return (
    <Image
      accessibilityLabel="Shareable match result poster"
      source={{ uri: resultCardUrl(slug, 'feed', mode, version),
        ...(Platform.OS === 'web' ? {} : { headers: clientBuildHeaders(undefined, Platform.OS) }) }}
      contentFit="contain"
      // Only server-fingerprinted URLs are safe to persist. Older servers keep the fresh fallback.
      cachePolicy={version ? "memory-disk" : "none"}
      recyclingKey={resultCardUrl(slug, 'feed', mode, version)}
      style={[styles.poster, { backgroundColor: theme.backgroundElement }, style]}
    />
  );
}

export function ShareResultButton({ slug, ratingsOpen = false, version }: { slug: string; ratingsOpen?: boolean; version?: string | null }) {
  const { mode } = useThemePreference();
  // The image travels with one line of text and the match link, so the group chat can tap through
  // to rate (owner, 2026-10-14). The image is a file, the link is in the text: one link, not two.
  const caption = ratingsOpen
    ? `Ratings are open. Rate your teammates: ${publicMatchUrl(slug)}`
    : `See the match: ${publicMatchUrl(slug)}`;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imageUrl = resultCardUrl(slug, 'feed', mode, version);

  async function share() {
    setPending(true);
    setError(null);
    try {
      if (Platform.OS === 'web') {
        await executeResultCardShare(slug, {
          kind: 'web',
          loadWebFile: async (url, filename) => {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Could not download the result card');
            return new File([await response.blob()], filename, { type: 'image/png' });
          },
          shareWebFile: async (file) => {
            if (!navigator.canShare?.({ files: [file] })) return false;
            await navigator.share({ files: [file], title: 'Ballers HQ match result', text: caption });
            return true;
          },
          downloadWebFile: saveWebFile,
        }, mode, version);
      } else if (Platform.OS === 'ios') {
        await executeResultCardShare(slug, {
          kind: 'ios',
          downloadNative: async (url, filename) => {
            const { File: ExpoFile, Paths } = await import('expo-file-system');
            const destination = new ExpoFile(Paths.cache, filename);
            return (await ExpoFile.downloadFileAsync(url, destination, { idempotent: true, headers: clientBuildHeaders(undefined, Platform.OS) })).uri;
          },
          shareNativeFile: async (uri) => {
            // The image alone (owner, 2026-10-14): Snapchat's share sheet opened blank when the image
            // came with a line of text. The link travels with "Share rating link" instead.
            await Share.share({ title: 'Ballers HQ match result', url: uri });
          },
        }, mode, version);
      } else {
        await Share.share({ title: 'Ballers HQ match result', message: imageUrl });
      }
    } catch {
      setError('Could not share the result card. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.stack}>
      <ActionButton
        label={pending ? 'Preparing image…' : 'Share result'}
        icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
        disabled={pending}
        onPress={() => { void share(); }}
      />
      <ActionButton
        label={ratingsOpen ? 'Share rating link' : 'Share match link'}
        tone="secondary"
        onPress={() => { void Share.share({ message: caption }).catch(() => undefined); }}
      />
      {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}
    </View>
  );
}

export function ResultCardShare({ match }: { match: MatchDetail }) {
  return (
    <View style={styles.stack}>
      <ResultCardPoster slug={match.slug} version={match.resultCardVersion ?? undefined} />
      <ShareResultButton slug={match.slug} ratingsOpen={match.status === 'completed'} version={match.resultCardVersion} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two },
  poster: { width: '100%', aspectRatio: 1080 / 1120, borderRadius: Radius.lg },
});
