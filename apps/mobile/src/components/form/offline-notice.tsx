import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type OfflineNoticeProps = {
  /** F4 (Year 1.5 frontend audit) — the default wording ("...to publish")
   * fits the 5 composers this was originally built for; profile/community
   * actions (follow, join, save, ...) pass their own verb here instead of
   * this component growing per-action variants. */
  message?: string;
};

/**
 * F3 (Year 1.5 frontend audit) — shared offline notice for the create
 * flow, styled like Discover's own offline banner (F2) rather than
 * inventing a new visual language. Purely presentational; each caller
 * owns its own useNetworkStatus() call and decides when to render this
 * and whether to disable its own submit button — this component has no
 * behaviour of its own.
 */
export function OfflineNotice({ message = "You're offline. Connect to the internet to publish." }: OfflineNoticeProps) {
  const theme = useTheme();

  // F8 (Year 1.5 frontend audit) — announces on mount, mirroring
  // PublishSuccessNotice's own identical treatment: a screen-reader user
  // otherwise has no signal that connectivity was lost unless they
  // happen to explore the screen and land on this banner.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
      <Ionicons name="cloud-offline-outline" size={16} color={theme.textSecondary} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 10,
    marginBottom: Spacing.three,
  },
  text: {
    flex: 1,
  },
});
