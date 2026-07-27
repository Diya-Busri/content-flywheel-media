import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

/** Full-screen retry state — only shown for a genuine initial-load
 * failure, never for "you have no posts" (see feed-context.tsx's `error`
 * field comment). loadMore failures use an inline retry footer instead
 * (see feed-screen.tsx), so existing posts always stay visible. */
export function FeedErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <SafeAreaView style={styles.flex}>
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={40} color={Colors.dark.error} />
        <ThemedText type="subtitle" style={styles.title}>
          Couldn&apos;t load your feed
        </ThemedText>
        <ThemedText type="default" themeColor="textSecondary" style={styles.description}>
          {message}
        </ThemedText>
        <PrimaryButton label="Try again" onPress={onRetry} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    fontSize: 22,
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: Spacing.two,
  },
});
