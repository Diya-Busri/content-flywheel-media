import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type FeedMode = 'discover' | 'following';

const MODES: { value: FeedMode; label: string }[] = [
  { value: 'discover', label: 'Discover' },
  { value: 'following', label: 'Following' },
];

/**
 * Coexistence Home (Slice 1) — the segmented control that switches Home
 * between its Discover (immersive) and Following (card) modes. Home owns the
 * `mode` state and passes it in; this component is purely presentational.
 */
export function FeedModeSwitcher({ value, onChange }: { value: FeedMode; onChange: (mode: FeedMode) => void }) {
  const theme = useTheme();

  return (
    <View style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
      {MODES.map((mode) => {
        const selected = mode.value === value;
        return (
          <Pressable
            key={mode.value}
            onPress={() => onChange(mode.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.tab, selected ? { backgroundColor: theme.backgroundSelected } : null]}>
            <ThemedText type="smallBold" themeColor={selected ? 'text' : 'textSecondary'}>
              {mode.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignSelf: 'center',
    borderRadius: Radius.full,
    padding: Spacing.half,
    gap: Spacing.half,
    marginVertical: Spacing.two,
  },
  tab: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.full,
  },
});
