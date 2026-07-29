import { forwardRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInput as TextInputType, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type InputProps = TextInputProps & {
  /** Optional field label rendered above the control. */
  label?: string;
  /** Validation error — sets the error border + message, and folds into the
   * accessibility label. Takes precedence over `helperText`. */
  error?: string;
  /** Non-error hint rendered below the control when there's no error. */
  helperText?: string;
};

/**
 * Input — the shared editable text-entry primitive.
 *
 * Distinct from Surface (a container you read or tap) and FieldTrigger (a
 * non-editable selection control that opens another flow): Input owns text
 * data entry and its own error, focus and accessibility vocabulary. It does
 * NOT reuse Surface — an input isn't a surface — but it consumes the same
 * design tokens (Radius, colour tiers, Spacing, typography) so it reads as one
 * visual language with the rest of the system.
 *
 * This is the single source of truth for the label + control + error/helper
 * field unit that was re-implemented inline across every form field. TextField
 * and the other text inputs compose it; their public APIs stay unchanged.
 */
export const Input = forwardRef<TextInputType, InputProps>(function Input(
  { label, error, helperText, style, onFocus, onBlur, ...rest },
  ref
) {
  const theme = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  // Error > focus > neutral. Focus uses the stronger border tier for a subtle,
  // native-safe definition (no coloured ring); error owns the shared error tier.
  const borderColor = error ? theme.error : isFocused ? theme.borderStrong : theme.border;

  const accessibilityLabel = label
    ? error
      ? `${label}. ${error}`
      : helperText
        ? `${label}. ${helperText}`
        : label
    : undefined;

  const handleFocus: NonNullable<TextInputProps['onFocus']> = (event) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur: NonNullable<TextInputProps['onBlur']> = (event) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  return (
    <View style={styles.container}>
      {label ? (
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
          {label}
        </ThemedText>
      ) : null}
      <TextInput
        ref={ref}
        accessibilityLabel={accessibilityLabel}
        placeholderTextColor={theme.textSecondary}
        onFocus={handleFocus}
        onBlur={handleBlur}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElevated, borderColor }, style]}
        {...rest}
      />
      {error ? (
        <ThemedText type="small" style={[styles.message, { color: theme.error }]}>
          {error}
        </ThemedText>
      ) : helperText ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
          {helperText}
        </ThemedText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.three,
  },
  label: {
    marginBottom: Spacing.one,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    fontSize: 16,
  },
  message: {
    marginTop: Spacing.one,
  },
});
