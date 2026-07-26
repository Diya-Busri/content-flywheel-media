import { useId } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

type DateFieldProps = {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  error?: string;
  maximumDate?: Date;
};

function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// `<input type="date">` is the web platform's native date picker: the
// browser renders it in the OS/browser locale automatically and its value
// is always the ISO YYYY-MM-DD format per the HTML spec, so no manual
// parsing/formatting is needed on this platform.
export function DateField({ label, value, onChange, error, maximumDate }: DateFieldProps) {
  const theme = useTheme();
  const colorScheme = useColorScheme();
  const inputId = useId();

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <input
        id={inputId}
        type="date"
        value={value}
        max={maximumDate ? toISODate(maximumDate) : undefined}
        onChange={(event) => onChange(event.target.value)}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          border: `1px solid ${error ? theme.error : theme.border}`,
          borderRadius: Radius.md,
          padding: `${Spacing.two + 4}px ${Spacing.three}px`,
          fontSize: 16,
          fontFamily: 'inherit',
          backgroundColor: theme.backgroundElement,
          color: theme.text,
          colorScheme: colorScheme === 'dark' ? 'dark' : 'light',
        }}
      />
      {error ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {error}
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
  error: {
    marginTop: Spacing.one,
  },
});
