import type { MatchSummary } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { Share } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { buildSharePayload, executeShare } from '@/lib/share-match';

export function ShareMatchButton({ match }: { match: MatchSummary }) {
  const [pending, setPending] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  async function share() {
    setPending(true);
    setFallbackUrl(null);
    try {
      await executeShare(match, {
        shareText: async (payload) => {
          await Share.share({ title: payload.title, message: payload.message, url: payload.publicUrl });
        },
      });
    } catch {
      setFallbackUrl(buildSharePayload(match).publicUrl);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <ActionButton label={pending ? 'Opening share…' : 'Share match'} tone="secondary" disabled={pending} onPress={share} />
      {fallbackUrl ? <ThemedText selectable themeColor="textSecondary">Share unavailable. Copy this link: {fallbackUrl}</ThemedText> : null}
    </>
  );
}
