import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedItemCard } from '@/components/feed/feed-item-card';
import { PersonResultRow } from '@/components/search/person-result-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSearch } from '@/lib/use-search';

/**
 * Replaces the old static placeholder — basic search over people and
 * feed content, first page only, no ranking beyond the server's own
 * username-order/recency default (see search_users/search_feed_items).
 */
export default function DiscoverScreen() {
  const theme = useTheme();
  const { query, setQuery, people, content, isSearching, error, hasSearched } = useSearch();

  const hasQuery = query.trim().length > 0;
  const hasResults = people.length > 0 || content.length > 0;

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
            />
            {hasQuery ? (
              <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/ai-guidance')}
          accessibilityRole="button"
          style={[styles.guidanceRow, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.guidanceIconCircle, { backgroundColor: theme.backgroundSelected }]}>
            <Ionicons name="sparkles-outline" size={18} color={theme.accent} />
          </View>
          <View style={styles.guidanceText}>
            <ThemedText type="smallBold">Ask for guidance</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Get a quick pointer on your goals, what to post, and more.
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
        </Pressable>

        {!hasQuery ? (
          <View style={styles.center}>
            <View style={[styles.iconCircle, { backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="compass-outline" size={28} color={theme.accent} />
            </View>
            <ThemedText type="subtitle" style={styles.centerTitle}>
              Discover
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              Search for people or posts, progress updates and recommendations.
            </ThemedText>
          </View>
        ) : isSearching && !hasSearched ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <ThemedText type="small" style={styles.errorText}>
              {error}
            </ThemedText>
          </View>
        ) : !hasResults ? (
          <View style={styles.center}>
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              No results for &ldquo;{query.trim()}&rdquo;.
            </ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.results} keyboardShouldPersistTaps="handled">
            {people.length > 0 ? (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  People
                </ThemedText>
                {people.map((person) => (
                  <PersonResultRow key={person.id} profile={person} />
                ))}
              </View>
            ) : null}

            {content.length > 0 ? (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Content
                </ThemedText>
                {content.map((item) => (
                  <FeedItemCard key={item.id} item={item} isActive={false} />
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchBarWrapper: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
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
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    marginHorizontal: Spacing.four,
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
    marginBottom: Spacing.two,
    textAlign: 'center',
  },
  centerText: {
    textAlign: 'center',
    maxWidth: 280,
  },
  errorText: {
    color: '#FF6B6B',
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
    paddingHorizontal: Spacing.four,
    marginBottom: Spacing.two,
  },
});
