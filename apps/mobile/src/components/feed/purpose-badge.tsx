import { isFeatureEnabled, POST_PURPOSES, type PostPurpose } from '@feedforward/shared';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Phase 7, Task 7.3 — the one shared visual treatment for a post/progress
 * update's structured purpose, used identically by FeedCard and
 * ProgressUpdateCard. Deliberately a single plain-text pill regardless of
 * which of the five purposes is set (no per-purpose icon or colour — see
 * post-purposes.ts's own note on why Task 7.1 kept the taxonomy free of
 * per-entry presentation data). Distinct from ProgressUpdateCard's own
 * always-on "Progress update" badge, which answers a different question
 * (what kind of item this is, not what it's for) and is not merged with
 * this one.
 *
 * Owns its own feature-flag and null check so both call sites can simply
 * render <PurposeBadge purpose={...} /> unconditionally — neither card
 * needs to know about post_purposes_v1.
 */
export function PurposeBadge({ purpose }: { purpose: PostPurpose | null }) {
  const theme = useTheme();
  if (!purpose || !isFeatureEnabled('post_purposes_v1')) return null;

  const label = POST_PURPOSES.find((entry) => entry.slug === purpose)?.label;
  if (!label) return null;

  return (
    <View style={[styles.badge, { borderColor: theme.border }]}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginBottom: Spacing.two,
  },
});
