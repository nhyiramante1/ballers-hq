import {
  MODERATION_REPORT_CATEGORY,
  type CreateModerationReportInput,
} from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';

type Category = CreateModerationReportInput['category'];

const categoryLabels: Record<Category, string> = {
  abusive_content: 'Abusive name or content',
  harassment: 'Harassment',
  impersonation: 'Impersonation',
  spam: 'Spam',
  other: 'Something else',
};

export default function ReportScreen() {
  const params = useLocalSearchParams<{
    targetType?: string;
    targetId?: string;
    label?: string;
  }>();
  const api = useMatchApi();
  const theme = useTheme();
  const [category, setCategory] = useState<Category | null>(null);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const validTarget = useMemo(
    () => (params.targetType === 'user' || params.targetType === 'squad' || params.targetType === 'match') && Boolean(params.targetId),
    [params.targetId, params.targetType],
  );

  async function submit() {
    if (!validTarget || !category || !params.targetId) {
      setError('Choose a reason before sending your report.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.createModerationReport({
        targetType: params.targetType as 'user' | 'squad' | 'match',
        targetId: params.targetId,
        category,
        details: details.trim() || null,
      });
      Alert.alert('Report sent', 'Thanks. The report is ready for review.', [
        { text: 'Done', onPress: () => router.back() },
      ]);
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not send the report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen presentedAsModal>
      <BackButton />
      <ThemedText type="caption" themeColor="primary">SAFETY</ThemedText>
      <ThemedText type="title">Report {params.label || 'content'}</ThemedText>
      <ThemedText themeColor="textSecondary">What should we review?</ThemedText>

      <View style={styles.categories}>
        {MODERATION_REPORT_CATEGORY.map((value) => {
          const selected = category === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setCategory(value)}
              style={({ pressed }) => [
                styles.category,
                {
                  borderColor: selected ? theme.primary : theme.border,
                  backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor={selected ? 'primary' : 'text'}>
                {categoryLabels[value]}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="smallBold">Details (optional)</ThemedText>
      <TextInput
        accessibilityLabel="Report details"
        multiline
        maxLength={500}
        value={details}
        onChangeText={setDetails}
        placeholder="Add anything that will help us review this."
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.details,
          { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
        ]}
      />
      <ThemedText type="small" themeColor="textSecondary">{details.length}/500</ThemedText>
      {error && <ThemedText type="small" themeColor="warning">{error}</ThemedText>}
      <ActionButton
        label={submitting ? 'Sending…' : 'Send report'}
        disabled={submitting || !category || !validTarget}
        onPress={() => { void submit(); }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  categories: { gap: Spacing.one },
  category: {
    minHeight: 48,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
  details: {
    minHeight: 112,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.compact,
    textAlignVertical: 'top',
  },
  pressed: { opacity: 0.72 },
});
