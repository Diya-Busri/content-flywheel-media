import { ActivityIndicator, Pressable, StyleSheet, type GestureResponderEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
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

  const backgroundColor =
    variant === 'primary' ? theme.accent : variant === 'danger' ? '#FF6B6B' : theme.backgroundElement;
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
        { backgroundColor, opacity: isDisabled ? 0.6 : pressed ? 0.85 : 1 },
      ]}>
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
  },
});
