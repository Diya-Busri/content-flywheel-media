import { ACCOUNT_MODES, type AccountMode } from '@feedforward/shared';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Phase 8, Task 8.4 — the one shared visual treatment for a profile's
 * account mode, used identically by (tabs)/profile.tsx and
 * profile/[username].tsx. Deliberately data-driven only: no
 * creator_business_modes_v1 check here (unlike PurposeBadge's own
 * post_purposes_v1 check) — that flag gates the ability to *change*
 * mode (edit-profile.tsx's selector), not whether an already-set mode is
 * truthfully represented. Renders nothing for 'personal' (the invisible
 * default, same restraint as PurposeBadge's null case), otherwise a
 * single plain-text pill with no per-mode icon or colour, matching
 * ACCOUNT_MODES' own deliberately minimal design.
 */
export function AccountModeBadge({ mode }: { mode: AccountMode }) {
  const theme = useTheme();
  if (mode === 'personal') return null;

  const label = ACCOUNT_MODES.find((entry) => entry.slug === mode)?.label;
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
