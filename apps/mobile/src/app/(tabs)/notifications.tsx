import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FadeInView } from '@/components/fade-in-view';
import { PrimaryButton } from '@/components/form/primary-button';
import { NotificationRow } from '@/components/notifications/notification-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Notification } from '@/lib/notifications-context';
import { useNotifications } from '@/lib/notifications-context';

/**
 * Replaces the old static placeholder. Fetch-on-focus, not realtime or
 * continuous polling — see notifications-context.tsx's header comment.
 * Marking everything read happens here (on focus), not in the provider,
 * so simply holding unread state in memory (e.g. the tab badge ticking
 * up from a background poll) never silently marks itself read without
 * the user actually opening this screen.
 */
export default function NotificationsScreen() {
  const theme = useTheme();
  const { notifications, isLoading, isLoadingMore, hasMore, error, refresh, loadMore, markAllRead } = useNotifications();

  // markAllRead's identity changes every time notifications/unreadCount
  // change (fetchFirstPage always sets a freshly-built array, even when
  // the data is unchanged) — expo-router's useFocusEffect re-invokes its
  // callback whenever the callback's own identity changes while the
  // screen is still focused, so including markAllRead directly in the
  // dependency array below created a genuine infinite refresh loop. A
  // ref always holding the latest markAllRead breaks that loop without
  // changing behavior — refresh() itself stays stable (it only depends
  // on userId), so it's the only real dependency the focus effect needs.
  const markAllReadRef = useRef(markAllRead);
  useEffect(() => {
    markAllReadRef.current = markAllRead;
  }, [markAllRead]);

  useFocusEffect(
    useCallback(() => {
      refresh().then(() => markAllReadRef.current());
    }, [refresh])
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.titleRow}>
          <ThemedText type="title">Notifications</ThemedText>
        </View>

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error}
            </ThemedText>
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        ) : notifications.length === 0 ? (
          <FadeInView style={styles.center}>
            <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="notifications-outline" size={28} color={theme.accent} />
            </View>
            <ThemedText type="subtitle" style={styles.centerTitle}>
              No notifications yet
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              New followers and updates from Zolop will appear here.
            </ThemedText>
          </FadeInView>
        ) : (
          <FlashList<Notification>
            data={notifications}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => <NotificationRow notification={item} />}
            onEndReached={hasMore ? loadMore : undefined}
            onEndReachedThreshold={0.5}
            ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: {
    // Aligned to the notification rows' own edge (16) — the same single
    // screen-edge inset established on Discover (design-system candidate
    // DSC-1); this independently validates that rule on a second surface.
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  centerTitle: {
    textAlign: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  footer: {
    paddingVertical: Spacing.four,
  },
});
