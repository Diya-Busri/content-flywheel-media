import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ChipOption = { slug: string; label: string };

type ChipSelectProps = {
  label?: string;
  options: ChipOption[];
  value: string | null;
  onChange: (slug: string) => void;
};

/**
 * Single-select list of rows, for the small (10-15 item) code-owned option
 * lists in packages/shared/src/goals.ts. These lists are short enough that
 * a full-screen search modal (see CountryField) would be overkill — this
 * renders inline instead.
 */
export function ChipSelect({ label, options, value, onChange }: ChipSelectProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      {label ? (
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
          {label}
        </ThemedText>
      ) : null}
      <View style={styles.list}>
        {options.map((option) => {
          const selected = option.slug === value;
          return (
            <Pressable
              key={option.slug}
              onPress={() => onChange(option.slug)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[
                styles.row,
                {
                  borderColor: selected ? theme.accent : theme.border,
                  backgroundColor: selected ? theme.backgroundSelected : 'transparent',
                },
              ]}>
              <ThemedText type="default" style={styles.rowLabel}>
                {option.label}
              </ThemedText>
              {selected ? <Ionicons name="checkmark-circle" size={18} color={theme.accent} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.three,
  },
  label: {
    marginBottom: Spacing.one,
  },
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
  },
  rowLabel: {
    flex: 1,
  },
});
