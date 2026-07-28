import { isFeatureEnabled, supportsBrandLogo } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { AccountModeBadge } from '@/components/profile/account-mode-badge';
import { FollowCounts } from '@/components/profile/follow-counts';
import { ProfileContentList } from '@/components/profile/profile-content-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BrandGradient, Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';
import { confirmDestructiveAction } from '@/lib/confirm-action';
import { useBlockUser } from '@/lib/use-blocks';
import { useFollowCounts } from '@/lib/use-follow-counts';
import { useProfile } from '@/lib/use-profile';
import { getProfileMediaUrl } from '@/lib/use-profile-media';
import { openProfileLink } from '@/lib/use-profile-links';

const AVATAR_UI_ENABLED = isFeatureEnabled('profile_customisation_v1');

/**
 * The public profile route anticipated by feed-item-header.tsx's own
 * comment since Phase 1's plan was written. Content visibility reuses
 * feed_items_is_visible_to() unchanged via get_profile_feed — a viewer
 * sees exactly what they'd also see in their own feed, never more.
 */
export default function PublicProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const navigation = useNavigation();
  const theme = useTheme();

  const { profile, followStatus, isSelf, isLoading, isMutating, error, refresh, follow, unfollow } =
    useProfile(username);
  const { blockUser } = useBlockUser();
  const [isBlocking, setIsBlocking] = useState(false);
  const { isOnline } = useNetworkStatus();
  const {
    followerCount,
    followingCount,
    isLoading: isFollowCountsLoading,
    refresh: refreshFollowCounts,
  } = useFollowCounts(profile?.id ?? null);

  // A private account's content is never visible to a non-follower under
  // feed_items_is_visible_to() regardless — this just avoids firing the
  // query at all for that case, and lets ProfileContentList's own status
  // block explain why, rather than showing a generic "no posts yet" that
  // would be misleading.
  const contentIsAccessible = Boolean(profile) && (isSelf || !profile!.is_private || followStatus === 'accepted');

  useLayoutEffect(() => {
    if (profile) {
      navigation.setOptions({ title: profile.display_name ?? profile.username });
    }
  }, [navigation, profile]);

  async function handleBlock() {
    if (!profile) return;
    const confirmed = await confirmDestructiveAction({
      title: `Block @${profile.username}?`,
      message: 'They will no longer be able to see your profile or content, or contact you.',
      confirmLabel: 'Block',
    });
    if (!confirmed) return;
    if (!isOnline) {
      Alert.alert("You're offline", 'Connect to the internet to block this account.');
      return;
    }
    setIsBlocking(true);
    const result = await blockUser(profile.id);
    setIsBlocking(false);
    if (!result.ok) {
      Alert.alert('Could not block this account', result.error);
      return;
    }
    // The profile no longer resolves for either party once blocked (see
    // get_profile_by_username's own comment) — nothing left to show here.
    router.replace('/(tabs)');
  }

  async function handleFollowToggle() {
    if (!isOnline) return;
    const result = followStatus === 'none' ? await follow() : await unfollow();
    // F10 — the two counts live in their own hook/RPC, separate from
    // useProfile's own follow()/unfollow(), so a successful mutation
    // needs its own explicit refresh here rather than piggybacking on
    // useProfile's internal reload.
    if (result.ok) refreshFollowCounts();
  }

  function handleReport() {
    if (!profile) return;
    router.push({ pathname: '/report', params: { kind: 'user', targetId: profile.id } });
  }

  function showMoreActions() {
    if (!profile) return;
    Alert.alert(profile.display_name ?? profile.username, undefined, [
      { text: `Report @${profile.username}`, onPress: handleReport },
      { text: `Block @${profile.username}`, style: 'destructive', onPress: handleBlock },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  if (isLoading) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (error || !profile) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
              {error ?? 'This profile could not be found.'}
            </ThemedText>
            {/* F4 (Year 1.5 frontend audit) — refresh() already existed on
                useProfile; this screen just never called it. Matches F2's
                (Discover) and F3's (composers) own retry pattern. */}
            <PrimaryButton label="Try again" variant="secondary" onPress={refresh} />
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  const authorName = profile.display_name ?? profile.username;
  const initial = authorName.charAt(0).toUpperCase();
  const avatarUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile.avatar_path) : null;
  const bannerUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile.banner_path) : null;
  // Task 8.4 — activates the logo rendering Task 8.3 deferred here:
  // profile (ProfileWithLinks) now carries account_mode, so this screen
  // can finally gate correctly. Same posture as (tabs)/profile.tsx: gated
  // only by supportsBrandLogo, never by creator_business_modes_v1, and
  // never rendered for 'personal' even if brand_logo_path holds a value
  // from a prior creator/business period.
  const logoEligible = supportsBrandLogo(profile.account_mode);
  const logoUrl = logoEligible ? getProfileMediaUrl(profile.brand_logo_path) : null;

  const header = (
    <View>
      {/* No fallback artwork when absent — the section simply doesn't
          render, unlike avatar's initial-letter fallback. */}
      {bannerUrl ? (
        <Image source={{ uri: bannerUrl }} style={styles.banner} contentFit="cover" />
      ) : (
        <LinearGradient
          colors={[...BrandGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.banner, styles.bannerFallback]}
        />
      )}

      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: theme.backgroundElement, borderColor: theme.borderStrong }]}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <ThemedText type="title" style={styles.avatarInitial}>
              {initial}
            </ThemedText>
          )}
        </View>

        {/* No fallback art when absent or ineligible — same posture as
            banner (unlike avatar's initial-letter fallback). */}
        {logoUrl ? (
          <Image source={{ uri: logoUrl }} style={styles.logo} contentFit="cover" accessibilityLabel="Profile logo" />
        ) : null}

        <View style={styles.nameRow}>
          <ThemedText type="subtitle" style={styles.displayName}>
            {authorName}
          </ThemedText>
          {profile.is_private ? <Ionicons name="lock-closed" size={16} color={theme.textSecondary} /> : null}
        </View>
        <ThemedText type="default" themeColor="textSecondary">
          @{profile.username}
        </ThemedText>

        <FollowCounts followerCount={followerCount} followingCount={followingCount} isLoading={isFollowCountsLoading} />

        <AccountModeBadge mode={profile.account_mode} />

        {profile.bio ? (
          <ThemedText type="default" style={styles.bio}>
            {profile.bio}
          </ThemedText>
        ) : null}

        {!isSelf && !isOnline ? (
          <OfflineNotice message="You're offline. Connect to the internet to follow or block this account." />
        ) : null}

        {!isSelf ? (
          <View style={styles.actionsRow}>
            <View style={styles.actions}>
              <PrimaryButton
                label={followStatus === 'accepted' ? 'Following' : followStatus === 'pending' ? 'Requested' : 'Follow'}
                variant={followStatus === 'none' ? 'primary' : 'secondary'}
                isLoading={isMutating}
                disabled={!isOnline}
                onPress={handleFollowToggle}
              />
            </View>
            <Pressable
              onPress={showMoreActions}
              disabled={isBlocking}
              accessibilityRole="button"
              accessibilityLabel="More actions"
              style={[styles.moreButton, { borderColor: theme.border }]}>
              <Ionicons name="ellipsis-horizontal" size={20} color={theme.text} />
            </Pressable>
          </View>
        ) : null}

        {AVATAR_UI_ENABLED && profile.links.length > 0 ? (
          <View style={styles.linksList}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              Offers
            </ThemedText>
            {profile.links.map((link) => (
              <Pressable
                key={link.id}
                // A failed open is silently ignored here — a broken link
                // isn't worth interrupting the viewer with an alert.
                onPress={() => openProfileLink(link.url)}
                accessibilityRole="link">
                <ThemedText type="default" themeColor="accent">
                  {link.label || link.url}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.sectionDivider} />
      </View>
    </View>
  );

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ProfileContentList authorId={profile.id} contentIsAccessible={contentIsAccessible} header={header} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  centerText: {
    textAlign: 'center',
  },
  banner: {
    width: '100%',
    aspectRatio: 3,
  },
  bannerFallback: {
    // Dimmed so the brand gradient reads as a subtle branded strip against
    // the dark page, not a loud rainbow (mirrors the prototype's opacity-40).
    opacity: 0.4,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
    overflow: 'hidden',
    // Slice 2B — subtle neutral ring for definition (borderColor set inline
    // from theme.borderStrong). Border-box, so the avatar stays 88px.
    borderWidth: 2,
  },
  avatarImage: {
    width: 88,
    height: 88,
  },
  avatarInitial: {
    fontSize: 32,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 8,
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
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.four,
    alignSelf: 'stretch',
  },
  actions: {
    flex: 1,
  },
  linksList: {
    marginTop: Spacing.three,
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: Spacing.one,
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionDivider: {
    height: Spacing.four,
    alignSelf: 'stretch',
  },
});
