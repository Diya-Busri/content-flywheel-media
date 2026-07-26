import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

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

// Parsed/formatted using local date components (getFullYear/getMonth/getDate,
// not the UTC variants) — parsing "1995-06-15" with `new Date(string)` reads
// it as UTC midnight, which renders as the previous day in negative-offset
// timezones.
function parseISODate(iso: string): Date | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DateField({ label, value, onChange, error, maximumDate }: DateFieldProps) {
  const theme = useTheme();
  const colorScheme = useColorScheme();
  const [isPickerVisible, setPickerVisible] = useState(false);
  const [draftDate, setDraftDate] = useState<Date>(new Date());

  const selectedDate = parseISODate(value);

  function openPicker() {
    const initialDate = selectedDate ?? new Date();

    // Android's picker is an imperative, OS-owned dialog — there's nothing
    // to render for it. iOS has no equivalent imperative API, so it's shown
    // inline (mode="spinner") inside a bottom sheet instead.
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        maximumDate,
        // onChange only fires on confirm; cancelling the OS dialog (back
        // button or Cancel) calls neither this nor onDismiss needs
        // handling, since there's no local state to roll back — the field
        // simply keeps showing whatever was already selected.
        onChange: (_event, date) => {
          if (date) onChange(toISODate(date));
        },
      });
      return;
    }

    setDraftDate(initialDate);
    setPickerVisible(true);
  }

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <Pressable
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedDate ? selectedDate.toLocaleDateString() : 'Select date of birth'}${error ? `. ${error}` : ''}`}
        style={[
          styles.field,
          { backgroundColor: theme.backgroundElement, borderColor: error ? theme.error : theme.border },
        ]}>
        <ThemedText type="default" themeColor={selectedDate ? 'text' : 'textSecondary'}>
          {selectedDate ? selectedDate.toLocaleDateString() : 'Select date of birth'}
        </ThemedText>
        <Ionicons name="calendar-outline" size={18} color={theme.textSecondary} />
      </Pressable>
      {error ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {error}
        </ThemedText>
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={isPickerVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setPickerVisible(false)}>
          <Pressable style={styles.backdrop} onPress={() => setPickerVisible(false)} />
          <View style={[styles.sheet, { backgroundColor: theme.backgroundElement }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <Pressable
                onPress={() => setPickerVisible(false)}
                accessibilityRole="button"
                hitSlop={8}>
                <ThemedText type="default" themeColor="textSecondary">
                  Cancel
                </ThemedText>
              </Pressable>
              <ThemedText type="smallBold">{label}</ThemedText>
              <Pressable
                onPress={() => {
                  onChange(toISODate(draftDate));
                  setPickerVisible(false);
                }}
                accessibilityRole="button"
                hitSlop={8}>
                <ThemedText type="default" style={{ color: theme.accent, fontWeight: '700' }}>
                  Done
                </ThemedText>
              </Pressable>
            </View>
            <DateTimePicker
              value={draftDate}
              mode="date"
              display="spinner"
              maximumDate={maximumDate}
              themeVariant={colorScheme === 'dark' ? 'dark' : 'light'}
              onChange={(_event, date) => {
                if (date) setDraftDate(date);
              }}
            />
          </View>
        </Modal>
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
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
  },
  error: {
    marginTop: Spacing.one,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    paddingBottom: Spacing.four,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
