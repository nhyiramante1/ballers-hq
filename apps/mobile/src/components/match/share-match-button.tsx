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
          // Message only, link inside it once: a separate `url` made iOS Copy paste the link twice.
          await Share.share({ title: payload.title, message: payload.message });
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
      {/*
        CV-101c. The share glyph belongs on every share button, and this is the single share
        component — every caller inherits it. Passed as a mapping rather than a component so the
        button controls sizing and tint; icon is inside the existing padding, per ActionButton.
      */}
      <ActionButton
        label={pending ? 'Opening share…' : 'Share match'}
        tone="secondary"
        icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
        disabled={pending}
        onPress={share}
      />
      {fallbackUrl ? <ThemedText selectable themeColor="textSecondary">Share unavailable. Copy this link: {fallbackUrl}</ThemedText> : null}
    </>
  );
}
