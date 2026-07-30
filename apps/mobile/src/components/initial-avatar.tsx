import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/**
 * Shared initial-in-a-circle avatar placeholder — the single source of truth
 * for the letter-avatar that was inline-duplicated across feed headers, search
 * rows, comments and the blocked-accounts list.
 *
 * Each name gets a stable, soft colour (deterministic hash → palette) with
 * white initials, so a list of avatars reads as distinct people rather than a
 * column of identical grey circles. The palette is intentionally muted and
 * theme-independent (a colour, like a real photo, is the same in light and
 * dark) — enough life to differentiate, not so loud it fights the calm feel.
 */

// Muted, harmonious with the purple accent; white text is legible on all of
// them in both themes.
const AVATAR_COLORS = [
  '#8E7CF0', // violet
  '#5E9CE6', // blue
  '#4FB5A4', // teal
  '#6FBF87', // green
  '#E3A867', // amber
  '#E58AA0', // rose
  '#A98CE8', // lavender
  '#5FA8D3', // sky
] as const;

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash + name.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[hash];
}

export function InitialAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const initial = name.charAt(0).toUpperCase();

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colorForName(name) },
      ]}>
      <ThemedText type="smallBold" style={{ color: '#FFFFFF', fontSize: Math.round(size * 0.42) }}>
        {initial}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
