import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type LegalConsentCheckboxProps = {
  checked: boolean;
  onToggle: () => void;
  error?: string;
};

/**
 * Required, unticked-by-default combined acceptance of the Terms of
 * Service, Privacy Policy and Community Guidelines — deliberately separate
 * from marketing consent (see MarketingConsentCheckbox). Each document
 * name is individually tappable and opens as a modal (see
 * app/legal/[slug].tsx) without losing sign-up form state, since tapping a
 * link never navigates away from — or unmounts — the sign-up screen.
 */
export function LegalConsentCheckbox({ checked, onToggle, error }: LegalConsentCheckboxProps) {
  const theme = useTheme();

  function openDocument(slug: string) {
    return (event: GestureResponderEvent) => {
      // Without this, the tap would bubble to the outer <Text onPress>
      // below and toggle the checkbox at the same time as opening the link.
      event.stopPropagation();
      router.push(`/legal/${slug}`);
    };
  }

  const linkStyle = { color: theme.accent, fontWeight: '700' as const };

  return (
    <View style={styles.container}>
      <Pressable
        onPress={onToggle}
        style={styles.row}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}>
        <View
          style={[
            styles.checkbox,
            {
              borderColor: checked ? theme.accent : error ? theme.error : theme.border,
              backgroundColor: checked ? theme.accent : 'transparent',
            },
          ]}>
          {checked ? <Ionicons name="checkmark" size={14} color={theme.accentForeground} /> : null}
        </View>
        <Text onPress={onToggle} style={[styles.label, { color: theme.textSecondary }]}>
          I agree to the{' '}
          <Text onPress={openDocument('terms-of-service')} style={linkStyle}>
            Terms of Service
          </Text>
          {', '}
          <Text onPress={openDocument('privacy-policy')} style={linkStyle}>
            Privacy Policy
          </Text>
          {' and '}
          <Text onPress={openDocument('community-guidelines')} style={linkStyle}>
            Community Guidelines
          </Text>
          {'.'}
        </Text>
      </Pressable>
      {error ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.two,
    marginTop: 2,
  },
  label: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
  },
  error: {
    marginTop: Spacing.one,
    marginLeft: 30,
  },
});
