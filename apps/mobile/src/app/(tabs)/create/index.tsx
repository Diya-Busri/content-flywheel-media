import { isFeatureEnabled } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type CreatableItemType = {
  kind: string;
  label: string;
  description: string;
  icon: IoniconName;
  route:
    | '/create/post'
    | '/create/progress-update'
    | '/create/recommendation'
    | '/create/opportunity'
    | '/create/help-request'
    | '/create/poll'
    | '/create/offer';
};

const POLLS_ENABLED = isFeatureEnabled('idea_polls_v1');
const OFFERS_ENABLED = isFeatureEnabled('offers_v1');

/**
 * Progress Update is the featured action — documenting meaningful progress
 * is central to Zolop's identity — but keeps its existing name, route, and
 * icon unchanged; only its description and visual weight differ from the
 * rest. Deliberately not a hero banner: same row shape, icon size, and
 * text scale as every other card, distinguished only by accent
 * border/background/icon color and slightly more spacing, so the other
 * four content types don't read as secondary.
 */
const FEATURED_ITEM: CreatableItemType = {
  kind: 'progress_update',
  label: 'Progress Update',
  description: "Document progress on a goal you're working toward.",
  icon: 'flag-outline',
  route: '/create/progress-update',
};

/**
 * The remaining kinds — adding one later is one more entry here plus its
 * own composer screen under this same create/ folder, never a redesign of
 * this list. Post's description is intentionally flag-agnostic ("media",
 * not "image or video") so it reads correctly whether video_posts_v1 is on
 * or off, without needing a conditional here — the actual video controls
 * live in create/post.tsx (Task 3.2), not this hub. Poll (Task 10.9) is
 * the one entry filtered out at render time when idea_polls_v1 is off,
 * rather than gating an unconditional description the way Post does —
 * unlike video support (an enhancement to an already-shippable kind),
 * nothing about Poll is reachable at all while its flag is disabled, so
 * hiding the entry entirely (matching Task 9.8's own communities_v1
 * route-redirect posture) is more accurate than showing a row that leads
 * nowhere.
 */
const SECONDARY_ITEM_TYPES: readonly CreatableItemType[] = [
  {
    kind: 'post',
    label: 'Post',
    description: 'Share a thought, idea or media.',
    icon: 'chatbox-outline',
    route: '/create/post',
  },
  {
    kind: 'recommendation',
    label: 'Recommendation',
    description: 'Recommend something that helped.',
    icon: 'bulb-outline',
    route: '/create/recommendation',
  },
  {
    kind: 'opportunity',
    label: 'Opportunity',
    description: 'Find collaborators or share an opportunity.',
    icon: 'briefcase-outline',
    route: '/create/opportunity',
  },
  {
    kind: 'help_request',
    label: 'Help Request',
    description: 'Ask the community for help.',
    icon: 'help-buoy-outline',
    route: '/create/help-request',
  },
  {
    kind: 'poll',
    label: 'Poll',
    description: 'Ask a yes/maybe/no/feedback question to validate an idea.',
    icon: 'bar-chart-outline',
    route: '/create/poll',
  },
  {
    kind: 'offer',
    label: 'Offer',
    description: 'List a service, product, or paid collaboration.',
    icon: 'pricetag-outline',
    route: '/create/offer',
  },
];

/**
 * The Create hub — CreateHubScreen, the sole navigation entry point for
 * content creation. Presentation-only: every route, RPC, composer screen,
 * and visibility rule this screen leads to is unchanged.
 */
export default function CreateHubScreen() {
  const theme = useTheme();

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="title">Create</ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            What do you want to share?
          </ThemedText>

          <Pressable
            onPress={() => router.push(FEATURED_ITEM.route)}
            accessibilityRole="button"
            style={[styles.featuredRow, { borderColor: theme.accent, backgroundColor: theme.backgroundSelected }]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.accent }]}>
              <Ionicons name={FEATURED_ITEM.icon} size={22} color={theme.accentForeground} />
            </View>
            <View style={styles.rowText}>
              <ThemedText type="smallBold">{FEATURED_ITEM.label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {FEATURED_ITEM.description}
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            More ways to share
          </ThemedText>

          {SECONDARY_ITEM_TYPES.filter(
            (item) => (item.kind !== 'poll' || POLLS_ENABLED) && (item.kind !== 'offer' || OFFERS_ENABLED)
          ).map((item) => (
            <Pressable
              key={item.kind}
              onPress={() => router.push(item.route)}
              accessibilityRole="button"
              style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElevated }]}>
              <View style={[styles.iconCircle, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name={item.icon} size={22} color={theme.accent} />
              </View>
              <View style={styles.rowText}>
                <ThemedText type="smallBold">{item.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {item.description}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          ))}

          {/* Not a creatable kind (so deliberately outside SECONDARY_ITEM_TYPES
              and its /create/* route union) — a compose-assist that answers
              "what should I make?", relocated here from Discover where it was
              off-purpose. Same row idiom, unchanged /ai-guidance route and
              behaviour. */}
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            Not sure what to share?
          </ThemedText>

          <Pressable
            onPress={() => router.push('/ai-guidance')}
            accessibilityRole="button"
            accessibilityLabel="Ask for guidance"
            style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElevated }]}>
            <View style={[styles.iconCircle, { backgroundColor: theme.backgroundSelected }]}>
              <Ionicons name="sparkles-outline" size={22} color={theme.accent} />
            </View>
            <View style={styles.rowText}>
              <ThemedText type="smallBold">Ask for guidance</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Get a quick pointer on your goals, what to post, and more.
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  subtitle: {
    marginTop: Spacing.one,
    marginBottom: Spacing.four,
  },
  featuredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: 16,
    padding: Spacing.four,
    marginBottom: Spacing.five,
    gap: Spacing.three,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    marginBottom: Spacing.two,
    gap: Spacing.three,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
