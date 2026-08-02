import type { CommunityChallenge } from '@feedforward/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { stashChallenge } from '@/lib/challenge-handoff';

/** yyyy-mm-dd → "Aug 6", parsed as a local date (not UTC) so it doesn't slip a day. */
function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * One challenge in a community's Challenges section: title, optional
 * description, its run and participant count, and a Join / Joined control.
 * Join is optimistic in the hook, so the button flips instantly; the card only
 * renders a brief spinner while the request is in flight.
 */
export function ChallengeCard({
  challenge,
  onJoin,
}: {
  challenge: CommunityChallenge;
  onJoin: (id: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);

  const count = challenge.participant_count;
  const meta = `${formatDay(challenge.starts_on)} – ${formatDay(challenge.ends_on)} · ${count} ${count === 1 ? 'person' : 'people'}`;

  async function handleJoin() {
    setBusy(true);
    await onJoin(challenge.id);
    setBusy(false);
  }

  return (
    <Surface style={styles.card}>
      <Pressable
        style={({ pressed }) => [styles.body, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => {
          stashChallenge(challenge);
          router.push({ pathname: '/challenge/[id]', params: { id: challenge.id } });
        }}
        accessibilityRole="button"
        accessibilityLabel={`Open ${challenge.title}`}>
        <ThemedText type="smallBold">{challenge.title}</ThemedText>
        {challenge.description ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {challenge.description}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textSecondary">
          {meta}
        </ThemedText>
      </Pressable>
      {challenge.joined ? (
        <Pressable
          onPress={() => router.push({ pathname: '/create/progress-update', params: { challengeId: challenge.id } })}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Log today for ${challenge.title}`}
          style={({ pressed }) => [styles.logButton, { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 }]}>
          <ThemedText type="smallBold" style={styles.logLabel}>
            Log today
          </ThemedText>
        </Pressable>
      ) : (
        <Pressable
          onPress={handleJoin}
          disabled={busy}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Join ${challenge.title}`}
          style={({ pressed }) => [styles.joinButton, { borderColor: theme.accent, opacity: pressed ? 0.6 : 1 }]}>
          {busy ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.accent }}>
              Join
            </ThemedText>
          )}
        </Pressable>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  joinButton: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  logButton: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  logLabel: {
    color: '#FFFFFF',
  },
});
