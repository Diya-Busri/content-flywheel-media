import { isFeatureEnabled } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { CommunityResultRow } from '@/components/search/community-result-row';
import { PersonResultRow } from '@/components/search/person-result-row';
import { PrimaryButton } from '@/components/form/primary-button';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSearch } from '@/lib/use-search';
import { useSuggestedAccounts } from '@/lib/use-suggested-accounts';

// Task 4.4 — gates the drill-in row into the dedicated video feed. Off by
// default: with this false the row is absent entirely, not present-but-
// disabled, and Discover is unchanged from before Task 4.4. The route
// itself (app/video-feed.tsx) still carries its own independent flag
// check as defence in depth.
const VIDEO_FEED_ENABLED = isFeatureEnabled('video_feed_v1');
// Task 13.2 — gates the Communities search results section only. Off by
// default: with this false, useSearch() never requests communities at
// all, and Discover is unchanged from before Phase 13.
const DISCOVERY_V2_ENABLED = isFeatureEnabled('discovery_v2');
// Browse is a hub *preview*, not a feed — it shows only the top few ranked
// items from get_opportunity_feed's (unchanged) first page so it reads as a
// module snippet alongside Suggested Accounts, never a second feed. No
// expand/See-all/new screen: the ranking surfaces the best candidates, and
// Search + refresh remain the exhaustive paths (a dedicated Browse screen is
// future, out-of-scope work).
const BROWSE_PREVIEW_COUNT = 3;
// Suggested Accounts is a hub preview too — capped so the people module stays
// a bounded snippet (like Browse) rather than dominating the hub when the RPC
// returns its full page. UI-only slice of the top-ranked accounts (ranking
// unchanged); matches BROWSE_PREVIEW_COUNT so both content modules preview an
// equal count.
const SUGGESTED_PREVIEW_COUNT = 3;

/**
 * Replaces the old static placeholder — basic search over people and
 * feed content, first page only, no ranking beyond the server's own
 * username-order/recency default (see search_users/search_feed_items).
 *
 * Frontend audit F2 (Year 1.5): retry-capable errors, offline awareness,
 * per-category empty states, an honest "first page only" signal, and a
 * loading affordance that doesn't let a re-search show fully-opaque
 * stale results. Offline behaviour is deliberately non-automatic — see
 * useSearch()'s own comment: reconnecting only clears the offline
 * banner, it never re-fires a search on its own. The user retries
 * explicitly via the Try again button (same action in every state that
 * has one) or by editing the query.
 */
export default function DiscoverScreen() {
  const theme = useTheme();
  const {
    query,
    setQuery,
    people,
    content,
    communities,
    isSearching,
    error,
    hasSearched,
    isOnline,
    retry,
    resultLimit,
    browseItems,
    isBrowseLoading,
    browseError,
    hasBrowsed,
    retryBrowse,
  } = useSearch();
  // People-discovery module of the V1 Discover hub — a screen-scoped fetch
  // over the existing get_suggested_accounts RPC, independent of Home's
  // feed-context copy (see use-suggested-accounts.ts).
  const { accounts: suggestedAccounts } = useSuggestedAccounts();

  const hasQuery = query.trim().length > 0;
  const hasResults = people.length > 0 || content.length > 0 || communities.length > 0;
  const showCommunities = DISCOVERY_V2_ENABLED;

  // Announce the settled outcome once, for a screen-reader user who can't
  // see the visual state change — mirrors this being the one thing about
  // a search's result that isn't otherwise conveyed by focus position.
  // Only fires on genuine transitions (isSearching going false, or the
  // offline banner appearing/disappearing), not on every keystroke.
  const lastAnnouncedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hasQuery) {
      lastAnnouncedRef.current = null;
      return;
    }
    if (!isOnline) {
      const message = 'You are offline. Search results may be out of date.';
      if (lastAnnouncedRef.current !== message) {
        AccessibilityInfo.announceForAccessibility(message);
        lastAnnouncedRef.current = message;
      }
      return;
    }
    if (isSearching) return;
    if (!hasSearched) return;
    const resultCount = people.length + content.length + communities.length;
    const message = error
      ? `Search failed: ${error}`
      : resultCount === 0
        ? 'No results found.'
        : `${resultCount} result${resultCount === 1 ? '' : 's'} found.`;
    if (lastAnnouncedRef.current !== message) {
      AccessibilityInfo.announceForAccessibility(message);
      lastAnnouncedRef.current = message;
    }
  }, [hasQuery, isOnline, isSearching, hasSearched, error, people.length, content.length, communities.length]);

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.searchBarWrapper}>
          <View style={[styles.searchBar, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="search" size={18} color={theme.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search people and posts"
              placeholderTextColor={theme.textSecondary}
              style={[styles.searchInput, { color: theme.text }]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search"
            />
            {isSearching ? (
              <ActivityIndicator testID="discover-search-indicator" size="small" color={theme.textSecondary} />
            ) : null}
            {hasQuery ? (
              <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {VIDEO_FEED_ENABLED ? (
          <Surface
            onPress={() => router.push('/video-feed')}
            accessibilityLabel="Watch videos"
            style={styles.guidanceRow}>
            <View style={[styles.guidanceIconCircle, { backgroundColor: theme.backgroundSelected }]}>
              <Ionicons name="play-circle-outline" size={18} color={theme.accent} />
            </View>
            <View style={styles.guidanceText}>
              <ThemedText type="smallBold">Watch videos</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                A full-screen feed of video posts from across Zolop.
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </Surface>
        ) : null}

        {!hasQuery ? (
          // F10 (Launch Blocker 1) — replaces the old static icon+text
          // placeholder with a real, ranked browse list for the five
          // kinds that never reach Home (recommendation/opportunity/
          // help_request/poll/offer), reusing get_opportunity_feed's own
          // scoring and the shared FeedItemCard renderer. Search itself
          // (the `else` branch below) is completely untouched.
          isBrowseLoading && !hasBrowsed ? (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          ) : browseError ? (
            <View style={styles.center}>
              <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
              <ThemedText type="default" style={[styles.centerText, { color: theme.error }]}>
                {browseError}
              </ThemedText>
              <PrimaryButton label="Try again" onPress={retryBrowse} />
            </View>
          ) : browseItems.length === 0 ? (
            <View style={styles.center}>
              <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="compass-outline" size={28} color={theme.accent} />
              </View>
              <ThemedText type="subtitle" style={styles.centerTitle}>
                Discover
              </ThemedText>
              <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                Nothing to browse yet. Search for people or posts, progress updates and recommendations.
              </ThemedText>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.results} keyboardShouldPersistTaps="handled">
              {!isOnline ? (
                <View style={[styles.offlineBanner, { backgroundColor: theme.backgroundElement }]}>
                  <Ionicons name="cloud-offline-outline" size={16} color={theme.textSecondary} />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.offlineBannerText}>
                    You&apos;re offline. Results below may be out of date.
                  </ThemedText>
                </View>
              ) : null}
              {/* V1 Discover hub — the people-discovery module, above Browse
                  so "who to follow" leads the hub. Shown only when there are
                  suggestions (mirrors FeedEmptyState's own present-or-absent
                  posture); a failed/empty/offline fetch simply omits it, and
                  the hub's existing offline banner above still applies.
                  Navigate-only PersonResultRow reuse — no follow affordance,
                  since the follow-capable row is private to feed-empty-state
                  and coupled to Home's feed-context. */}
              {suggestedAccounts.length > 0 ? (
                <View style={styles.section}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                    Suggested accounts
                  </ThemedText>
                  {suggestedAccounts.slice(0, SUGGESTED_PREVIEW_COUNT).map((account) => (
                    <PersonResultRow key={account.id} profile={account} />
                  ))}
                </View>
              ) : null}
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Browse
                </ThemedText>
                {browseItems.slice(0, BROWSE_PREVIEW_COUNT).map((item) => (
                  <FeedItemCard key={item.id} item={item} isActive={false} onDeleted={retryBrowse} />
                ))}
              </View>
            </ScrollView>
          )
        ) : (
          <>
            {isOnline ? null : (
              <View style={[styles.offlineBanner, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="cloud-offline-outline" size={16} color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.offlineBannerText}>
                  You&apos;re offline. Results below may be out of date.
                </ThemedText>
              </View>
            )}

            {!isOnline && !hasSearched ? (
              <View style={styles.center}>
                <Ionicons name="cloud-offline-outline" size={40} color={theme.error} />
                <ThemedText type="subtitle" style={styles.centerTitle}>
                  You&apos;re offline
                </ThemedText>
                <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                  Connect to the internet to search. Your search for &ldquo;{query.trim()}&rdquo; is saved — tap
                  Try again once you&apos;re back online.
                </ThemedText>
                <PrimaryButton label="Try again" onPress={retry} />
              </View>
            ) : isSearching && !hasSearched ? (
              <View style={styles.center}>
                <ActivityIndicator />
              </View>
            ) : error ? (
              <View style={styles.center}>
                <Ionicons name="alert-circle-outline" size={40} color={theme.error} />
                <ThemedText type="default" style={[styles.centerText, { color: theme.error }]}>
                  {error}
                </ThemedText>
                <PrimaryButton label="Try again" onPress={retry} />
              </View>
            ) : !hasResults ? (
              <View style={styles.center}>
                <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                  No results for &ldquo;{query.trim()}&rdquo;.
                </ThemedText>
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.results} keyboardShouldPersistTaps="handled">
                <View style={styles.section}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                    People
                  </ThemedText>
                  {people.length > 0 ? (
                    <>
                      {people.map((person) => (
                        <PersonResultRow key={person.id} profile={person} />
                      ))}
                      {people.length === resultLimit ? (
                        <ThemedText type="small" themeColor="textSecondary" style={styles.limitNote}>
                          Showing top {resultLimit} results — refine your search to narrow this down.
                        </ThemedText>
                      ) : null}
                    </>
                  ) : (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.categoryEmptyText}>
                      No people found.
                    </ThemedText>
                  )}
                </View>

                <View style={styles.section}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                    Content
                  </ThemedText>
                  {content.length > 0 ? (
                    <>
                      {content.map((item) => (
                        <FeedItemCard key={item.id} item={item} isActive={false} onDeleted={retry} />
                      ))}
                      {content.length === resultLimit ? (
                        <ThemedText type="small" themeColor="textSecondary" style={styles.limitNote}>
                          Showing top {resultLimit} results — refine your search to narrow this down.
                        </ThemedText>
                      ) : null}
                    </>
                  ) : (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.categoryEmptyText}>
                      No content found.
                    </ThemedText>
                  )}
                </View>

                {showCommunities ? (
                  <View style={styles.section}>
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                      Communities
                    </ThemedText>
                    {communities.length > 0 ? (
                      <>
                        {communities.map((community) => (
                          <CommunityResultRow key={community.id} community={community} />
                        ))}
                        {communities.length === resultLimit ? (
                          <ThemedText type="small" themeColor="textSecondary" style={styles.limitNote}>
                            Showing top {resultLimit} results — refine your search to narrow this down.
                          </ThemedText>
                        ) : null}
                      </>
                    ) : (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.categoryEmptyText}>
                        No communities found.
                      </ThemedText>
                    )}
                  </View>
                ) : null}
              </ScrollView>
            )}
          </>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

// Discover's single screen-edge inset — aligned to the feed card's own edge
// (FeedCardInset = 16, which feed-media's width is coordinated with) and to
// the web reference's px-4 container, so the search bar, section labels, rows
// and cards all share one left/right edge instead of drifting between 16 and
// 24. Candidate for promotion to a shared token once Notifications/Profile
// (Phase 0.2/0.3) confirm the same rule applies there.
const SCREEN_INSET = Spacing.three;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchBarWrapper: {
    paddingHorizontal: SCREEN_INSET,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    height: 44,
    gap: Spacing.two,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  guidanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    marginHorizontal: SCREEN_INSET,
    marginBottom: Spacing.three,
    gap: Spacing.three,
  },
  guidanceIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidanceText: {
    flex: 1,
    gap: 2,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  iconCircle: {
    height: 56,
    width: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  centerTitle: {
    fontSize: 22,
    textAlign: 'center',
  },
  centerText: {
    textAlign: 'center',
    maxWidth: 280,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: SCREEN_INSET,
    marginBottom: Spacing.three,
    padding: Spacing.two,
    borderRadius: 10,
  },
  offlineBannerText: {
    flex: 1,
  },
  results: {
    paddingBottom: Spacing.six,
  },
  section: {
    marginBottom: Spacing.four,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: SCREEN_INSET,
    marginBottom: Spacing.two,
  },
  categoryEmptyText: {
    paddingHorizontal: SCREEN_INSET,
  },
  limitNote: {
    paddingHorizontal: SCREEN_INSET,
    marginTop: Spacing.one,
  },
});
