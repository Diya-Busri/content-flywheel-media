import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, useColorScheme } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { AuthProvider, useAuth } from '@/lib/auth-context';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>
  );
}

// Auth state (and, once signed in, the profile row) must resolve before any
// route decision is made — otherwise a protected screen can flash before
// redirecting to the auth flow, or vice versa.
function RootNavigator() {
  const { isLoading, session, profile } = useAuth();

  if (isLoading) {
    return (
      <ThemedView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const isSignedIn = Boolean(session);
  const hasProfile = Boolean(profile);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={isSignedIn && !hasProfile}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={isSignedIn && hasProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-profile" options={{ headerShown: true, title: 'Edit profile' }} />
        <Stack.Screen name="account-settings" options={{ headerShown: true, title: 'Account settings' }} />
        <Stack.Screen name="delete-account" options={{ headerShown: true, title: 'Delete account' }} />
        <Stack.Screen name="phone-verify" options={{ headerShown: true, title: 'Verify phone' }} />
      </Stack.Protected>

      {/* Not wrapped in Stack.Protected: legal documents must be readable
          before authentication (mid-signup), and modal presentation keeps
          the underlying screen — e.g. an in-progress sign-up form — mounted
          and its state intact. */}
      <Stack.Screen name="legal/[slug]" options={{ headerShown: true, presentation: 'modal' }} />
    </Stack>
  );
}
