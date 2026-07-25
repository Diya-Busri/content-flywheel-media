import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * F3 (Year 1.5 frontend audit) — paired with usePublishSuccess(). Purely
 * presentational: the composer decides when to render this (in place of
 * its own form content) and for how long, via the hook.
 *
 * F8 (Year 1.5 frontend audit) — announces `message` on mount so a
 * screen-reader user gets the same "it worked" signal a sighted user gets
 * from the checkmark/text appearing, rather than needing to explore the
 * screen to discover it. Mirrors Discover's own established
 * AccessibilityInfo.announceForAccessibility usage (F2).
 */
export function PublishSuccessNotice({ message }: { message: string }) {
  const theme = useTheme();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View style={styles.center}>
      <Ionicons name="checkmark-circle" size={48} color={theme.success} />
      <ThemedText type="subtitle" style={styles.text}>
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  text: {
    textAlign: 'center',
  },
});
