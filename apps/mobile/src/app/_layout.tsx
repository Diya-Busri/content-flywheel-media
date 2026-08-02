import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, useColorScheme } from 'react-native';

import { ErrorBoundary } from '@/components/error-boundary';
import { ThemedView } from '@/components/themed-view';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { FeedProvider } from '@/lib/feed-context';
import { GoalProvider } from '@/lib/goal-context';
import { NotificationsProvider } from '@/lib/notifications-context';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* F9 — the app's one error boundary, catching a render crash
          anywhere below (auth, feed, notifications, every screen) rather
          than letting it take down the whole app with no recovery path.
          Placed inside ThemeProvider so its own fallback UI still gets
          themed colors if something below it crashes. */}
      <ErrorBoundary>
        <AuthProvider>
          <GoalProvider>
            {/* Mounted here, not inside (tabs)/_layout.tsx — Phase 1's
                profile/[username].tsx reuses FeedItemCard (and therefore
                useFeed(), for bookmark toggling) from a root-level route
                outside the tabs navigator entirely. A provider scoped to
                just the tabs subtree has no way to reach it. FeedProvider's
                own fetching/ranking logic is unchanged; only its mount
                point moved, the same kind of hoist already done once before
                (tabs/index.tsx -> tabs/_layout.tsx) for the same underlying
                reason — another screen outside the prior scope needed
                shared access. */}
            {/* Root-mounted for the same reason as FeedProvider: the Alerts
                tab's badge needs unreadCount regardless of which tab is
                focused, not just while that screen is mounted. */}
            <FeedProvider>
              <NotificationsProvider>
                <RootNavigator />
              </NotificationsProvider>
            </FeedProvider>
          </GoalProvider>
        </AuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

// Auth state (and, once signed in, the profile row) must resolve before any
// route decision is made — otherwise a protected screen can flash before
// redirecting to the auth flow, or vice versa.
function RootNavigator() {
  const { isLoading, session, profile, passwordRecoveryPending, confirmationLinkError } = useAuth();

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

      {/* Second priority, same reasoning as reset-password above: a failed
          signup confirmation link can arrive on a browser tab with no prior
          app state (the user tapped the link in their email client, not
          the tab where they signed up), so it must be shown regardless of
          sign-in state rather than relying on whatever screen normal
          routing would otherwise land on. */}
      <Stack.Protected guard={!passwordRecoveryPending && Boolean(confirmationLinkError)}>
        <Stack.Screen name="confirmation-link-error" />
      </Stack.Protected>

      <Stack.Protected guard={!passwordRecoveryPending && !confirmationLinkError && !isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      {/* Task 9.10: this branch used to also gate on
          !hasCompletedGoalOnboarding, forcing every signed-up user through
          goal/intent capture — even tapping "Skip for now" on both —
          before they could reach any content at all. Now it gates on
          missing a profile only. The "onboarding" group left here is just
          index.tsx (username/display name/bio) now — goal/intent capture
          moved to top-level routes reachable from the hasProfile branch
          below (Task 9.11). index.tsx makes no sense once a profile
          already exists, and its own former auto-chain onward is gone
          (see that file's comment) so nothing here needs to race against
          it. */}
      <Stack.Protected
        guard={!passwordRecoveryPending && !confirmationLinkError && isSignedIn && !hasProfile}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected
        guard={!passwordRecoveryPending && !confirmationLinkError && isSignedIn && hasProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="edit-profile" options={{ headerShown: true, title: 'Edit profile' }} />
        <Stack.Screen name="account-settings" options={{ headerShown: true, title: 'Account settings' }} />
        <Stack.Screen name="goal-details" options={{ headerShown: true, title: 'Your goals' }} />
        {/* Task 9.11: the new, optional entry point to goal/intent
            capture — reached by tapping GoalOnboardingBanner on the Home
            feed. These used to live at onboarding/goal.tsx and
            onboarding/intent.tsx; moved to top-level routes because Expo
            Router does not resolve a dotted child path (e.g. a
            Stack.Screen name="onboarding/goal") from an ancestor Stack —
            confirmed live via a "[Layout children]: No route named
            onboarding/goal exists" warning when this was first attempted
            that way. The bare "onboarding" group above still exists only
            for index.tsx's profile creation, which these two no longer
            need to be nested alongside. Both still write through
            goal-context.tsx exactly as they did before the move —
            nothing about their underlying data path changed. */}
        {/* Onboarding redesign, Task 1 — the new entry point ahead of
            goal-setup, same registration pattern (top-level route, only
            reachable inside this already-hasProfile branch, never added
            to the required-onboarding gate above). */}
        <Stack.Screen name="goal-welcome" options={{ headerShown: true, title: 'Welcome' }} />
        <Stack.Screen name="goal-setup" options={{ headerShown: true, title: 'Your goal' }} />
        <Stack.Screen name="intent-setup" options={{ headerShown: true, title: 'What you need' }} />
        {/* Onboarding redesign, Task 2 — the flow's new terminus. Same
            registration pattern as the two screens above. */}
        <Stack.Screen name="goal-suggested-accounts" options={{ headerShown: true, title: 'Suggestions' }} />
        <Stack.Screen name="change-password" options={{ headerShown: true, title: 'Change password' }} />
        <Stack.Screen name="change-email" options={{ headerShown: true, title: 'Change email' }} />
        <Stack.Screen name="delete-account" options={{ headerShown: true, title: 'Delete account' }} />
        <Stack.Screen name="phone-verify" options={{ headerShown: true, title: 'Verify phone' }} />
        {/* Static fallback title only — profile/[username].tsx sets the
            real one via navigation.setOptions() once the profile loads,
            the standard Expo Router pattern for a per-instance dynamic
            header title. */}
        <Stack.Screen name="profile/[username]" options={{ headerShown: true, title: 'Profile' }} />
        <Stack.Screen name="comments/[feedItemId]" options={{ headerShown: true, title: 'Comments' }} />
        <Stack.Screen name="post/[feedItemId]" options={{ headerShown: true, title: 'Post' }} />
        <Stack.Screen name="create-challenge" options={{ headerShown: true, title: 'New challenge' }} />
        <Stack.Screen name="challenge/[id]" options={{ headerShown: true, title: 'Challenge' }} />
        <Stack.Screen name="ai-guidance" options={{ headerShown: true, title: 'Ask for guidance' }} />
        <Stack.Screen name="blocked-accounts" options={{ headerShown: true, title: 'Blocked accounts' }} />
        <Stack.Screen name="report" options={{ headerShown: true, title: 'Report' }} />
        {/* Frontend audit F1 (Year 1.5) — these three existed as real
            routes but had no entry here, so each inherited this Stack's
            top-level headerShown: false default with no way to override
            it per-screen: no header, no back button, no back gesture cue.
            Registering them the same way as ai-guidance/blocked-accounts/
            report above is the entire fix — the native header's back
            button/gesture comes for free once headerShown: true is set,
            no change to any of the three screens' own files was needed. */}
        <Stack.Screen name="weekly-review" options={{ headerShown: true, title: 'Weekly review' }} />
        <Stack.Screen
          name="content-flywheel-connection"
          options={{ headerShown: true, title: 'Content Flywheel' }}
        />
        <Stack.Screen
          name="offer-analytics/[offerId]"
          options={{ headerShown: true, title: 'Offer analytics' }}
        />
        {/* Task 9.8 — community lifecycle UI, all gated by communities_v1
            (each route redirects back if reached while the flag is off).
            community/[id] uses a static fallback title only —
            CommunityDetailScreen sets the real one via
            navigation.setOptions() once loaded, the same pattern
            profile/[username] already uses. */}
        <Stack.Screen name="my-communities" options={{ headerShown: true, title: 'My communities' }} />
        <Stack.Screen name="create-community" options={{ headerShown: true, title: 'New community' }} />
        <Stack.Screen name="community/[id]" options={{ headerShown: true, title: 'Community' }} />
        {/* Task 4.4 — full-screen modal presentation, no native header: the
            screen (video-feed.tsx -> VideoFeedScreen -> VideoFeedCard) already
            owns its own full-screen UI and close (X) control. fullScreenModal
            (not 'modal') so the immersive feed covers the entire viewport on
            iOS rather than the inset page-sheet 'modal' renders there. */}
        <Stack.Screen name="video-feed" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack.Protected>

      {/* Not wrapped in Stack.Protected: legal documents must be readable
          before authentication (mid-signup), and modal presentation keeps
          the underlying screen — e.g. an in-progress sign-up form — mounted
          and its state intact. */}
      <Stack.Screen name="legal/[slug]" options={{ headerShown: true, presentation: 'modal' }} />

      {/* F10 — the app/+not-found.tsx file is Expo Router's built-in
          Unmatched-route customization point, and (verified empirically:
          removing this Stack.Screen still rendered it correctly) it's
          included automatically here too — routes not wrapped in
          Stack.Protected stay reachable regardless of whether they're
          explicitly declared. This entry isn't required for reachability;
          it exists only so the screen gets an explicit headerShown: false,
          matching how every other screen in this Stack sets its own
          options rather than relying on an inherited default. */}
      <Stack.Screen name="+not-found" options={{ headerShown: false }} />
    </Stack>
  );
}
