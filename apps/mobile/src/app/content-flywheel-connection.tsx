import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@feedforward/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useContentFlywheelConnection } from '@/lib/use-content-flywheel-connection';

const CONTENT_FLYWHEEL_ENABLED = isFeatureEnabled('content_flywheel_v1');

/**
 * Task 11.4 — export consent and account connection, shown as two
 * independent sections on purpose (approved design): toggling consent
 * never disconnects the account, and disconnecting never changes
 * consent. Neither control ever displays a stored token back — the
 * connection status shown below is metadata only (get_content_flywheel_
 * connection_status), and a pasted token is cleared from this screen's
 * own state the moment it's submitted.
 */
export default function ContentFlywheelConnectionScreen() {
  const theme = useTheme();
  const {
    isLoading,
    consentGranted,
    connected,
    connectedAt,
    isSavingConsent,
    isConnecting,
    isDisconnecting,
    error,
    updateConsent,
    connect,
    disconnect,
  } = useContentFlywheelConnection();

  const [token, setToken] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);

  useEffect(() => {
    if (!CONTENT_FLYWHEEL_ENABLED) {
      router.replace('/(tabs)');
    }
  }, []);

  if (!CONTENT_FLYWHEEL_ENABLED) {
    return null;
  }

  async function handleConsentToggle(nextValue: boolean) {
    await updateConsent(nextValue);
  }

  async function handleConnect() {
    setConnectError(null);
    const result = await connect(token);
    if (!result.ok) {
      setConnectError(result.error);
      return;
    }
    // Cleared immediately on success — never shown or re-usable from this
    // screen's own state after submission.
    setToken('');
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          ) : (
            <View style={styles.content}>
              <ThemedText type="default" themeColor="textSecondary" style={styles.intro}>
                Zolop can export your approved content into your Content Flywheel account. Exporting a piece
                of content requires both consent and a connected account below — turning either off stops
                future exports.
              </ThemedText>

              <View style={styles.section}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                  Export consent
                </ThemedText>
                <View style={[styles.row, styles.stackedRow, { borderColor: theme.border }]}>
                  <View style={styles.consentCopy}>
                    <ThemedText type="default">Allow content export</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      When on, your approved content becomes eligible for export. Off by default.
                    </ThemedText>
                  </View>
                  {isSavingConsent ? (
                    <ActivityIndicator size="small" />
                  ) : (
                    <Switch
                      testID="content-flywheel-consent-switch"
                      value={consentGranted}
                      onValueChange={handleConsentToggle}
                      trackColor={{ true: theme.accent, false: theme.border }}
                      thumbColor="#FFFFFF"
                      accessibilityRole="switch"
                      accessibilityState={{ checked: consentGranted }}
                    />
                  )}
                </View>
              </View>

              <View style={styles.section}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.sectionLabel}>
                  Content Flywheel connection
                </ThemedText>

                <View style={[styles.row, styles.stackedRow, { borderColor: theme.border }]}>
                  <View style={styles.statusRow}>
                    <Ionicons
                      name={connected ? 'link' : 'unlink'}
                      size={16}
                      color={connected ? theme.accent : theme.textSecondary}
                    />
                    <ThemedText type="default">{connected ? 'Connected' : 'Not connected'}</ThemedText>
                  </View>
                  {connectedAt && connected ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      since {new Date(connectedAt).toLocaleDateString()}
                    </ThemedText>
                  ) : null}
                </View>

                {connected ? (
                  <PrimaryButton
                    label="Disconnect"
                    variant="secondary"
                    isLoading={isDisconnecting}
                    onPress={disconnect}
                  />
                ) : (
                  <>
                    <TextField
                      label="Content Flywheel token"
                      value={token}
                      onChangeText={setToken}
                      autoCapitalize="none"
                      autoComplete="off"
                      placeholder="Paste the token from Content Flywheel"
                    />
                    {connectError ? (
                      <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                        {connectError}
                      </ThemedText>
                    ) : null}
                    <PrimaryButton label="Connect" isLoading={isConnecting} onPress={handleConnect} />
                  </>
                )}
              </View>

              {error ? (
                <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                  {error}
                </ThemedText>
              ) : null}
            </View>
          )}
        </KeyboardAvoidingView>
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
  },
  content: {
    padding: Spacing.four,
    gap: Spacing.four,
  },
  intro: {
    marginBottom: Spacing.two,
  },
  section: {
    gap: Spacing.three,
  },
  sectionLabel: {
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  stackedRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  consentCopy: {
    flex: 1,
    gap: 2,
  },
  statusRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  error: {
  },
});
