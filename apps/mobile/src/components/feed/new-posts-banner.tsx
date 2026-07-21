import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Realtime nudge pill — tapping it re-runs a real get_opportunity_feed
 * call rather than rendering the realtime payload directly (see
 * feed-context.tsx's comment on why). */
export function NewPostsBanner({ onPress }: { onPress: () => void }) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.banner, { backgroundColor: theme.accent }]}>
      <Ionicons name="arrow-up" size={16} color={theme.accentForeground} />
      <ThemedText type="smallBold" style={{ color: theme.accentForeground }}>
        New posts
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: Spacing.three,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    zIndex: 10,
  },
});
