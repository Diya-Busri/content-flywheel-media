import { Ionicons } from '@expo/vector-icons';
import type { CountryCode } from '@feedforward/shared';
import { router } from 'expo-router';
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CountryField } from '@/components/form/country-field';
import { PhoneField } from '@/components/form/phone-field';
import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

const RESEND_COOLDOWN_SECONDS = 30;

/** Pre-fill from whatever phone is already on the account (attached but
 * unconfirmed) or was captured at sign-up (never yet attached). Neither is
 * sent anywhere until the user explicitly taps "Send code". */
function getPhonePrefill(existingPhone: string | null, pendingPhone: string | null, profileCountry: string | null) {
  const source = existingPhone ?? pendingPhone;
  if (source) {
    const parsed = parsePhoneNumberFromString(source);
    if (parsed?.country) {
      return { countryCode: parsed.country, nationalNumber: parsed.nationalNumber };
    }
  }
  return { countryCode: (profileCountry as CountryCode | null) ?? null, nationalNumber: '' };
}

export default function PhoneVerifyScreen() {
  const theme = useTheme();
  const { session, profile, phone: existingPhone, phoneVerifiedAt, startPhoneVerification, verifyPhoneOtp } =
    useAuth();

  const pendingPhone = (session?.user.user_metadata?.pending_phone as string | undefined) ?? null;
  const prefill = getPhonePrefill(existingPhone, pendingPhone, profile?.country_code ?? null);

  const [stage, setStage] = useState<'phone' | 'otp'>(existingPhone && !phoneVerifiedAt ? 'otp' : 'phone');
  const [countryCode, setCountryCode] = useState<CountryCode | null>(prefill.countryCode);
  const [phone, setPhone] = useState(prefill.nationalNumber);
  const [sentToPhone, setSentToPhone] = useState<string | null>(existingPhone ?? null);
  const [otp, setOtp] = useState('');
  // The interval below is the only place Date.now() gets called — never
  // during render, which the React Compiler treats as an impurity error.
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!cooldownEndsAt) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownEndsAt - Date.now()) / 1000));
      setCooldownRemaining(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownEndsAt]);

  async function handleSend() {
    if (!countryCode) {
      setFormError('Select a country.');
      return;
    }
    setFormError(null);
    setIsSending(true);
    const result = await startPhoneVerification({ countryCode, phone });
    setIsSending(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    const e164 = parsePhoneNumberFromString(phone, countryCode)?.number ?? null;
    setSentToPhone(e164);
    setCooldownRemaining(RESEND_COOLDOWN_SECONDS);
    setCooldownEndsAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    setStage('otp');
  }

  async function handleVerify() {
    if (!sentToPhone) {
      setFormError('Send a code first.');
      return;
    }
    setFormError(null);
    setIsVerifying(true);
    const result = await verifyPhoneOtp(sentToPhone, otp.trim());
    setIsVerifying(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setVerified(true);
  }

  if (verified) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.confirmContent}>
            <Ionicons name="checkmark-circle" size={40} color={theme.accent} />
            <ThemedText type="subtitle" style={styles.confirmTitle}>
              Phone verified
            </ThemedText>
            <PrimaryButton label="Done" onPress={() => router.back()} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {stage === 'phone' ? (
              <>
                <ThemedText type="default" themeColor="textSecondary" style={styles.intro}>
                  We&apos;ll text you a 6-digit code to confirm this number.
                </ThemedText>

                <CountryField label="Country" value={countryCode} onChange={setCountryCode} />
                <PhoneField
                  label="Phone number"
                  countryCode={countryCode}
                  value={phone}
                  onChangeText={setPhone}
                />

                {formError ? (
                  <ThemedText type="small" style={styles.error}>
                    {formError}
                  </ThemedText>
                ) : null}

                <PrimaryButton label="Send code" onPress={handleSend} isLoading={isSending} />
              </>
            ) : (
              <>
                <ThemedText type="default" themeColor="textSecondary" style={styles.intro}>
                  Enter the 6-digit code sent to {sentToPhone}.
                </ThemedText>

                <TextInput
                  value={otp}
                  onChangeText={(text) => setOtp(text.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="000000"
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.otpInput,
                    { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border },
                  ]}
                />

                {formError ? (
                  <ThemedText type="small" style={styles.error}>
                    {formError}
                  </ThemedText>
                ) : null}

                <PrimaryButton
                  label="Verify"
                  onPress={handleVerify}
                  isLoading={isVerifying}
                  disabled={otp.length !== 6}
                />

                <Pressable
                  onPress={handleSend}
                  disabled={cooldownRemaining > 0 || isSending}
                  style={styles.resendRow}
                  accessibilityRole="button">
                  <ThemedText
                    type="default"
                    themeColor={cooldownRemaining > 0 ? 'textSecondary' : undefined}
                    style={cooldownRemaining > 0 ? undefined : { color: theme.accent }}>
                    {cooldownRemaining > 0 ? `Resend code in ${cooldownRemaining}s` : 'Resend code'}
                  </ThemedText>
                </Pressable>
              </>
            )}

            <Pressable onPress={() => router.back()} style={styles.skipRow} accessibilityRole="button">
              <ThemedText type="default" themeColor="textSecondary">
                Skip for now
              </ThemedText>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
  },
  intro: {
    marginBottom: Spacing.four,
  },
  error: {
    color: '#FF6B6B',
    marginBottom: Spacing.three,
  },
  otpInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: 'center',
    marginBottom: Spacing.four,
  },
  resendRow: {
    alignItems: 'center',
    marginTop: Spacing.four,
  },
  skipRow: {
    alignItems: 'center',
    marginTop: Spacing.five,
  },
  confirmContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  confirmTitle: {
    fontSize: 22,
  },
});
