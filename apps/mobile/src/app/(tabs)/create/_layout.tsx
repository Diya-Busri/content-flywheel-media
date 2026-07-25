import { Stack } from 'expo-router';

/**
 * The hub (index) is a tab root, same posture as every other (tabs)
 * screen — no native header. Each composer is reached by pushing on top
 * of it, so it gets a native header with an auto back button + title,
 * matching the app's established convention for every other pushed detail
 * screen (edit-profile, account-settings, goal-details, etc. in the root
 * _layout.tsx) rather than inventing a custom in-content back button.
 */
export default function CreateLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="post" options={{ headerShown: true, title: 'Post' }} />
      <Stack.Screen name="progress-update" options={{ headerShown: true, title: 'Progress Update' }} />
      <Stack.Screen name="recommendation" options={{ headerShown: true, title: 'Recommendation' }} />
      <Stack.Screen name="opportunity" options={{ headerShown: true, title: 'Opportunity' }} />
      <Stack.Screen name="help-request" options={{ headerShown: true, title: 'Help Request' }} />
      {/* F3 (Year 1.5 frontend audit) — poll/offer previously had no entry
          here, so each fell back to this Stack's own default (no explicit
          screenOptions set on it, so headerShown defaults to true) with an
          auto-generated title instead of a clean one. Explicit entries
          bring them in line with every sibling composer. */}
      <Stack.Screen name="poll" options={{ headerShown: true, title: 'Poll' }} />
      <Stack.Screen name="offer" options={{ headerShown: true, title: 'Offer' }} />
    </Stack>
  );
}
