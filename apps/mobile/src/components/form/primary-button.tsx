import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, type GestureResponderEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BrandGradient, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type PrimaryButtonProps = {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  isLoading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  /** F3 (Year 1.5 frontend audit) — what a screen reader announces while
   * isLoading is true, e.g. "Posting" instead of just "Post". Defaults to
   * `label`, so every existing call site (sign-out, connect/disconnect,
   * archive/restore, ...) is byte-identical in behaviour unless it opts
   * in. accessibilityState's own busy:true already conveys "in progress"
   * generically; this adds what specifically is in progress. */
  loadingLabel?: string;
};

export function PrimaryButton({
  label,
  onPress,
  isLoading = false,
  disabled = false,
  variant = 'primary',
  loadingLabel,
}: PrimaryButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || isLoading;
  const isPrimary = variant === 'primary';

  // Visual Polish Phase 1 — the primary action now carries the brand
  // gradient (via expo-linear-gradient) so the app reads unmistakably as
  // Zolop from the first screen; because welcome/onboarding/empty-state all
  // use this component, the brand accent is consistent across every
  // first-run surface. Secondary/danger keep a flat fill (deliberate
  // contrast — the primary should pop). See BrandGradient.
  const flatBackground = variant === 'danger' ? theme.error : theme.backgroundElement;
  const textColor = variant === 'secondary' ? theme.text : variant === 'danger' ? '#FFFFFF' : theme.accentForeground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={isLoading ? (loadingLabel ?? label) : label}
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? null : { backgroundColor: flatBackground },
        { opacity: isDisabled ? 0.6 : pressed ? 0.85 : 1 },
      ]}>
      {isPrimary ? (
        <LinearGradient
          colors={[...BrandGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {isLoading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <ThemedText type="smallBold" style={{ color: textColor }}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 999,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    // Clip the absolute-fill gradient to the pill's rounded corners.
    overflow: 'hidden',
  },
});
