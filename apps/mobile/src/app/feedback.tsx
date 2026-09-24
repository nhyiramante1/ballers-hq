import { APP_NAME } from '@campus-ball/shared/config';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { appRelease } from '@/lib/app-release';
import {
  canSendFeedback,
  feedbackBody,
  feedbackPlaceholder,
  feedbackRemaining,
  FEEDBACK_MAX,
  type FeedbackKind,
} from '@/view-models/feedback-form';
import { loadFailureMessage } from '@/view-models/load-failure';

/**
 * **Telling whoever builds this that something is wrong — owner, 2026-09-23.**
 *
 * *"the app is fresh and there may just be things I don't notice in testing."* So the path from
 * noticing to reporting is one screen: which of the two it is, what happened, send.
 *
 * **It says what travels with the message** rather than attaching it silently. The version and the
 * platform are what make a bug findable, and the alternative to sending them is asking for them
 * afterwards — but a person is entitled to know their name is on it before they press Send.
 *
 * **No ticket number and no promised reply.** The app has no support desk and should not imply one;
 * an invented reference number is a promise nothing here can keep.
 */
export default function FeedbackScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [kind, setKind] = useState<FeedbackKind>('broken');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const release = appRelease();
  const remaining = feedbackRemaining(text);

  async function send() {
    if (!canSendFeedback(text, sending)) return;
    setSending(true);
    setError(null);
    try {
      await api.submitFeedback({
        text: feedbackBody(kind, text),
        appVersion: release.appVersion,
        platform: release.platform,
      });
      setSent(true);
    } catch (cause) {
      setError(cause);
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        <ThemedText type="caption" themeColor="primary">SENT</ThemedText>
        <ThemedText type="title">Thank you</ThemedText>
        <ThemedText themeColor="textSecondary">
          {`It is with the person who builds ${APP_NAME}. There is no reply to wait for — if it is a fault, it gets fixed.`}
        </ThemedText>
        <ActionButton label="Send something else" tone="secondary" onPress={() => { setText(''); setSent(false); }} />
        <ActionButton label="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen pinnedHeader={<BackButton />}>
      <ThemedText type="caption" themeColor="primary">REPORT A BUG OR ASK FOR SOMETHING</ThemedText>
      <ThemedText type="title">Tell us what happened</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {`${APP_NAME} is new. If something looked wrong, broke, or is missing, this is the quickest way to say so.`}
      </ThemedText>

      <View accessibilityRole="radiogroup" style={styles.kinds}>
        {([['broken', 'Something is broken'], ['idea', 'An idea']] as const).map(([value, label]) => {
          const selected = kind === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setKind(value)}
              style={[styles.kind, {
                borderColor: selected ? theme.primary : theme.border,
                backgroundColor: selected ? `${theme.primary}26` : 'transparent',
              }]}>
              <ThemedText type="smallBold" style={{ color: selected ? theme.primary : theme.text }}>{label}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        accessibilityLabel="What happened"
        multiline
        value={text}
        onChangeText={setText}
        editable={!sending}
        maxLength={FEEDBACK_MAX}
        placeholder={feedbackPlaceholder(kind)}
        placeholderTextColor={theme.textSecondary}
        style={[styles.body, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      />

      <View style={styles.meta}>
        <ThemedText type="caption" themeColor="textSecondary">
          {`SENT WITH IT · YOUR NAME · ${release.appVersion.toUpperCase()} · ${release.platform.toUpperCase()}`}
        </ThemedText>
        {remaining !== null && (
          <ThemedText type="caption" themeColor={remaining <= 0 ? 'warning' : 'textSecondary'}>{`${remaining} LEFT`}</ThemedText>
        )}
      </View>

      {error !== null && (
        <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not send that. Try again.')}</ThemedText>
      )}

      <ActionButton
        label={sending ? 'Sending…' : 'Send'}
        disabled={!canSendFeedback(text, sending)}
        onPress={() => { void send(); }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  kinds: { flexDirection: 'row', gap: Spacing.two },
  kind: {
    flexGrow: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
  },
  body: {
    minHeight: 160,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.compact,
    fontSize: 15,
    lineHeight: 21,
    textAlignVertical: 'top',
  },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
