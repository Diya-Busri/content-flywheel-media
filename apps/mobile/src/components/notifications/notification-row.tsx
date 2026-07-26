import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatRelativeTime } from '@/components/feed/feed-item-header';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Notification } from '@/lib/notifications-context';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** One row per notification kind. */
export function NotificationRow({ notification }: { notification: Notification }) {
  const theme = useTheme();
  const isUnread = notification.read_at === null;

  const { icon, iconColor, text, onPress } = describe(notification);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[styles.row, { borderColor: theme.border, backgroundColor: isUnread ? theme.backgroundSelected : theme.background }]}>
      <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name={icon} size={20} color={iconColor ?? theme.accent} />
      </View>
      <View style={styles.body}>
        <ThemedText type="default">{text}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatRelativeTime(notification.created_at)}
        </ThemedText>
      </View>
      {isUnread ? <View style={[styles.unreadDot, { backgroundColor: theme.accent }]} /> : null}
    </Pressable>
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
      // it). The heart + like-red colour reuse the engagement row's own
      // like visual language so the notification reads as a like at a glance.
      return {
        icon: 'heart',
        iconColor: '#FF6B6B',
        text: `${name} liked your post`,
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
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
