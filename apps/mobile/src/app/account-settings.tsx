import { Ionicons } from '@expo/vector-icons';
import { LEGAL_VERSIONS } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { useGoals } from '@/lib/goal-context';

export default function AccountSettingsScreen() {
  const theme = useTheme();
  const {
    session,
    phone,
    phoneVerifiedAt,
    latestLegalConsent,
    marketingPreference,
    updateMarketingPreference,
    signOut,
  } = useAuth();
  const { contentAnalysisConsent, updateContentAnalysisConsent } = useGoals();

  const [isSavingMarketing, setIsSavingMarketing] = useState(false);
  const [marketingError, setMarketingError] = useState<string | null>(null);
  const [marketingSaved, setMarketingSaved] = useState(false);

  const [isSavingContentAnalysis, setIsSavingContentAnalysis] = useState(false);
  const [contentAnalysisError, setContentAnalysisError] = useState<string | null>(null);

  async function handleContentAnalysisToggle(nextValue: boolean) {
    setContentAnalysisError(null);
    setIsSavingContentAnalysis(true);
    const result = await updateContentAnalysisConsent(nextValue);
    setIsSavingContentAnalysis(false);
    if (!result.ok) {
      setContentAnalysisError(result.error);
    }
  }

  async function handleLogOut() {
    await signOut();
    // RootNavigator reacts to the cleared session and routes to (auth).
  }

  const phoneStatus = phone ? (phoneVerifiedAt ? 'verified' : 'unverified') : 'none';
  const emailVerified = Boolean(session?.user.email_confirmed_at);

  // Absence of a marketing_preferences row (e.g. sign-up's best-effort
  // insert failed) reads as "not opted in" here — never defaults to true.
  const marketingOptedIn = marketingPreference?.marketing_email_opt_in ?? false;

  async function handleMarketingToggle(nextValue: boolean) {
    setMarketingError(null);
    setMarketingSaved(false);
    setIsSavingMarketing(true);
    const result = await updateMarketingPreference(nextValue);
    setIsSavingMarketing(false);
    if (!result.ok) {
      setMarketingError(result.error);
      return;
    }
    setMarketingSaved(true);
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <View style={styles.content}>
          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Account
            </ThemedText>
            <View style={[styles.row, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Email
              </ThemedText>
              <ThemedText type="default">{session?.user.email}</ThemedText>
            </View>
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Goals & personalisation
            </ThemedText>

            <Pressable
              onPress={() => router.push('/goal-details')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Your goals</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>

            <View style={[styles.marketingRow, styles.stackedRow, { borderColor: theme.border }]}>
              <View style={styles.marketingCopy}>
                <ThemedText type="default">Personalise using my content</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Lets Zolop consider what you post when suggesting people, content or next steps. Off by
                  default — you can turn this off again at any time.
                </ThemedText>
              </View>
              {isSavingContentAnalysis ? (
                <ActivityIndicator size="small" />
              ) : (
                <Switch
                  value={contentAnalysisConsent}
                  onValueChange={handleContentAnalysisToggle}
                  trackColor={{ true: theme.accent, false: theme.border }}
                  thumbColor="#FFFFFF"
                />
              )}
            </View>
            {contentAnalysisError ? (
              <ThemedText type="small" style={styles.error}>
                {contentAnalysisError}
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Legal and communications
            </ThemedText>

            <Pressable
              onPress={() => router.push('/legal/terms-of-service')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Terms of Service</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/legal/privacy-policy')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, styles.stackedRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Privacy Policy</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/legal/community-guidelines')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, styles.stackedRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Community Guidelines</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>

            {latestLegalConsent ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Accepted Terms v{latestLegalConsent.terms_version}, Privacy v
                {latestLegalConsent.privacy_version}, Community Guidelines v
                {latestLegalConsent.community_guidelines_version} on{' '}
                {new Date(latestLegalConsent.accepted_at).toLocaleDateString()}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Current draft versions: Terms v{LEGAL_VERSIONS.terms}, Privacy v{LEGAL_VERSIONS.privacy},
                Community Guidelines v{LEGAL_VERSIONS.communityGuidelines}
              </ThemedText>
            )}

            <View style={[styles.row, styles.stackedRow, styles.verificationRow, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Email verified
              </ThemedText>
              <Ionicons
                name={emailVerified ? 'checkmark-circle' : 'close-circle'}
                size={18}
                color={emailVerified ? theme.success : '#FF6B6B'}
              />
            </View>

            <Pressable
              onPress={() => router.push('/phone-verify')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, styles.stackedRow, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Phone verified
              </ThemedText>
              <View style={styles.phoneValue}>
                {phoneStatus === 'verified' ? (
                  <Ionicons name="checkmark-circle" size={18} color={theme.success} />
                ) : phoneStatus === 'unverified' ? (
                  <ThemedText type="small" style={{ color: '#FF6B6B' }}>
                    Not verified
                  </ThemedText>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    Not added
                  </ThemedText>
                )}
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </View>
            </Pressable>

            <View style={[styles.marketingRow, styles.stackedRow, { borderColor: theme.border }]}>
              <View style={styles.marketingCopy}>
                <ThemedText type="default">Marketing emails</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Product updates, creator tips, feature announcements, events and opportunities.
                </ThemedText>
                {marketingPreference ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.marketingTimestamp}>
                    Last updated {new Date(marketingPreference.marketing_consent_updated_at).toLocaleDateString()}
                  </ThemedText>
                ) : null}
              </View>
              {isSavingMarketing ? (
                <ActivityIndicator size="small" />
              ) : (
                <Switch
                  value={marketingOptedIn}
                  onValueChange={handleMarketingToggle}
                  trackColor={{ true: theme.accent, false: theme.border }}
                  thumbColor="#FFFFFF"
                />
              )}
            </View>
            {marketingError ? (
              <ThemedText type="small" style={styles.error}>
                {marketingError}
              </ThemedText>
            ) : marketingSaved ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Preference saved.
              </ThemedText>
            ) : null}
          </View>

          <PrimaryButton label="Log out" variant="secondary" onPress={handleLogOut} />

          <Pressable
            onPress={() => router.push('/delete-account')}
            style={styles.deleteRow}
            accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
            <ThemedText type="default" style={styles.deleteLabel}>
              Delete account
            </ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    padding: Spacing.four,
  },
  section: {
    marginBottom: Spacing.five,
  },
  sectionLabel: {
    marginBottom: Spacing.two,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  linkRow: {
    alignItems: 'center',
  },
  stackedRow: {
    marginTop: Spacing.two,
  },
  verificationRow: {
    alignItems: 'center',
  },
  phoneValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  acceptanceInfo: {
    marginTop: Spacing.two,
  },
  marketingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  marketingCopy: {
    flex: 1,
    gap: 2,
  },
  marketingTimestamp: {
    marginTop: Spacing.one,
  },
  error: {
    color: '#FF6B6B',
    marginTop: Spacing.two,
  },
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.five,
    padding: Spacing.three,
  },
  deleteLabel: {
    color: '#FF6B6B',
  },
});
