import { isFeatureEnabled, MAX_VIDEO_DURATION_MS } from '@feedforward/shared';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/form/offline-notice';
import { PrimaryButton } from '@/components/form/primary-button';
import { PublishSuccessNotice } from '@/components/form/publish-success-notice';
import { TextField } from '@/components/form/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePublishSuccess } from '@/hooks/use-publish-success';
import { useTheme } from '@/hooks/use-theme';
import { useFeed } from '@/lib/feed-context';
import { useCommunity } from '@/lib/use-communities';
import {
  pickPostImage,
  pickVideoAttachment,
  useCreatePost,
  type PickedPostImage,
  type PickedPostVideo,
  type PublishSession,
  type PublishStage,
  type VideoPoster,
} from '@/lib/use-create-post';

const MAX_CAPTION_LENGTH = 2200;
const VIDEO_UI_ENABLED = isFeatureEnabled('video_posts_v1');
const COMMUNITIES_ENABLED = isFeatureEnabled('communities_v1');

// Sensible cap so a tall portrait video can't push the Post button off
// screen — the box still uses the video's real aspect ratio up to this
// height, it just stops growing taller beyond it (see videoAspectRatio /
// styles.videoPreview).
const MAX_VIDEO_PREVIEW_HEIGHT = 480;
// Only used when the picker didn't report usable width/height — portrait
// is the more common shape for phone-recorded video, so this is a closer
// guess than a landscape default.
const FALLBACK_VIDEO_ASPECT_RATIO = 3 / 4;

// Stage-based, not percentage-based — the Supabase JS storage client has
// no upload-progress-callback support (it uses fetch, not XMLHttpRequest;
// confirmed by reading @supabase/storage-js's source), so a real byte-level
// progress bar isn't feasible without bypassing the SDK. This is the
// accepted first-version choice (Task 3.5's own known limitation).
const PUBLISH_STAGE_LABELS: Record<PublishStage, string> = {
  uploading_poster: 'Uploading preview image…',
  uploading_video: 'Uploading video…',
  publishing: 'Publishing…',
};

type Attachment =
  | { type: 'image'; value: PickedPostImage }
  | { type: 'video'; value: PickedPostVideo; poster: VideoPoster }
  | null;

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function videoAspectRatio(video: PickedPostVideo): number {
  return video.width > 0 && video.height > 0 ? video.width / video.height : FALLBACK_VIDEO_ASPECT_RATIO;
}

/**
 * Reached via the Create Hub — see create/_layout.tsx for the native
 * header. Mirrors create/recommendation.tsx's structure (text field with
 * counter/validation → image picker → audience disclosure → Post), minus
 * the goal-category/link fields Recommendation has that a plain Post
 * doesn't need. No format picker — format is derived from whether an
 * image is attached, per the approved Post-presentation architecture: the
 * user creates a Post and attaches media, they don't choose a "post
 * type." Task 3.2 extends this with an equivalent video attachment, held
 * in the same single `attachment` slot as the image so the two are
 * structurally exclusive rather than something enforced by convention.
 */
export default function CreatePostScreen() {
  const theme = useTheme();
  const { createPost } = useCreatePost();
  const { refresh } = useFeed();

  // Optional community context (Task 9.8) — set only when this screen was
  // reached from a specific community's own "New post" button
  // (community/[id].tsx), never by a generic picker (not built — see
  // that task's own scope note). communities_v1 off means this param is
  // never produced by any reachable entry point, so the guard below is
  // defense in depth, not the primary gate.
  const { communityId } = useLocalSearchParams<{ communityId?: string }>();
  const activeCommunityId = COMMUNITIES_ENABLED ? (communityId ?? null) : null;
  const { community: postingToCommunity } = useCommunity(activeCommunityId ?? undefined);

  const [caption, setCaption] = useState('');
  const [attachment, setAttachment] = useState<Attachment>(null);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [isPickingVideo, setIsPickingVideo] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Explicit, visible state for a resumable video publish attempt — not
  // hidden inside a ref. Reset whenever the attachment changes (a new
  // selection, a Replace, or a Remove) since a session's postId/paths are
  // tied to one specific video; reused verbatim across repeated Post
  // presses for the *same* attachment so retry only re-does the step that
  // actually failed. See publishVideoPost's own comment for the full
  // resume logic.
  const [publishSession, setPublishSession] = useState<PublishSession | null>(null);
  const [publishStage, setPublishStage] = useState<PublishStage | null>(null);

  const canPost = caption.trim().length > 0 || attachment !== null;

  const { isOnline } = useNetworkStatus();
  const { isShowingSuccess, showSuccess } = usePublishSuccess();
  useConfirmDiscard(canPost);

  // Local-preview only — no autoplay (see feed-media.tsx's own useVideoPlayer
  // for the contrasting muted/looping autoplay config this deliberately
  // does not use) and native controls handle play/pause, so nothing here
  // ever calls player.play(). Always called (rules of hooks) with an empty
  // string when there's no video attached, matching feed-media.tsx's own
  // `url ?? ''` fallback pattern.
  const videoUri = attachment?.type === 'video' ? attachment.value.uri : '';
  const videoPlayer = useVideoPlayer(videoUri, (instance) => {
    instance.muted = false;
  });

  // A publish session/error belongs to one specific attachment — picking a
  // new one (or removing the current one) always starts clean. Without
  // this, Replace could resume a stale session reserved for the *previous*
  // video's content under a postId/paths that no longer match what's
  // actually attached.
  function replaceAttachment(next: Attachment) {
    setAttachment(next);
    setPublishSession(null);
    setPublishStage(null);
    setError(null);
  }

  async function handlePickImage() {
    setIsPickingImage(true);
    setAttachmentError(null);
    const result = await pickPostImage();
    setIsPickingImage(false);
    switch (result.status) {
      case 'selected':
        replaceAttachment({ type: 'image', value: result.image });
        return;
      case 'canceled':
        return;
      case 'permission_denied':
        if (result.canAskAgain) {
          setAttachmentError('Zolop needs access to your photos to do this.');
        } else {
          Alert.alert('Permission needed', 'Zolop needs access to your photos. You can enable this in Settings.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]);
        }
        return;
      case 'error':
        setAttachmentError(result.error);
        return;
    }
  }

  async function handlePickVideo(source: 'camera' | 'library') {
    setIsPickingVideo(true);
    setAttachmentError(null);
    const result = await pickVideoAttachment(source);
    setIsPickingVideo(false);

    switch (result.status) {
      case 'selected':
        replaceAttachment({ type: 'video', value: result.video, poster: result.poster });
        return;
      case 'poster_failed':
        setAttachmentError(result.error);
        return;
      case 'canceled':
        // Silent — matches the existing image picker's own cancel behavior.
        return;
      case 'permission_denied': {
        const label = result.permission === 'camera' ? 'camera' : 'photo library';
        if (result.canAskAgain) {
          setAttachmentError(`Zolop needs access to your ${label} to do this.`);
        } else {
          Alert.alert('Permission needed', `Zolop needs access to your ${label}. You can enable this in Settings.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]);
        }
        return;
      }
      case 'unsupported_format':
        setAttachmentError("That video format isn't supported. Use an MP4 or MOV file.");
        return;
      case 'invalid_duration':
        setAttachmentError(`Videos must be ${Math.round(MAX_VIDEO_DURATION_MS / 1000)} seconds or shorter.`);
        return;
      case 'oversized':
        setAttachmentError('That video is too large.');
        return;
      case 'recording_unavailable':
        // The picker threw. Word it per source: this catch covers both the
        // camera (recording) and the library (choosing) paths, so a library
        // failure must not claim "recording". The OS shows its own
        // permission prompt; see pickOrRecordPostVideo's own comment.
        setAttachmentError(
          source === 'camera'
            ? "Recording couldn't be completed. If this keeps happening, check your camera and microphone permissions in Settings."
            : "Couldn't open that video. Try a different one, or check Zolop's photo access in Settings."
        );
        return;
    }
  }

  // Reuses handlePickVideo (and therefore pickVideoAttachment, and
  // therefore pickOrRecordPostVideo + generateVideoPoster) directly —
  // Replace goes through the exact same permission/format/duration/size
  // validation and poster generation as the initial selection, never a
  // second, duplicated path.
  function handleReplaceVideo() {
    Alert.alert('Replace video', undefined, [
      { text: 'Record a new video', onPress: () => handlePickVideo('camera') },
      { text: 'Choose from library', onPress: () => handlePickVideo('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  async function handlePost() {
    if (!canPost || isSubmitting) return;
    if (!isOnline) {
      setError("You're offline. Connect to the internet to publish.");
      return;
    }
    setIsSubmitting(true);
    setError(null);

    const image = attachment?.type === 'image' ? attachment.value : null;
    const video = attachment?.type === 'video' ? { value: attachment.value, poster: attachment.poster } : null;

    // publishSession carries forward whatever the previous attempt already
    // got done (see publishVideoPost) — a retry resumes instead of
    // restarting. For the image/text path this is always null in and null
    // out; only the video branch actually uses it.
    const result = await createPost(
      { caption, image, video, communityId: activeCommunityId },
      publishSession,
      setPublishStage
    );

    if (!result.ok) {
      setIsSubmitting(false);
      setPublishStage(null);
      setError(result.error);
      setPublishSession(result.session);
      return;
    }

    setPublishSession(null);
    setPublishStage(null);
    setCaption('');
    setAttachment(null);
    // F3: brief in-screen confirmation before navigating away — see
    // usePublishSuccess's own comment. hasUnsavedChanges (canPost) is
    // already false by this point (fields just cleared above), so
    // useConfirmDiscard's beforeRemove listener won't fire for this
    // navigation.
    await showSuccess();
    // Same targeted-refresh-before-navigating pattern as the other two
    // composers — see create/progress-update.tsx's own comment for why.
    await refresh();
    setIsSubmitting(false);
    router.replace('/(tabs)');
  }

  if (isShowingSuccess) {
    return (
      <ThemedView style={styles.flex}>
        <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
          <PublishSuccessNotice message="Posted!" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="default" themeColor="textSecondary" style={styles.subtitle}>
            Share something with your followers.
          </ThemedText>

          {activeCommunityId && postingToCommunity ? (
            <View style={[styles.communityRow, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <Ionicons name="people-outline" size={16} color={theme.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                Posting to {postingToCommunity.name}
              </ThemedText>
            </View>
          ) : null}

          <TextField
            label={attachment ? 'Caption (optional)' : "What's on your mind?"}
            value={caption}
            onChangeText={setCaption}
            placeholder="Write something..."
            multiline
            numberOfLines={4}
            maxLength={MAX_CAPTION_LENGTH}
            error={
              caption.length >= MAX_CAPTION_LENGTH
                ? `You've reached the ${MAX_CAPTION_LENGTH.toLocaleString()} character limit.`
                : undefined
            }
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.charCount, caption.length >= MAX_CAPTION_LENGTH ? { color: theme.error } : null]}>
            {caption.length} / {MAX_CAPTION_LENGTH}
          </ThemedText>

          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
            {VIDEO_UI_ENABLED ? 'Image or video (optional)' : 'Image (optional)'}
          </ThemedText>

          {attachment?.type === 'image' ? (
            <View style={styles.imagePreviewWrapper}>
              <Image source={{ uri: attachment.value.uri }} style={styles.imagePreview} contentFit="cover" />
              <Pressable
                onPress={() => replaceAttachment(null)}
                accessibilityRole="button"
                accessibilityLabel="Remove image"
                style={[styles.removeButton, { backgroundColor: theme.background }]}>
                <Ionicons name="close" size={16} color={theme.text} />
              </Pressable>
            </View>
          ) : attachment?.type === 'video' ? (
            <View testID="video-preview-wrapper" style={styles.videoPreviewWrapper}>
              <VideoView
                testID="video-preview"
                player={videoPlayer}
                style={[styles.videoPreview, { aspectRatio: videoAspectRatio(attachment.value) }]}
                contentFit="contain"
                nativeControls
              />
              <View style={styles.videoActionsRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  {formatDuration(attachment.value.durationMs)}
                </ThemedText>
                <View style={styles.videoActionsButtons}>
                  {/* Disabled while a publish transaction is actively in
                      flight — a postId has been reserved and storage
                      objects may already be partially uploaded under it,
                      so swapping or discarding the attachment mid-publish
                      isn't safe. Not tied to how retry itself works. */}
                  <Pressable
                    onPress={handleReplaceVideo}
                    disabled={isSubmitting}
                    accessibilityRole="button"
                    hitSlop={8}>
                    <ThemedText type="small" style={{ color: isSubmitting ? theme.textSecondary : theme.accent }}>
                      Replace
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => replaceAttachment(null)}
                    disabled={isSubmitting}
                    accessibilityRole="button"
                    accessibilityLabel="Remove video"
                    hitSlop={8}>
                    <ThemedText type="small" style={isSubmitting ? undefined : { color: theme.error }}>
                      Remove
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.pickerRow}>
              <Pressable
                onPress={handlePickImage}
                disabled={isPickingImage}
                accessibilityRole="button"
                style={[styles.pickerButton, VIDEO_UI_ENABLED && styles.pickerButtonThird, { borderColor: theme.border }]}>
                <Ionicons name="image-outline" size={20} color={theme.textSecondary} />
                <ThemedText type="small" themeColor="textSecondary">
                  {isPickingImage ? 'Opening photos…' : 'Add an image'}
                </ThemedText>
              </Pressable>
              {VIDEO_UI_ENABLED ? (
                <>
                  <Pressable
                    onPress={() => handlePickVideo('camera')}
                    disabled={isPickingVideo}
                    accessibilityRole="button"
                    style={[styles.pickerButton, styles.pickerButtonThird, { borderColor: theme.border }]}>
                    <Ionicons name="videocam-outline" size={20} color={theme.textSecondary} />
                    <ThemedText type="small" themeColor="textSecondary">
                      {isPickingVideo ? 'Opening camera…' : 'Record video'}
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => handlePickVideo('library')}
                    disabled={isPickingVideo}
                    accessibilityRole="button"
                    style={[styles.pickerButton, styles.pickerButtonThird, { borderColor: theme.border }]}>
                    <Ionicons name="film-outline" size={20} color={theme.textSecondary} />
                    <ThemedText type="small" themeColor="textSecondary">
                      Choose video
                    </ThemedText>
                  </Pressable>
                </>
              ) : null}
            </View>
          )}

          {attachmentError ? (
            <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
              {attachmentError}
            </ThemedText>
          ) : null}

          {error ? (
            <ThemedText type="small" style={[styles.errorText, { color: theme.error }]}>
              {error}
            </ThemedText>
          ) : null}

          <View style={styles.audienceRow}>
            <Ionicons name="people-outline" size={16} color={theme.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              {activeCommunityId ? 'Visible to community members only' : 'Visible to your followers only'}
            </ThemedText>
          </View>

          {isSubmitting && publishStage ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.publishStageText}>
              {PUBLISH_STAGE_LABELS[publishStage]}
            </ThemedText>
          ) : null}

          {!isOnline ? <OfflineNotice /> : null}

          <PrimaryButton
            label={publishSession ? 'Try again' : 'Post'}
            loadingLabel="Posting"
            onPress={handlePost}
            isLoading={isSubmitting}
            disabled={!canPost || !isOnline}
          />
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
    marginBottom: Spacing.four,
  },
  communityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.two,
    marginBottom: Spacing.three,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
  },
  errorText: {
    marginBottom: Spacing.two,
  },
  charCount: {
    textAlign: 'right',
    marginTop: -Spacing.two,
    marginBottom: Spacing.two,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  pickerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: Spacing.three,
  },
  pickerButtonThird: {
    paddingHorizontal: Spacing.one,
  },
  imagePreviewWrapper: {
    marginBottom: Spacing.three,
  },
  imagePreview: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 12,
  },
  removeButton: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPreviewWrapper: {
    marginBottom: Spacing.three,
  },
  // No explicit width/height: only maxWidth/maxHeight are set alongside
  // aspectRatio, so the box is always exactly the video's own shape
  // (portrait/landscape/square) — whichever bound is reached first
  // (composer width or MAX_VIDEO_PREVIEW_HEIGHT) shrinks the other
  // dimension to match, instead of forcing every video into one fixed
  // box shape. contentFit="contain" on the VideoView is a pure safety
  // net on top of this — with a correctly-shaped box it adds no
  // letterboxing of its own.
  videoPreview: {
    width: '100%',
    maxHeight: MAX_VIDEO_PREVIEW_HEIGHT,
    alignSelf: 'center',
    borderRadius: 12,
    backgroundColor: '#000',
  },
  videoActionsRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  videoActionsButtons: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  audienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
  publishStageText: {
    marginBottom: Spacing.two,
  },
});
