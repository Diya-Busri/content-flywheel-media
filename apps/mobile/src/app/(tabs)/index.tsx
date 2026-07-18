import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function HomeScreen() {
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.header}>
          <Logo />
        </View>
        <View style={styles.center}>
          <ThemedText type="title" style={styles.headline}>
            Social media that works for you.
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.subhead}>
            Your Following and Discover feeds will appear here once the app is connected to a
            backend.
          </ThemedText>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  headline: {
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
    marginBottom: Spacing.three,
  },
  subhead: {
    textAlign: 'center',
    maxWidth: 300,
  },
});
