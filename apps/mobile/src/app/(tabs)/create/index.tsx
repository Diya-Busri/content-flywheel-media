import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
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
  route: '/create/post' | '/create/progress-update' | '/create/recommendation' | '/create/opportunity' | '/create/help-request';
};

/**
 * The single place that knows what's creatable — adding a kind later
 * (Opportunity, Help Request, etc.) is one more entry here plus its own
 * composer screen under this same create/ folder, never a redesign of
 * this list. See the Recommendation architecture plan's Create Hub
 * section for why this replaced the old single-purpose create.tsx (which
 * went straight to the Progress Update composer, provisional until a
 * second kind existed).
 */
const CREATABLE_ITEM_TYPES: readonly CreatableItemType[] = [
  {
    kind: 'post',
    label: 'Post',
    description: 'Share something with your followers — text, or text with one image.',
    icon: 'chatbox-outline',
    route: '/create/post',
  },
  {
    kind: 'progress_update',
    label: 'Progress Update',
    description: "Share what you did, ranked by relevance, not reactions.",
    icon: 'flag-outline',
    route: '/create/progress-update',
  },
  {
    kind: 'recommendation',
    label: 'Recommendation',
    description: 'Share something that helped you, for people working toward similar goals.',
    icon: 'bulb-outline',
    route: '/create/recommendation',
  },
  {
    kind: 'opportunity',
    label: 'Opportunity',
    description: 'Share a role, a project, or a collaboration with people working toward similar goals.',
    icon: 'briefcase-outline',
    route: '/create/opportunity',
  },
  {
    kind: 'help_request',
    label: 'Help Request',
    description: "Ask for help with something you're working on.",
    icon: 'help-buoy-outline',
    route: '/create/help-request',
  },
];

export default function CreateHubScreen() {
  const theme = useTheme();

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <ThemedText type="title">Create</ThemedText>
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            What do you want to share?
          </ThemedText>

          {CREATABLE_ITEM_TYPES.map((item) => (
            <Pressable
              key={item.kind}
              onPress={() => router.push(item.route)}
              accessibilityRole="button"
              style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <View style={[styles.iconCircle, { backgroundColor: theme.backgroundSelected }]}>
                <Ionicons name={item.icon} size={22} color={theme.accent} />
              </View>
              <View style={styles.rowText}>
                <ThemedText type="smallBold">{item.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {item.description}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
  },
  subtitle: {
    marginTop: Spacing.one,
    marginBottom: Spacing.four,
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
