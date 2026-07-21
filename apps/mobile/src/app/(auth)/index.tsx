import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { AccentText, Logo } from '@/components/logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function WelcomeScreen() {
  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <View style={styles.content}>
          <Logo />

          <View style={styles.copy}>
            <AccentText style={styles.title}>Discover</AccentText>
            <ThemedText type="title" style={styles.title}>
              what&apos;s next.
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary">
              Create an account or log in to continue.
            </ThemedText>
          </View>

          {!isSupabaseConfigured ? (
            <ThemedText type="small" style={styles.warning}>
              Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and
              EXPO_PUBLIC_SUPABASE_ANON_KEY (see apps/mobile/.env.example) to enable sign up and
              log in.
            </ThemedText>
          ) : null}

          <View style={styles.actions}>
            <PrimaryButton
              label="Create account"
              onPress={() => router.push('/(auth)/sign-up')}
              disabled={!isSupabaseConfigured}
            />
            <PrimaryButton
              label="Log in"
              variant="secondary"
              onPress={() => router.push('/(auth)/log-in')}
              disabled={!isSupabaseConfigured}
            />
          </View>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.five,
  },
  copy: {
    gap: Spacing.two,
  },
  title: {
    fontSize: 36,
    lineHeight: 40,
  },
  warning: {
    color: '#FF6B6B',
  },
  actions: {
    gap: Spacing.three,
  },
});
