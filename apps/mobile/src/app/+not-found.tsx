import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * F10 — Expo Router's own default "Unmatched Route" screen for any path
 * that doesn't resolve to a registered route (a garbage or stale deep
 * link, a mistyped URL). Same visual treatment as
 * confirmation-link-error.tsx's own error state, since both are "you
 * landed somewhere the app can't do anything with" screens.
 */
export default function NotFoundScreen() {
  const theme = useTheme();

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.centerContent}>
          <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
          <ThemedText type="subtitle" style={styles.title}>
            Page not found
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.body}>
            This link doesn&apos;t lead anywhere in Zolop.
          </ThemedText>
          <PrimaryButton label="Go to Home" onPress={() => router.replace('/(tabs)')} />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 22,
    marginTop: Spacing.three,
  },
  body: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
});
