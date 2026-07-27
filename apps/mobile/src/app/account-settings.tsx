import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled, LEGAL_VERSIONS } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { useGoals } from '@/lib/goal-context';

const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');
const CONTENT_FLYWHEEL_ENABLED = isFeatureEnabled('content_flywheel_v1');
// Frontend audit F1 (Year 1.5) — the Weekly Review screen (Phase 12)
// existed with no entry point anywhere in the app. Account Settings was
// the agreed placement for now (mirrors the Communities/Content Flywheel
// sections below); this is deliberately just a link, no badge, reminder,
// or notification logic, and no Home-feed placement.
const WEEKLY_REVIEW_ENABLED = isFeatureEnabled('weekly_review_v1');

export default function AccountSettingsScreen() {
  const theme = useTheme();
  const {
    session,
    phone,
    phoneVerifiedAt,
    latestLegalConsent,
    marketingPreference,
    updateMarketingPreference,
    resendConfirmationEmail,
    signOut,
  } = useAuth();
  const { contentAnalysisConsent, updateContentAnalysisConsent } = useGoals();

  const [isSavingMarketing, setIsSavingMarketing] = useState(false);
  const [marketingError, setMarketingError] = useState<string | null>(null);
  const [marketingSaved, setMarketingSaved] = useState(false);

  const [isSavingContentAnalysis, setIsSavingContentAnalysis] = useState(false);
  const [contentAnalysisError, setContentAnalysisError] = useState<string | null>(null);

  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [verificationResendError, setVerificationResendError] = useState<string | null>(null);
  const [verificationResendSent, setVerificationResendSent] = useState(false);

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleContentAnalysisToggle(nextValue: boolean) {
    setContentAnalysisError(null);
    setIsSavingContentAnalysis(true);
    const result = await updateContentAnalysisConsent(nextValue);
    setIsSavingContentAnalysis(false);
    if (!result.ok) {
      setContentAnalysisError(result.error);
    }
  }

  async function handleResendVerification() {
    const email = session?.user.email;
    if (!email) return;
    setVerificationResendError(null);
    setVerificationResendSent(false);
    setIsResendingVerification(true);
    const result = await resendConfirmationEmail(email);
    setIsResendingVerification(false);
    if (!result.ok) {
      setVerificationResendError(result.error);
      return;
    }
    setVerificationResendSent(true);
  }

  async function handleSignOut() {
    // Guards re-entrancy directly, not just via the button's disabled prop
    // — belt-and-suspenders against a second tap landing before the first
    // re-render disables it.
    if (isSigningOut) return;
    setSignOutError(null);
    setIsSigningOut(true);
    const result = await signOut();
    setIsSigningOut(false);
    if (!result.ok) {
      setSignOutError(result.error);
      return;
    }
    // RootNavigator also reacts to the cleared session and routes to
    // (auth) on its own — this just aims that landing at the log-in form
    // specifically, rather than the (auth) group's welcome screen. Safe
    // either way: if this fires before Stack.Protected's guard has
    // flipped, it's a no-op and the declarative routing still applies.
    router.replace('/(auth)/log-in');
  }

  function handleSignOutPress() {
    // react-native-web's Alert.alert is a documented no-op (it has no
    // native browser dialog to call through to) — confirmed by reading
    // react-native-web's own source, not an assumption. window.confirm is
    // the correct web equivalent; native platforms get the real Alert.
    if (Platform.OS === 'web') {
      if (window.confirm('Sign out? You can log back in at any time.')) {
        handleSignOut();
      }
      return;
    }
    Alert.alert('Sign out?', 'You can log back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: handleSignOut },
    ]);
  }

  const phoneStatus = phone ? (phoneVerifiedAt ? 'verified' : 'unverified') : 'none';
  const emailVerified = Boolean(session?.user.email_confirmed_at);
  const pendingNewEmail = session?.user.new_email ?? null;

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
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

            <View style={[styles.row, styles.stackedRow, styles.verificationRow, { borderColor: theme.border }]}>
              <ThemedText type="default" themeColor="textSecondary">
                Email verification
              </ThemedText>
              <View style={styles.phoneValue}>
                <Ionicons
                  name={emailVerified ? 'checkmark-circle' : 'close-circle'}
                  size={18}
                  color={emailVerified ? theme.success : theme.error}
                />
                <ThemedText type="small" style={{ color: emailVerified ? theme.success : '#FF6B6B' }}>
                  {emailVerified ? 'Verified' : 'Not verified'}
                </ThemedText>
              </View>
            </View>
            {!emailVerified ? (
              <Pressable
                onPress={handleResendVerification}
                disabled={isResendingVerification}
                style={styles.secondaryRow}
                accessibilityRole="button">
                <ThemedText type="default" themeColor={isResendingVerification ? 'textSecondary' : undefined}
                  style={isResendingVerification ? undefined : { color: theme.accent }}>
                  {isResendingVerification ? 'Sending…' : 'Resend verification email'}
                </ThemedText>
              </Pressable>
            ) : null}
            {verificationResendError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {verificationResendError}
              </ThemedText>
            ) : verificationResendSent ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Verification email sent.
              </ThemedText>
            ) : null}

            {pendingNewEmail ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Change to {pendingNewEmail} pending confirmation.
              </ThemedText>
            ) : null}
            <Pressable
              onPress={() => router.push('/change-email')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, styles.stackedRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Change email</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Password
            </ThemedText>
            <Pressable
              onPress={() => router.push('/change-password')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Change password</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Phone number
            </ThemedText>
            <Pressable
              onPress={() => router.push('/phone-verify')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
              <ThemedText type="default">{phoneStatus === 'none' ? 'Add phone number' : 'Change phone number'}</ThemedText>
              <View style={styles.phoneValue}>
                {phoneStatus === 'verified' ? (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color={theme.success} />
                    <ThemedText type="small" style={{ color: theme.success }}>
                      Verified
                    </ThemedText>
                  </>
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
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Privacy & safety
            </ThemedText>
            <Pressable
              onPress={() => router.push('/blocked-accounts')}
              accessibilityRole="button"
              style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
              <ThemedText type="default">Blocked accounts</ThemedText>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          </View>

          {COMMUNITIES_ENABLED ? (
            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Communities
              </ThemedText>
              <Pressable
                onPress={() => router.push('/my-communities')}
                accessibilityRole="button"
                style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
                <ThemedText type="default">My communities</ThemedText>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          {CONTENT_FLYWHEEL_ENABLED ? (
            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Content Flywheel
              </ThemedText>
              <Pressable
                onPress={() => router.push('/content-flywheel-connection')}
                accessibilityRole="button"
                style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
                <ThemedText type="default">Export & connection</ThemedText>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          {WEEKLY_REVIEW_ENABLED ? (
            <View style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                Weekly review
              </ThemedText>
              <Pressable
                onPress={() => router.push('/weekly-review')}
                accessibilityRole="button"
                style={[styles.row, styles.linkRow, { borderColor: theme.border }]}>
                <ThemedText type="default">View your weekly review</ThemedText>
                <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
              </Pressable>
            </View>
          ) : null}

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
                  accessibilityRole="switch"
                  accessibilityState={{ checked: contentAnalysisConsent }}
                />
              )}
            </View>
            {contentAnalysisError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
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
                  accessibilityRole="switch"
                  accessibilityState={{ checked: marketingOptedIn }}
                />
              )}
            </View>
            {marketingError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {marketingError}
              </ThemedText>
            ) : marketingSaved ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.acceptanceInfo}>
                Preference saved.
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
              Account actions
            </ThemedText>
            <PrimaryButton
              label="Sign out"
              variant="secondary"
              onPress={handleSignOutPress}
              isLoading={isSigningOut}
              disabled={isSigningOut}
            />
            {signOutError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {signOutError}
              </ThemedText>
            ) : null}
          </View>

          <Pressable
            onPress={() => router.push('/delete-account')}
            style={styles.deleteRow}
            accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color={theme.error} />
            <ThemedText type="default" style={[styles.deleteLabel, { color: theme.error }]}>
              Delete account
            </ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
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
  secondaryRow: {
    marginTop: Spacing.two,
    paddingVertical: Spacing.one,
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
  },
});
