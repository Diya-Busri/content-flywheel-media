import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, useColorScheme } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { GoalProvider } from '@/lib/goal-context';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AuthProvider>
        <GoalProvider>
          <RootNavigator />
        </GoalProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

// Auth state (and, once signed in, the profile row) must resolve before any
// route decision is made — otherwise a protected screen can flash before
// redirecting to the auth flow, or vice versa.
function RootNavigator() {
  const { isLoading, session, profile, passwordRecoveryPending } = useAuth();

  if (isLoading) {
    return (
      <ThemedView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const isSignedIn = Boolean(session);
  const hasProfile = Boolean(profile);
  // Goal/intent capture is a second, skippable onboarding step that runs
  // after the profile exists — this flag (not just profile existence) is
  // what lets a user who skipped it reach (tabs) without being re-prompted
  // every session. See profiles.goal_onboarding_completed_at.
  const hasCompletedGoalOnboarding = Boolean(profile?.goal_onboarding_completed_at);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Takes priority over every other branch below: a recovery link can
          arrive at any time — cold start, or mid-session for an already
          signed-in, fully onboarded user — and must always land on the
          reset-password screen rather than wherever normal routing would
          otherwise send that session. Guarded on the flag alone (not
          session/profile state), since it must also work when the recovery
          link failed and no session was established at all — the screen
          itself shows the expired/invalid state in that case. */}
      <Stack.Protected guard={passwordRecoveryPending}>
        <Stack.Screen name="reset-password" />
      </Stack.Protected>

      <Stack.Protected guard={!passwordRecoveryPending && !isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={!passwordRecoveryPending && isSignedIn && (!hasProfile || !hasCompletedGoalOnboarding)}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected
        guard={!passwordRecoveryPending && isSignedIn && hasProfile && hasCompletedGoalOnboarding}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-profile" options={{ headerShown: true, title: 'Edit profile' }} />
        <Stack.Screen name="account-settings" options={{ headerShown: true, title: 'Account settings' }} />
        <Stack.Screen name="goal-details" options={{ headerShown: true, title: 'Your goals' }} />
        <Stack.Screen name="change-password" options={{ headerShown: true, title: 'Change password' }} />
        <Stack.Screen name="change-email" options={{ headerShown: true, title: 'Change email' }} />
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
