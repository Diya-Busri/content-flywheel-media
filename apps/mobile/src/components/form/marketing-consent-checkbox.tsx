import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type MarketingConsentCheckboxProps = {
  checked: boolean;
  onToggle: () => void;
};

/**
 * Optional, unticked-by-default. Never blocks sign-up, never bundled with
 * legal acceptance (see LegalConsentCheckbox) — this is its own separate
 * checkbox with its own separate state field.
 */
export function MarketingConsentCheckbox({ checked, onToggle }: MarketingConsentCheckboxProps) {
  const theme = useTheme();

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
              borderColor: checked ? theme.accent : theme.border,
              backgroundColor: checked ? theme.accent : 'transparent',
            },
          ]}>
          {checked ? <Ionicons name="checkmark" size={14} color={theme.accentForeground} /> : null}
        </View>
        <ThemedText type="default" themeColor="textSecondary" style={styles.label}>
          Send me product updates, creator tips, feature announcements, events and opportunities.
        </ThemedText>
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary" style={styles.helper}>
        You can unsubscribe at any time from Account Settings or from any marketing email.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.four,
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
  },
  helper: {
    marginTop: Spacing.one,
    marginLeft: 30,
  },
});
