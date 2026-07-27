import { REPORT_REASONS, type ReportKind, type ReportReason } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect, type ChipOption } from '@/components/form/chip-select';
import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useCreateReport } from '@/lib/use-reports';

const MAX_DETAILS_LENGTH = 1000;

const REASON_OPTIONS: ChipOption[] = REPORT_REASONS.map((r) => ({ slug: r.slug, label: r.label }));

const KIND_COPY: Record<ReportKind, string> = {
  user: 'Report this account',
  feed_item: 'Report this post',
  comment: 'Report this comment',
};

/**
 * One shared report form for all three report kinds — kind and targetId
 * arrive as route params from wherever the report was initiated
 * (FeedItemHeader, CommentRow, or the profile screen), not three separate
 * screens. Submitting only ever creates a report row (see create_report's
 * own migration comment) — it never hides or removes anything here;
 * blocking is a fully separate action reached elsewhere.
 */
export default function ReportScreen() {
  const { kind, targetId } = useLocalSearchParams<{ kind: ReportKind; targetId: string }>();
  const { createReport } = useCreateReport();

  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isShowingSuccess, showSuccess } = usePublishSuccess();
  const { isOnline } = useNetworkStatus();

  async function handleSubmit() {
    if (!kind || !targetId || !reason || isSubmitting) return;
    setError(null);
    if (!isOnline) {
      setError("You're offline. Connect to the internet to submit this report.");
      return;
    }
    setIsSubmitting(true);
    const result = await createReport({ kind, targetId, reason: reason as ReportReason, details });
    setIsSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await showSuccess();
    router.back();
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Report submitted!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            {kind ? KIND_COPY[kind] : 'Report'}. We review reports and take action based on our Community
            Guidelines.
          </ThemedText>

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Reason
          </ThemedText>
          <ChipSelect options={REASON_OPTIONS} value={reason} onChange={setReason} />

          <TextField
            label="Anything else? (optional)"
            value={details}
            onChangeText={setDetails}
            placeholder="Add any details that might help..."
            multiline
            numberOfLines={4}
            maxLength={MAX_DETAILS_LENGTH}
          />

          {error ? (
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          ) : null}

          {!isOnline ? <OfflineNotice message="You're offline. Connect to the internet to submit this report." /> : null}

          <PrimaryButton
            label="Submit report"
            onPress={handleSubmit}
            isLoading={isSubmitting}
            disabled={!reason || !isOnline}
          />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  subtitle: {
    marginBottom: Spacing.four,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  errorText: {
    color: Colors.dark.error,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
  },
});
