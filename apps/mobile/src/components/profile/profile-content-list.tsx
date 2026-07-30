import { Ionicons } from '@expo/vector-icons';
import type { FeedItem } from '@feedforward/shared';
import { FlashList } from '@shopify/flash-list';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ProfileGridTile } from '@/components/profile/profile-grid-tile';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfileFeed, type ProfileFeedSource } from '@/lib/use-profile-feed';

type ProfileTab = 'posts' | 'saved' | 'cheered';

const OWNER_TABS: readonly { key: ProfileTab; label: string }[] = [
  { key: 'posts', label: 'Posts' },
  { key: 'saved', label: 'Saved' },
  { key: 'cheered', label: 'Cheered' },
];

/**
 * The single content-history list, shared by the public profile route
 * (/profile/[username].tsx) and the signed-in user's own Profile tab
 * ((tabs)/profile.tsx) — one FlashList backed by useProfileFeed, so
 * neither screen owns a second copy of the list-rendering or the
 * pagination/loading/empty/error logic. `header` is the caller's own
 * profile-metadata block (avatar, name, bio, follow button or edit-
 * profile controls — whatever differs per screen); it renders inside
 * this FlashList's own ListHeaderComponent, followed immediately by the
 * status block, so the header stays visible and the empty/loading/error
 * states render beneath it rather than replacing the screen. This
 * FlashList is the screen's only scrolling owner — callers must not wrap
 * it in a ScrollView.
 *
 * `ownerTabs` adds Posts/Saved/Cheered tabs on the user's OWN profile only
 * (Saved and Cheered are private — never shown on someone else's profile).
 * Posts is backed by useProfileFeed today; Saved and Cheered are scaffolded
 * with their own empty states until their list RPCs land (a follow-up), so
 * the tab structure ships now and the data fills in without a UI change.
 * Communities is deferred to communities_v1 (currently off).
 */
export function ProfileContentList({
  authorId,
  contentIsAccessible,
  header,
  ownerTabs = false,
}: {
  authorId: string | null;
  contentIsAccessible: boolean;
  header: ReactNode;
  ownerTabs?: boolean;
}) {
  const theme = useTheme();
  const [tab, setTab] = useState<ProfileTab>('posts');

  // The active tab picks the feed source: Posts is this profile's own history
  // (author-scoped); Saved/Cheered are the caller's private bookmarks/likes
  // (auth.uid()-scoped, owner-only). Switching tabs re-fetches from scratch.
  const source: ProfileFeedSource =
    tab === 'saved'
      ? { type: 'saved' }
      : tab === 'cheered'
        ? { type: 'cheered' }
        : { type: 'author', authorId: contentIsAccessible ? authorId : null };

  const { items, isLoading, isLoadingMore, error, loadMore } = useProfileFeed(source);

  const data = contentIsAccessible && !isLoading && !error ? items : [];

  const tabBar = ownerTabs ? (
    <View style={styles.tabBar}>
      {OWNER_TABS.map((t) => {
        const active = tab === t.key;
        return (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={styles.tab}>
            <ThemedText type={active ? 'smallBold' : 'small'} themeColor={active ? 'text' : 'textSecondary'}>
              {t.label}
            </ThemedText>
            <View style={[styles.tabUnderline, { backgroundColor: active ? theme.accent : 'transparent' }]} />
          </Pressable>
        );
      })}
    </View>
  ) : null;

  const emptyText =
    ownerTabs && tab === 'saved'
      ? 'Posts you save will show up here.'
      : ownerTabs && tab === 'cheered'
        ? 'Posts you cheer will show up here.'
        : 'No posts yet.';

  const statusBlock = !contentIsAccessible ? (
    <View style={styles.status}>
      <Ionicons name="lock-closed-outline" size={22} color={theme.textSecondary} />
      <ThemedText type="default" themeColor="textSecondary" style={styles.statusText}>
        This account is private. Follow to see their posts.
      </ThemedText>
    </View>
  ) : isLoading ? (
    <View style={styles.status}>
      <ActivityIndicator />
    </View>
  ) : error ? (
    <View style={styles.status}>
      <ThemedText type="small" style={{ color: theme.error }}>
        {error}
      </ThemedText>
    </View>
  ) : data.length === 0 ? (
    <View style={styles.status}>
      <ThemedText type="default" themeColor="textSecondary" style={styles.statusText}>
        {emptyText}
      </ThemedText>
    </View>
  ) : null;

  const listHeader = (
    <View>
      {header}
      {tabBar}
      {statusBlock}
    </View>
  );

  return (
    <FlashList<FeedItem>
      // Two-column browse grid so a full history reads as a scannable wall of
      // tiles rather than one tall card per post — far less scrolling to find
      // a given post. The metadata + tabs header spans the full width above it.
      numColumns={2}
      data={data}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ProfileGridTile item={item} />}
      onEndReached={contentIsAccessible ? loadMore : undefined}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={listHeader}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
    />
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.one,
  },
  tabUnderline: {
    height: 2,
    alignSelf: 'stretch',
    borderRadius: 1,
  },
  status: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  statusText: {
    textAlign: 'center',
  },
  footer: {
    paddingVertical: Spacing.four,
  },
});
