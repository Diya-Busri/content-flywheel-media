import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

export default function DeleteAccountScreen() {
  const theme = useTheme();
  const { deleteAccount } = useAuth();

  const [password, setPassword] = useState('');
  const [understandsRisk, setUnderstandsRisk] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canSubmit = understandsRisk && password.length > 0;

  async function handleDelete() {
    setFormError(null);
    setIsSubmitting(true);
    const result = await deleteAccount(password);
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    // RootNavigator reacts to the cleared session and routes to (auth).
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={[styles.warningBox, { borderColor: theme.error }]}>
              <Ionicons name="warning-outline" size={22} color={theme.error} />
              <ThemedText type="default" style={styles.warningText}>
                Deleting your account is permanent. Your profile and account details are removed
                immediately and this cannot be undone.
              </ThemedText>
            </View>

            <TextField
              label="Confirm your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Your password"
            />

            <Pressable
              style={styles.checkboxRow}
              onPress={() => setUnderstandsRisk((prev) => !prev)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: understandsRisk }}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: understandsRisk ? theme.error : theme.border,
                    backgroundColor: understandsRisk ? theme.error : 'transparent',
                  },
                ]}>
                {understandsRisk ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
              </View>
              <ThemedText type="default" themeColor="textSecondary" style={styles.checkboxLabel}>
                I understand this action is irreversible.
              </ThemedText>
            </Pressable>

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton
              label="Delete my account"
              variant="danger"
              disabled={!canSubmit}
              onPress={handleDelete}
              isLoading={isSubmitting}
            />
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
  warningBox: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.four,
  },
  warningText: {
    flex: 1,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.two,
  },
  checkboxLabel: {
    flex: 1,
  },
  error: {
    marginBottom: Spacing.three,
  },
});
