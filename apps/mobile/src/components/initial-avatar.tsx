import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * Shared initial-in-a-circle avatar placeholder — the single source of truth
 * for the letter-avatar that was inline-duplicated across feed headers, search
 * rows, comments and the blocked-accounts list.
 *
 * Tier choice matters: the old inline circles used `backgroundElement`, which
 * became the *same* tint as a standard Surface card, so the circle vanished
 * and only the letter floated. This uses `backgroundSelected`, the one tier
 * that contrasts against BOTH containers an avatar actually sits on — a
 * standard card (`backgroundElement`) and a flat page row (`background`) —
 * since it is lighter than either. (Colour-rich / gradient avatars remain a
 * separately-deferred refinement; this only fixes contrast.)
 */
export function InitialAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const theme = useTheme();
  const initial = name.charAt(0).toUpperCase();

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.backgroundSelected },
      ]}>
      <ThemedText type="smallBold">{initial}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
