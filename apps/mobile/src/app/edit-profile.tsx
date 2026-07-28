import { ACCOUNT_MODES, isFeatureEnabled, supportsBrandLogo, type AccountMode } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth-context';
import { confirmDestructiveAction } from '@/lib/confirm-action';
import { getProfileMediaUrl, useAvatar, useBanner, useBrandLogo } from '@/lib/use-profile-media';
import { useProfileLinks } from '@/lib/use-profile-links';

const AVATAR_UI_ENABLED = isFeatureEnabled('profile_customisation_v1');
// Gates the selector (and therefore the ability to change mode) only —
// AccountModeBadge and logo activation elsewhere are deliberately not
// gated by this flag, since they represent already-persisted data. See
// feature-flags.ts's own comment on this boundary.
const MODE_SELECTION_ENABLED = isFeatureEnabled('creator_business_modes_v1');
const MAX_LINKS = 5;

export default function EditProfileScreen() {
  const theme = useTheme();
  const { profile, updateProfile } = useAuth();
  const { uploadAvatar, removeAvatar } = useAvatar();
  const { uploadBanner, removeBanner } = useBanner();
  const { uploadBrandLogo, removeBrandLogo } = useBrandLogo();
  const { links, addLink, updateLink, removeLink, moveLink } = useProfileLinks();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [isPrivate, setIsPrivate] = useState(profile?.is_private ?? false);
  const [accountMode, setAccountMode] = useState<AccountMode>(profile?.account_mode ?? 'personal');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAvatarBusy, setIsAvatarBusy] = useState(false);
  const [isBannerBusy, setIsBannerBusy] = useState(false);
  const [isLogoBusy, setIsLogoBusy] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [linksError, setLinksError] = useState<string | null>(null);
  const [isAddingLink, setIsAddingLink] = useState(false);
  // When set, the shared offer form edits this offer instead of adding a new
  // one — the same "one composer, two modes" pattern the comments screen uses.
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const { isOnline } = useNetworkStatus();
  const { isShowingSuccess, showSuccess } = usePublishSuccess();

  const avatarUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile?.avatar_path) : null;
  const bannerUrl = AVATAR_UI_ENABLED ? getProfileMediaUrl(profile?.banner_path) : null;
  // Gated only by account_mode, deliberately independent of
  // profile_customisation_v1 — that flag belongs to the earlier profile-
  // customisation rollout, not to Phase 8. Every profile defaults to
  // 'personal' (Task 8.1) and nothing can change that yet (Task 8.4), so
  // this is naturally unavailable to everyone until then.
  const logoEligible = profile ? supportsBrandLogo(profile.account_mode) : false;
  const logoUrl = logoEligible ? getProfileMediaUrl(profile?.brand_logo_path) : null;

  async function handleAvatarUpload() {
    setIsAvatarBusy(true);
    const result = await uploadAvatar();
    setIsAvatarBusy(false);
    if (!result.ok) {
      Alert.alert('Could not update avatar', result.error);
    }
  }

  async function handleAvatarRemove() {
    const confirmed = await confirmDestructiveAction({ title: 'Remove avatar?' });
    if (!confirmed) return;
    setIsAvatarBusy(true);
    const result = await removeAvatar();
    setIsAvatarBusy(false);
    if (!result.ok) {
      Alert.alert('Could not remove avatar', result.error);
    }
  }

  async function handleBannerUpload() {
    setIsBannerBusy(true);
    const result = await uploadBanner();
    setIsBannerBusy(false);
    if (!result.ok) {
      Alert.alert('Could not update banner', result.error);
    }
  }

  async function handleBannerRemove() {
    const confirmed = await confirmDestructiveAction({ title: 'Remove banner?' });
    if (!confirmed) return;
    setIsBannerBusy(true);
    const result = await removeBanner();
    setIsBannerBusy(false);
    if (!result.ok) {
      Alert.alert('Could not remove banner', result.error);
    }
  }

  async function handleLogoUpload() {
    setIsLogoBusy(true);
    const result = await uploadBrandLogo();
    setIsLogoBusy(false);
    if (!result.ok) {
      Alert.alert('Could not update logo', result.error);
    }
  }

  async function handleLogoRemove() {
    const confirmed = await confirmDestructiveAction({ title: 'Remove logo?' });
    if (!confirmed) return;
    setIsLogoBusy(true);
    const result = await removeBrandLogo();
    setIsLogoBusy(false);
    if (!result.ok) {
      Alert.alert('Could not remove logo', result.error);
    }
  }

  async function handleAddLink() {
    setLinksError(null);
    setIsAddingLink(true);
    const result = await addLink({ url: newLinkUrl, label: newLinkLabel });
    setIsAddingLink(false);
    if (!result.ok) {
      setLinksError(result.error);
      return;
    }
    setNewLinkUrl('');
    setNewLinkLabel('');
  }

  function handleStartEditLink(link: { id: string; url: string; label: string | null }) {
    setEditingLinkId(link.id);
    setNewLinkUrl(link.url);
    setNewLinkLabel(link.label ?? '');
    setLinksError(null);
  }

  function handleCancelEditLink() {
    setEditingLinkId(null);
    setNewLinkUrl('');
    setNewLinkLabel('');
    setLinksError(null);
  }

  async function handleUpdateLink() {
    if (!editingLinkId) return;
    setLinksError(null);
    setIsAddingLink(true);
    const result = await updateLink(editingLinkId, { url: newLinkUrl, label: newLinkLabel });
    setIsAddingLink(false);
    if (!result.ok) {
      setLinksError(result.error);
      return;
    }
    setEditingLinkId(null);
    setNewLinkUrl('');
    setNewLinkLabel('');
  }

  async function handleRemoveLink(id: string) {
    const result = await removeLink(id);
    if (!result.ok) {
      Alert.alert('Could not remove offer', result.error);
    }
  }

  async function handleMoveLink(id: string, direction: 'up' | 'down') {
    const result = await moveLink(id, direction);
    if (!result.ok) {
      Alert.alert('Could not reorder offers', result.error);
    }
  }

  async function handleSave() {
    setFormError(null);
    if (!isOnline) {
      setFormError("You're offline. Connect to the internet to save your changes.");
      return;
    }
    setIsSubmitting(true);
    // accountMode is included only when the selector itself is enabled —
    // creator_business_modes_v1 gates the *ability* to change mode, not
    // just the selector's visibility (Task 8.5). Omitting the key
    // entirely when disabled (rather than sending the unchanged current
    // value) means there is no path through this screen that can ever
    // submit an accountMode while the flag is off, defensively, not just
    // by coincidence of the state never having been edited.
    const result = await updateProfile({
      displayName: displayName.trim(),
      bio,
      isPrivate,
      ...(MODE_SELECTION_ENABLED ? { accountMode } : {}),
    });
    setIsSubmitting(false);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    await showSuccess();
    router.back();
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Saved!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.avatarRow}>
              {AVATAR_UI_ENABLED ? (
                <>
                  <Pressable
                    onPress={handleAvatarUpload}
                    disabled={isAvatarBusy}
                    accessibilityRole="button"
                    accessibilityLabel={avatarUrl ? 'Change avatar' : 'Add avatar'}
                    style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
                    {avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" />
                    ) : (
                      <Ionicons name="person" size={28} color={theme.textSecondary} />
                    )}
                    {isAvatarBusy ? (
                      <View style={[styles.avatarOverlay, { backgroundColor: theme.backgroundElement }]}>
                        <ActivityIndicator />
                      </View>
                    ) : null}
                  </Pressable>
                  <View style={styles.avatarActions}>
                    <Pressable onPress={handleAvatarUpload} disabled={isAvatarBusy} hitSlop={8}>
                      <ThemedText type="small" themeColor="accent">
                        {avatarUrl ? 'Change photo' : 'Add photo'}
                      </ThemedText>
                    </Pressable>
                    {avatarUrl ? (
                      <Pressable onPress={handleAvatarRemove} disabled={isAvatarBusy} hitSlop={8}>
                        <ThemedText type="small" style={[styles.removeText, { color: theme.error }]}>
                          Remove
                        </ThemedText>
                      </Pressable>
                    ) : null}
                  </View>
                </>
              ) : (
                <>
                  <View style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}>
                    <Ionicons name="person" size={28} color={theme.textSecondary} />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    Avatar upload coming soon
                  </ThemedText>
                </>
              )}
            </View>

            {AVATAR_UI_ENABLED ? (
              <View style={styles.bannerSection}>
                <Pressable
                  onPress={handleBannerUpload}
                  disabled={isBannerBusy}
                  accessibilityRole="button"
                  accessibilityLabel={bannerUrl ? 'Change banner' : 'Add banner'}
                  style={[styles.banner, { backgroundColor: theme.backgroundElement }]}>
                  {bannerUrl ? (
                    <Image source={{ uri: bannerUrl }} style={styles.bannerImage} contentFit="cover" />
                  ) : (
                    <View style={styles.bannerPlaceholder}>
                      <Ionicons name="image-outline" size={22} color={theme.textSecondary} />
                      <ThemedText type="small" themeColor="textSecondary">
                        Add a banner
                      </ThemedText>
                    </View>
                  )}
                  {isBannerBusy ? (
                    <View style={[styles.avatarOverlay, { backgroundColor: theme.backgroundElement }]}>
                      <ActivityIndicator />
                    </View>
                  ) : null}
                </Pressable>
                {bannerUrl ? (
                  <View style={styles.avatarActions}>
                    <Pressable onPress={handleBannerUpload} disabled={isBannerBusy} hitSlop={8}>
                      <ThemedText type="small" themeColor="accent">
                        Change banner
                      </ThemedText>
                    </Pressable>
                    <Pressable onPress={handleBannerRemove} disabled={isBannerBusy} hitSlop={8}>
                      <ThemedText type="small" style={[styles.removeText, { color: theme.error }]}>
                        Remove
                      </ThemedText>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}

            {logoEligible ? (
              <View style={styles.logoSection}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.linksSectionTitle}>
                  Logo
                </ThemedText>
                <Pressable
                  onPress={handleLogoUpload}
                  disabled={isLogoBusy}
                  accessibilityRole="button"
                  accessibilityLabel={logoUrl ? 'Change logo' : 'Add logo'}
                  style={[styles.logo, { backgroundColor: theme.backgroundElement }]}>
                  {logoUrl ? (
                    <Image source={{ uri: logoUrl }} style={styles.logoImage} contentFit="cover" />
                  ) : (
                    <Ionicons name="business-outline" size={28} color={theme.textSecondary} />
                  )}
                  {isLogoBusy ? (
                    <View style={[styles.avatarOverlay, { backgroundColor: theme.backgroundElement }]}>
                      <ActivityIndicator />
                    </View>
                  ) : null}
                </Pressable>
                <View style={styles.avatarActions}>
                  <Pressable onPress={handleLogoUpload} disabled={isLogoBusy} hitSlop={8}>
                    <ThemedText type="small" themeColor="accent">
                      {logoUrl ? 'Change logo' : 'Add logo'}
                    </ThemedText>
                  </Pressable>
                  {logoUrl ? (
                    <Pressable onPress={handleLogoRemove} disabled={isLogoBusy} hitSlop={8}>
                      <ThemedText type="small" style={[styles.removeText, { color: theme.error }]}>
                        Remove
                      </ThemedText>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            <TextField
              label="Username"
              value={profile ? `@${profile.username}` : ''}
              editable={false}
              style={styles.disabledInput}
            />
            <TextField
              label="Display name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your name"
            />
            <TextField
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell people about yourself"
              multiline
              numberOfLines={3}
              style={styles.bioInput}
            />

            <View style={[styles.toggleRow, { borderColor: theme.border }]}>
              <View style={styles.toggleCopy}>
                <ThemedText type="default">Private account</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Only approved followers can see your posts.
                </ThemedText>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ true: theme.accent, false: theme.border }}
                thumbColor="#FFFFFF"
                accessibilityRole="switch"
                accessibilityState={{ checked: isPrivate }}
              />
            </View>

            {MODE_SELECTION_ENABLED ? (
              <View style={styles.modeSection}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.linksSectionTitle}>
                  Account type
                </ThemedText>
                <View style={styles.modeOptions}>
                  {ACCOUNT_MODES.map((mode) => {
                    const selected = accountMode === mode.slug;
                    return (
                      <Pressable
                        key={mode.slug}
                        onPress={() => setAccountMode(mode.slug)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[
                          styles.modeOption,
                          {
                            borderColor: selected ? theme.accent : theme.border,
                            backgroundColor: selected ? theme.accent : 'transparent',
                          },
                        ]}>
                        <ThemedText type="small" style={selected ? styles.modeOptionSelectedText : undefined}>
                          {mode.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {AVATAR_UI_ENABLED ? (
              <View style={styles.linksSection}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.linksSectionTitle}>
                  Offers
                </ThemedText>

                {links.map((link, index) => (
                  <View key={link.id} style={[styles.linkRow, { borderColor: theme.border }]}>
                    <View style={styles.linkInfo}>
                      <ThemedText type="small" numberOfLines={1}>
                        {link.label || link.url}
                      </ThemedText>
                      {link.label ? (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {link.url}
                        </ThemedText>
                      ) : null}
                    </View>
                    <View style={styles.linkActions}>
                      <Pressable
                        onPress={() => handleMoveLink(link.id, 'up')}
                        disabled={index === 0}
                        hitSlop={8}
                        accessibilityLabel="Move offer up">
                        <Ionicons name="chevron-up" size={18} color={index === 0 ? theme.border : theme.text} />
                      </Pressable>
                      <Pressable
                        onPress={() => handleMoveLink(link.id, 'down')}
                        disabled={index === links.length - 1}
                        hitSlop={8}
                        accessibilityLabel="Move offer down">
                        <Ionicons
                          name="chevron-down"
                          size={18}
                          color={index === links.length - 1 ? theme.border : theme.text}
                        />
                      </Pressable>
                      <Pressable onPress={() => handleStartEditLink(link)} hitSlop={8} accessibilityLabel="Edit offer">
                        <Ionicons name="pencil" size={18} color={theme.text} />
                      </Pressable>
                      <Pressable onPress={() => handleRemoveLink(link.id)} hitSlop={8} accessibilityLabel="Remove offer">
                        <Ionicons name="trash-outline" size={18} color={theme.error} />
                      </Pressable>
                    </View>
                  </View>
                ))}

                {editingLinkId || links.length < MAX_LINKS ? (
                  <View style={styles.addLinkForm}>
                    <TextField
                      label="Offer link"
                      value={newLinkUrl}
                      onChangeText={setNewLinkUrl}
                      placeholder="https://example.com"
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                    />
                    <TextField
                      label="Offer name"
                      value={newLinkLabel}
                      onChangeText={setNewLinkLabel}
                      placeholder="Optional"
                    />
                    {linksError ? (
                      <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                        {linksError}
                      </ThemedText>
                    ) : null}
                    {editingLinkId ? (
                      <>
                        <PrimaryButton
                          label="Save offer"
                          variant="secondary"
                          onPress={handleUpdateLink}
                          isLoading={isAddingLink}
                        />
                        <Pressable
                          onPress={handleCancelEditLink}
                          accessibilityRole="button"
                          style={{ alignItems: 'center', paddingVertical: Spacing.two }}>
                          <ThemedText type="small" themeColor="textSecondary">
                            Cancel
                          </ThemedText>
                        </Pressable>
                      </>
                    ) : (
                      <PrimaryButton
                        label="Add offer"
                        variant="secondary"
                        onPress={handleAddLink}
                        isLoading={isAddingLink}
                      />
                    )}
                  </View>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    You&apos;ve reached the {MAX_LINKS}-offer limit.
                  </ThemedText>
                )}
              </View>
            ) : null}

            {formError ? (
              <ThemedText type="small" style={[styles.error, { color: theme.error }]}>
                {formError}
              </ThemedText>
            ) : null}

            {!isOnline ? <OfflineNotice message="You're offline. Connect to the internet to save your changes." /> : null}

            <PrimaryButton label="Save changes" onPress={handleSave} isLoading={isSubmitting} disabled={!isOnline} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
  },
  avatarRow: {
    alignItems: 'center',
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 72,
    height: 72,
  },
  bannerSection: {
    alignItems: 'center',
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  banner: {
    width: '100%',
    aspectRatio: 3,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerPlaceholder: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: Spacing.five,
    gap: Spacing.two,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: 72,
    height: 72,
  },
  modeSection: {
    marginBottom: Spacing.four,
    gap: Spacing.two,
  },
  modeOptions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modeOption: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  modeOptionSelectedText: {
    color: '#FFFFFF',
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.7,
  },
  avatarActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  removeText: {
  },
  linksSection: {
    marginBottom: Spacing.four,
    gap: Spacing.two,
  },
  linksSectionTitle: {
    marginBottom: Spacing.one,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  linkInfo: {
    flex: 1,
    gap: 2,
  },
  linkActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  addLinkForm: {
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  disabledInput: {
    opacity: 0.6,
  },
  bioInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.four,
    gap: Spacing.three,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  error: {
    marginBottom: Spacing.three,
  },
});
