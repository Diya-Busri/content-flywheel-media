import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { formatRelativeTime } from '@/components/feed/feed-item-header';
import { InitialAvatar } from '@/components/initial-avatar';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Notification } from '@/lib/notifications-context';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** One row per notification kind. */
export function NotificationRow({ notification }: { notification: Notification }) {
  const theme = useTheme();
  const isUnread = notification.read_at === null;
  const actorName = notification.actor?.display_name ?? notification.actor?.username ?? null;

  const { icon, iconColor, text, onPress } = describe(notification);

  return (
    <Surface onPress={onPress} elevated={isUnread} accessibilityLabel={text} style={styles.row}>
      {actorName ? (
        // The actor's avatar carries the "who", with a small coloured badge
        // for the "what" (like/comment/follow) — far more personal than a
        // bare kind icon. System notifications (no actor) keep the icon.
        <View style={styles.leading}>
          <InitialAvatar name={actorName} size={40} />
          <View
            style={[
              styles.kindBadge,
              { backgroundColor: iconColor ?? theme.accent, borderColor: isUnread ? theme.backgroundSelected : theme.backgroundElevated },
            ]}>
            <Ionicons name={icon} size={11} color="#fff" />
          </View>
        </View>
      ) : (
        <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name={icon} size={20} color={iconColor ?? theme.accent} />
        </View>
      )}
      <View style={styles.body}>
        <ThemedText type="default">{text}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatRelativeTime(notification.created_at)}
        </ThemedText>
      </View>
      {isUnread ? <View style={[styles.unreadDot, { backgroundColor: theme.accent }]} /> : null}
    </Surface>
  );
}

function describe(notification: Notification): {
  icon: IoniconName;
  iconColor?: string;
  text: string;
  onPress?: () => void;
} {
  switch (notification.kind) {
    case 'new_follower': {
      const name = notification.actor?.display_name ?? notification.actor?.username ?? 'Someone';
      return {
        icon: 'person-add-outline',
        text: `${name} started following you`,
        onPress: notification.actor ? () => router.push(`/profile/${notification.actor!.username}`) : undefined,
      };
    }
    case 'system':
      return {
        icon: 'megaphone-outline',
        text: notification.body ?? 'You have a system notification.',
      };
    case 'new_comment': {
      const name = notification.actor?.display_name ?? notification.actor?.username ?? 'Someone';
      return {
        icon: 'chatbubble-outline',
        text: `${name} commented on something you shared`,
        onPress: notification.feed_item_id
          ? () => router.push(`/comments/${notification.feed_item_id}`)
          : undefined,
      };
    }
    case 'new_like': {
      const name = notification.actor?.display_name ?? notification.actor?.username ?? 'Someone';
      // Same destination as new_follower — tapping "who noticed me" goes to
      // that person's profile (the one existing screen that cleanly answers
      // it). The flame + warm colour reuse the engagement row's own cheer
      // visual language so the notification reads as a cheer at a glance
      // (the reaction is stored as a "like" internally; only the wording is
      // reframed — see the Cheer reframe).
      return {
        icon: 'flame',
        iconColor: '#F59E0B',
        text: `${name} cheered your post`,
        onPress: notification.actor ? () => router.push(`/profile/${notification.actor!.username}`) : undefined,
      };
    }
    default:
      return {
        icon: 'chatbubble-outline',
        text: 'New comment.',
      };
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leading: {
    width: 40,
    height: 40,
  },
  kindBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
