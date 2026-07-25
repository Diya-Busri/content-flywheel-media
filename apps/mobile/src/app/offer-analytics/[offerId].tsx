import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@feedforward/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { computeClickThroughRate, useOfferAnalytics } from '@/lib/use-offer-analytics';

const OFFERS_ENABLED = isFeatureEnabled('offers_v1');

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

function formatCtr(ctr: number | null): string {
  if (ctr === null) return '—';
  return `${(ctr * 100).toFixed(1)}%`;
}

/**
 * Task 14.7/14.8 — one offer's own author-only analytics: raw impressions/
 * clicks/saved_count/hidden_count (get_offer_analytics, 20260730160000),
 * plus a client-computed CTR (the approved architecture: no stored ctr).
 * get_offer_analytics itself enforces the author-only check and generic
 * not-found-vs-not-author exception — this screen renders whatever it
 * returns and surfaces any RPC error as-is via useOfferAnalytics.
 */
export default function OfferAnalyticsScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const theme = useTheme();
  const { analytics, isLoading, error, refresh } = useOfferAnalytics(offerId);

  useEffect(() => {
    if (!OFFERS_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!OFFERS_ENABLED) {
    return null;
  }

  const ctr = analytics ? computeClickThroughRate(analytics) : null;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error}
            </ThemedText>
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {analytics ? (
              <ThemedText type="small" themeColor="textSecondary">
                Since {formatDate(analytics.period_start)}
              </ThemedText>
            ) : null}

            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { borderColor: theme.border }]}>
                <ThemedText type="title">{analytics?.impressions ?? 0}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Impressions
                </ThemedText>
              </View>
              <View style={[styles.statCard, { borderColor: theme.border }]}>
                <ThemedText type="title">{analytics?.clicks ?? 0}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Clicks
                </ThemedText>
              </View>
              <View style={[styles.statCard, { borderColor: theme.border }]}>
                <ThemedText type="title">{formatCtr(ctr)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Click-through rate
                </ThemedText>
              </View>
              <View style={[styles.statCard, { borderColor: theme.border }]}>
                <ThemedText type="title">{analytics?.saved_count ?? 0}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Saved
                </ThemedText>
              </View>
              <View style={[styles.statCard, { borderColor: theme.border }]}>
                <ThemedText type="title">{analytics?.hidden_count ?? 0}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Hidden
                </ThemedText>
              </View>
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.four,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  statCard: {
    flexBasis: '45%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    gap: 2,
  },
});
