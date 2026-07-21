import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/form/primary-button';
import { ProfileContentList } from '@/components/profile/profile-content-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';

/**
 * ProfileContentList's own FlashList is this screen's only scrolling
 * owner — the profile-metadata block below (avatar/name/bio/Edit profile)
 * is passed in as its ListHeaderComponent rather than sitting in a
 * separate ScrollView, so there's never a virtualized list nested inside
 * another vertical scroller.
 */
export default function ProfileScreen() {
  const theme = useTheme();
  const { profile } = useAuth();

  if (!profile) {
    // Guarded by RootNavigator: this tab only mounts once a profile exists.
    return null;
  }

  const header = (
    <View>
      <View style={styles.header}>
        <ThemedText type="smallBold">Profile</ThemedText>
        <Pressable
          onPress={() => router.push('/account-settings')}
          hitSlop={12}
          accessibilityLabel="Account settings"
          accessibilityRole="button">
          <Ionicons name="settings-outline" size={22} color={theme.text} />
        </Pressable>
      </View>

      <View style={styles.content}>
        <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="person" size={36} color={theme.textSecondary} />
        </View>

        <View style={styles.nameRow}>
          <ThemedText type="subtitle" style={styles.displayName}>
            {profile.display_name || profile.username}
          </ThemedText>
          {profile.is_private ? (
            <Ionicons name="lock-closed" size={16} color={theme.textSecondary} />
          ) : null}
        </View>
        <ThemedText type="default" themeColor="textSecondary">
          @{profile.username}
        </ThemedText>

        {profile.bio ? (
          <ThemedText type="default" style={styles.bio}>
            {profile.bio}
          </ThemedText>
        ) : null}

        <View style={styles.actions}>
          <PrimaryButton
            label="Edit profile"
            variant="secondary"
            onPress={() => router.push('/edit-profile')}
          />
        </View>
      </View>

      <View style={styles.sectionDivider} />
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <ProfileContentList authorId={profile.id} contentIsAccessible header={header} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  displayName: {
    fontSize: 22,
  },
  bio: {
    marginTop: Spacing.three,
    textAlign: 'center',
    maxWidth: 320,
  },
  actions: {
    marginTop: Spacing.four,
    alignSelf: 'stretch',
  },
  sectionDivider: {
    height: Spacing.four,
    alignSelf: 'stretch',
  },
});
