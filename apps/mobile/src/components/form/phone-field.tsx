import { getCallingCodeForCountry, type CountryCode } from '@feedforward/shared';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type PhoneFieldProps = {
  label: string;
  countryCode: CountryCode | null;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  helperText?: string;
};

/**
 * Shows the dial code as a fixed, non-editable prefix (derived from
 * `countryCode`, selected separately via CountryField) next to an editable
 * field for the national number only. The two are combined into E.164 by
 * the caller at submit time — this component never sees or produces E.164
 * itself.
 */
export function PhoneField({ label, countryCode, value, onChangeText, error, helperText }: PhoneFieldProps) {
  const theme = useTheme();
  const callingCode = countryCode ? getCallingCodeForCountry(countryCode) : null;

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <View style={styles.row}>
        <View
          style={[
            styles.callingCode,
            { backgroundColor: theme.backgroundElement, borderColor: error ? theme.error : theme.border },
          ]}>
          <ThemedText type="default" themeColor={callingCode ? 'text' : 'textSecondary'}>
            {callingCode ?? '+—'}
          </ThemedText>
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          editable={Boolean(countryCode)}
          accessibilityLabel={error ? `${label}. ${error}` : helperText ? `${label}. ${helperText}` : label}
          placeholder={countryCode ? 'Phone number' : 'Select a country first'}
          placeholderTextColor={theme.textSecondary}
          keyboardType="phone-pad"
          autoComplete="tel"
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.backgroundElement,
              borderColor: error ? theme.error : theme.border,
              opacity: countryCode ? 1 : 0.6,
            },
          ]}
        />
      </View>
      {error ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {error}
        </ThemedText>
      ) : helperText ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.helper}>
          {helperText}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.three,
  },
  label: {
    marginBottom: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  callingCode: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    minWidth: 64,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    fontSize: 16,
  },
  error: {
    marginTop: Spacing.one,
  },
  helper: {
    marginTop: Spacing.one,
  },
});
