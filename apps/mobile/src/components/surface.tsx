import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Surface & List Foundation — the shared rounded-surface primitive.
 *
 * Before this, the "tinted rounded surface" pattern (backgroundElement +
 * borderRadius + hairline border) was duplicated inline across ~22 files —
 * every card, list row, and screen re-implemented it with drifting radii and
 * borders. Surface is the single source of truth: it renders that treatment
 * from the shared Radius scale and theme tokens, so improving the app's
 * surface craft happens in one place and cascades.
 *
 * Renders a Pressable when `onPress` is given (with a light press-dim), else
 * a plain View — so both tappable list rows and static cards use it. Style
 * overrides (padding, layout, margins) are the caller's; the surface look is
 * Surface's.
 */
type SurfaceProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Radius token; defaults to `lg` (the card/row default). */
  radius?: keyof typeof Radius;
  /** Elevated variant uses the lighter surface tier for more depth. */
  elevated?: boolean;
  /**
   * Opt-in hairline border. The prototype's surfaces are borderless —
   * definition comes from surface-vs-page contrast + radius, not a border —
   * so this defaults off. Turn it on only where an element needs an explicit
   * edge (e.g. a form input on the same background as the surface).
   */
  bordered?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

export function Surface({
  children,
  style,
  radius = 'lg',
  elevated = false,
  bordered = false,
  onPress,
  disabled = false,
  accessibilityLabel,
}: SurfaceProps) {
  const theme = useTheme();

  const surface: ViewStyle = {
    backgroundColor: elevated ? theme.backgroundSelected : theme.backgroundElevated,
    borderRadius: Radius[radius],
    ...(bordered ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [surface, { opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}>
        {children}
      </Pressable>
    );
  }

  return <View style={[surface, style]}>{children}</View>;
}
