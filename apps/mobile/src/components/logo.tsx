import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export function Logo({ iconOnly = false }: { iconOnly?: boolean }) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <View style={[styles.badge, { backgroundColor: theme.accent }]}>
        <ThemedText style={[styles.badgeText, { color: theme.accentForeground }]}>F</ThemedText>
      </View>
      {!iconOnly && <ThemedText style={styles.wordmark}>Feed Forward</ThemedText>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    height: 28,
    width: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 15,
    fontWeight: '800',
  },
  wordmark: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
});
