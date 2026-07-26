import { Ionicons } from '@expo/vector-icons';
import { getCountryOptions, type CountryCode, type CountryOption } from '@feedforward/shared';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type CountryFieldProps = {
  label: string;
  value: CountryCode | null;
  onChange: (code: CountryCode) => void;
  error?: string;
};

export function CountryField({ label, value, onChange, error }: CountryFieldProps) {
  const theme = useTheme();
  const [isVisible, setVisible] = useState(false);
  const [search, setSearch] = useState('');

  const options = useMemo(() => getCountryOptions(), []);
  const selected = useMemo(() => options.find((option) => option.code === value) ?? null, [options, value]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter(
      (option) => option.name.toLowerCase().includes(query) || option.code.toLowerCase() === query
    );
  }, [options, search]);

  function handleSelect(option: CountryOption) {
    onChange(option.code);
    setSearch('');
    setVisible(false);
  }

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <Pressable
        onPress={() => setVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ? selected.name : 'Select country'}${error ? `. ${error}` : ''}`}
        style={[
          styles.field,
          { backgroundColor: theme.backgroundElement, borderColor: error ? theme.error : theme.border },
        ]}>
        {selected ? (
          <ThemedText type="default">
            {selected.flag} {selected.name}
          </ThemedText>
        ) : (
          <ThemedText type="default" themeColor="textSecondary">
            Select country
          </ThemedText>
        )}
        <Ionicons name="chevron-down" size={18} color={theme.textSecondary} />
      </Pressable>
      {error ? (
        <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
          {error}
        </ThemedText>
      ) : null}

      <Modal visible={isVisible} animationType="slide" onRequestClose={() => setVisible(false)}>
        <ThemedView style={styles.flex}>
          <SafeAreaView style={styles.flex}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Pressable
                onPress={() => setVisible(false)}
                accessibilityRole="button"
                hitSlop={8}>
                <ThemedText type="default" themeColor="textSecondary">
                  Cancel
                </ThemedText>
              </Pressable>
              <ThemedText type="smallBold">{label}</ThemedText>
              <View style={styles.headerSpacer} />
            </View>

            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search countries"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              style={[
                styles.search,
                { backgroundColor: theme.backgroundElement, color: theme.text, borderColor: theme.border },
              ]}
            />

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleSelect(item)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.row,
                    { backgroundColor: pressed ? theme.backgroundElement : 'transparent' },
                  ]}>
                  <ThemedText type="default" style={styles.rowFlag}>
                    {item.flag}
                  </ThemedText>
                  <ThemedText type="default" style={styles.rowName}>
                    {item.name}
                  </ThemedText>
                  <ThemedText type="default" themeColor="textSecondary">
                    {item.callingCode}
                  </ThemedText>
                </Pressable>
              )}
              ListEmptyComponent={
                <ThemedText type="default" themeColor="textSecondary" style={styles.empty}>
                  No countries match &ldquo;{search}&rdquo;
                </ThemedText>
              }
            />
          </SafeAreaView>
        </ThemedView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  headerSpacer: {
    width: 50,
  },
  search: {
    margin: Spacing.four,
    marginBottom: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  rowFlag: {
    fontSize: 20,
  },
  rowName: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.five,
  },
});
