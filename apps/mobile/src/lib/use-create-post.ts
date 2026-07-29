import { createPostSchema, MAX_POST_MEDIA_BYTES, type PostPurpose } from '@feedforward/shared';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useCallback } from 'react';

import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Local extension→MIME derivation for the photo-post upload only. Once the
 * upload body is an ArrayBuffer (React Native conformance — see the image
 * branch below), `blob.type` is no longer available. This is kept local so
 * the shared image picker/type (imported by polls too) stays unchanged;
 * carrying the picker's real mimeType is out of this slice's scope.
 */
function imageContentType(extension: string): string {
  switch (extension.toLowerCase()) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'heic':
      return 'image/heic';
    default:
      return 'image/jpeg';
  }
}

export type PickedPostImage = {
  uri: string;
  width: number;
  height: number;
  /** File extension inferred from the asset, defaulting to jpg — same
   * posture as use-create-recommendation.ts's own picker. */
  extension: string;
};

/**
 * F3 (Year 1.5 frontend audit) — discriminated result, mirroring
 * PickVideoAttachmentResult's own shape below. Before F3, this picker
 * returned `PickedPostImage | null`, collapsing permission-denied,
 * cancel, and a genuine picker error into the same silent `null` — the
 * caller (post.tsx's image path, poll.tsx) had no way to tell "the user
 * cancelled" from "this is broken," so nothing was ever surfaced.
 */
export type PickImageResult =
  | { status: 'selected'; image: PickedPostImage }
  | { status: 'canceled' }
  | { status: 'permission_denied'; canAskAgain: boolean }
  | { status: 'error'; error: string };

/** Same expo-image-picker flow as Recommendation's composer — reused
 * directly, no new picker logic. */
export async function pickPostImage(): Promise<PickImageResult> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { status: 'permission_denied', canAskAgain: permission.canAskAgain };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });
    if (result.canceled || result.assets.length === 0) return { status: 'canceled' };

    const asset = result.assets[0];
    const extensionMatch = /\.([a-zA-Z0-9]+)$/.exec(asset.uri);
    return {
      status: 'selected',
      image: {
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        extension: extensionMatch?.[1]?.toLowerCase() ?? 'jpg',
      },
    };
  } catch (error) {
    return { status: 'error', error: friendlyError(error, "Couldn't open your photos.") };
  }
}

export type PickedPostVideo = {
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  /** 'mp4' or 'mov' — see isSupportedVideoFormat's own comment for how
   * this is determined. */
  extension: string;
  /** Null when the picker didn't report a size — Task 3.5 owns
   * authoritative pre-upload size validation regardless. */
  fileSize: number | null;
};

export type PickPostVideoResult =
  | { status: 'selected'; video: PickedPostVideo }
  | { status: 'canceled' }
  | { status: 'permission_denied'; permission: 'camera' | 'library'; canAskAgain: boolean }
  | { status: 'unsupported_format' }
  | { status: 'invalid_duration' }
  | { status: 'oversized' }
  | { status: 'recording_unavailable' };

type VideoFormatSignal = 'mp4' | 'mov' | 'other' | null;

function extensionFromPath(path: string): string | null {
  const match = /\.([a-zA-Z0-9]+)$/.exec(path);
  return match?.[1]?.toLowerCase() ?? null;
}

function classifyExtension(ext: string | null): VideoFormatSignal {
  if (!ext) return null;
  if (ext === 'mp4') return 'mp4';
  if (ext === 'mov') return 'mov';
  if (['avi', 'webm', 'mkv', 'flv', 'wmv', '3gp', 'm4v'].includes(ext)) return 'other';
  return null;
}

function classifyMimeType(mimeType: string | null | undefined): VideoFormatSignal {
  if (!mimeType) return null;
  const normalized = mimeType.toLowerCase();
  if (normalized === 'video/mp4') return 'mp4';
  if (normalized === 'video/quicktime') return 'mov';
  if (normalized.startsWith('video/')) return 'other';
  return null;
}

type VideoAssetLike = { mimeType?: string | null; fileName?: string | null; uri: string };

/**
 * Evaluates every available signal (mimeType, fileName extension, URI
 * extension) before deciding — never accepts merely because the first
 * inspected field looks fine. URI-suffix evidence is only trusted for
 * `file:` URIs; content://, ph://, assets-library:// and anything else
 * are opaque asset handles whose string suffix (if any) is not reliable
 * format evidence and is treated as absent, not as a signal to parse.
 * Fails closed (rejects) when no reliable signal establishes mp4/mov, and
 * rejects on any reliable signal that positively identifies a disallowed
 * format or when reliable signals disagree with each other (e.g. mimeType
 * says mp4 but fileName says .mov) — never accepted on a first-match
 * short-circuit.
 */
function isSupportedVideoFormat(asset: VideoAssetLike): boolean {
  const mimeSignal = classifyMimeType(asset.mimeType);
  const fileNameSignal = classifyExtension(extensionFromPath(asset.fileName ?? ''));
  const uriSignal = asset.uri.startsWith('file:') ? classifyExtension(extensionFromPath(asset.uri)) : null;

  const reliable = [mimeSignal, fileNameSignal, uriSignal].filter(
    (signal): signal is 'mp4' | 'mov' | 'other' => signal !== null
  );

  if (reliable.length === 0) return false;
  if (reliable.includes('other')) return false;
  return new Set(reliable).size === 1;
}

/** Only called once isSupportedVideoFormat() has already confirmed a
 * single agreed-upon format exists among the reliable signals. */
function resolvedVideoExtension(asset: VideoAssetLike): string {
  const mimeSignal = classifyMimeType(asset.mimeType);
  if (mimeSignal === 'mp4' || mimeSignal === 'mov') return mimeSignal;
  const fileNameSignal = classifyExtension(extensionFromPath(asset.fileName ?? ''));
  if (fileNameSignal === 'mp4' || fileNameSignal === 'mov') return fileNameSignal;
  const uriSignal = asset.uri.startsWith('file:') ? classifyExtension(extensionFromPath(asset.uri)) : null;
  return uriSignal === 'mp4' || uriSignal === 'mov' ? uriSignal : 'mp4';
}

/**
 * Records via camera or selects from the library — a single function for
 * both, matching the approved scope's two ImagePicker entry points.
 * Camera and library permissions are independently requested and checked;
 * there is no separate microphone permission API anywhere in
 * expo-image-picker (checked directly — only camera and media-library
 * permission functions exist), and adding a new package solely to get one
 * was explicitly not approved. A native recording/selection failure that
 * cannot be attributed to a specific cause (including, but not provably,
 * a denied microphone prompt — the OS shows that prompt itself, outside
 * JS's ability to query beforehand) is reported as 'recording_unavailable'
 * rather than falsely claiming a specific cause.
 */
export async function pickOrRecordPostVideo(source: 'camera' | 'library'): Promise<PickPostVideoResult> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return { status: 'permission_denied', permission: 'camera', canAskAgain: permission.canAskAgain };
    }
  } else {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return { status: 'permission_denied', permission: 'library', canAskAgain: permission.canAskAgain };
    }
  }

  let result: ImagePicker.ImagePickerResult;
  try {
    result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'] })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
  } catch {
    return { status: 'recording_unavailable' };
  }

  if (result.canceled || result.assets.length === 0) {
    return { status: 'canceled' };
  }

  const asset = result.assets[0];

  if (!isSupportedVideoFormat(asset)) {
    return { status: 'unsupported_format' };
  }

  // No maximum video length — all durations are allowed (never trims/blocks
  // on length). A missing or non-finite duration (some assets report none)
  // is treated as 0/unknown rather than rejected.
  const durationMs =
    typeof asset.duration === 'number' && Number.isFinite(asset.duration) && asset.duration > 0 ? asset.duration : 0;

  if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_POST_MEDIA_BYTES) {
    return { status: 'oversized' };
  }

  return {
    status: 'selected',
    video: {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      durationMs,
      extension: resolvedVideoExtension(asset),
      fileSize: typeof asset.fileSize === 'number' ? asset.fileSize : null,
    },
  };
}

export type VideoPoster = {
  uri: string;
  width?: number;
  height?: number;
};

/**
 * Local-only — grabs a still frame from the video and hands back its local
 * URI. No upload, no network call; Task 3.5 owns invoking uploadVideoPoster
 * once the user actually presses Post, so selecting/previewing/replacing/
 * removing a video never touches storage. Always grabs the first frame
 * (time: 0) — a known limitation, since the first frame can occasionally be
 * blank or visually poor; smarter frame selection is a later enhancement,
 * not required for this task.
 */
export async function generateVideoPoster(
  videoUri: string
): Promise<{ ok: true; poster: VideoPoster } | { ok: false; error: string }> {
  try {
    const { uri, width, height } = await VideoThumbnails.getThumbnailAsync(videoUri, { time: 0 });
    return { ok: true, poster: { uri, width, height } };
  } catch (error) {
    return { ok: false, error: friendlyError(error, 'Could not generate a preview image for this video.') };
  }
}

/**
 * The reusable upload half — built and unit-tested in isolation in Task
 * 3.4. Task 3.5's publishVideoPost is the only caller: it reserves the real
 * postId, uploads the poster here, uploads the video, and only then calls
 * create_post — hard-failing the whole publish if either upload fails.
 * Mirrors the exact fetch-blob-upload pattern already used for post images,
 * same post-media bucket, same ownership-by-path-prefix rule — no new
 * storage policy needed.
 */
export async function uploadVideoPoster(
  poster: VideoPoster,
  userId: string,
  postId: string
): Promise<{ ok: true; posterPath: string } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };
  const path = `${userId}/${postId}/poster.jpg`;
  const response = await fetch(poster.uri);
  // React Native conformance: storage-js 2.110.7 documents that Blob/File/
  // FormData uploads "do not work as intended" on React Native and to upload
  // an ArrayBuffer instead. Pass the fetched bytes as an ArrayBuffer.
  const body = await response.arrayBuffer();
  const { error } = await supabase.storage.from('post-media').upload(path, body, { contentType: 'image/jpeg' });
  if (error) return { ok: false, error: friendlyError(error, 'Could not upload the video preview image.') };
  return { ok: true, posterPath: path };
}

/**
 * The video file's own upload — same path-ownership convention as the
 * poster and the existing image path (`${userId}/${postId}/...`, so one
 * user's upload can never land under another user's prefix). Re-checks
 * the real blob size against MAX_POST_MEDIA_BYTES before uploading — the
 * picker's own `fileSize` can be null on some platforms/asset origins
 * (see PickedPostVideo's own comment), so this is the authoritative,
 * never-skippable check, not a duplicate of the picker's best-effort one.
 */
export async function uploadVideo(
  video: PickedPostVideo,
  userId: string,
  postId: string
): Promise<{ ok: true; storagePath: string } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Not signed in.' };
  const response = await fetch(video.uri);
  // React Native conformance: storage-js 2.110.7 documents that Blob/File/
  // FormData uploads "do not work as intended" on React Native and to upload
  // an ArrayBuffer instead. Pass the fetched bytes as an ArrayBuffer.
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_POST_MEDIA_BYTES) {
    return { ok: false, error: 'That video is too large.' };
  }
  const path = `${userId}/${postId}/video.${video.extension}`;
  const contentType = video.extension === 'mov' ? 'video/quicktime' : 'video/mp4';
  const { error } = await supabase.storage.from('post-media').upload(path, body, { contentType });
  if (error) return { ok: false, error: friendlyError(error, 'Could not upload the video.') };
  return { ok: true, storagePath: path };
}

/**
 * Explicit, resumable publish state — deliberately not hidden inside a
 * ref or closure. `postId` is reserved once (on the first Post press) and
 * reused verbatim on retry; `posterPath`/`videoPath` are set only once
 * that specific upload has actually succeeded, so a retry after a partial
 * failure skips exactly the steps that already completed and re-attempts
 * only what didn't — never re-uploading (and never re-orphaning) work
 * that's already sitting in storage under this postId.
 */
export type PublishSession = {
  postId: string;
  posterPath: string | null;
  videoPath: string | null;
};

export type PublishStage = 'uploading_poster' | 'uploading_video' | 'publishing';

export type PublishResult = { ok: true } | { ok: false; error: string; session: PublishSession | null };

/**
 * Poster-first, then video, then create_post — this ordering is a product
 * decision (the base Phase 3 spec only requires both to be uploaded before
 * create_post; it doesn't mandate an order), chosen because the poster is
 * small and already generated locally, so it fails fast and cheaply before
 * committing to the much larger, more failure-prone video upload; if
 * something does go wrong, the orphan risk lands on the small object
 * rather than the large one.
 *
 * Pure with respect to `previousSession`: same inputs always produce the
 * same next step, independently testable with no React involved. The
 * caller (useCreatePost) is the only thing that touches component state.
 */
export async function publishVideoPost(
  params: {
    caption: string;
    video: { value: PickedPostVideo; poster: VideoPoster };
    /** Optional structured purpose tag (Phase 7, Task 7.2) — see
     * CreatePostParams' own comment; optional so existing callers/tests
     * keep working unchanged. */
    purpose?: PostPurpose | null;
    /** Optional community scoping (Phase 9, Task 9.4) — see
     * CreatePostParams' own comment; optional so existing callers/tests
     * keep working unchanged. */
    communityId?: string | null;
  },
  previousSession: PublishSession | null,
  userId: string,
  onStageChange?: (stage: PublishStage) => void
): Promise<PublishResult> {
  if (!supabase) return { ok: false, error: 'Not signed in.', session: previousSession };

  const parsed = createPostSchema.safeParse({
    format: 'video',
    caption: params.caption || undefined,
    purpose: params.purpose ?? null,
    communityId: params.communityId ?? null,
    media: [
      {
        position: 0,
        mediaType: 'video',
        storagePath: 'pending',
        posterPath: 'pending',
        width: params.video.value.width,
        height: params.video.value.height,
        durationMs: params.video.value.durationMs,
      },
    ],
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid post.', session: previousSession };
  }

  const postId = previousSession?.postId ?? Crypto.randomUUID();

  let posterPath = previousSession?.posterPath ?? null;
  if (!posterPath) {
    onStageChange?.('uploading_poster');
    const posterResult = await uploadVideoPoster(params.video.poster, userId, postId);
    if (!posterResult.ok) {
      return { ok: false, error: posterResult.error, session: { postId, posterPath: null, videoPath: null } };
    }
    posterPath = posterResult.posterPath;
  }

  let videoPath = previousSession?.videoPath ?? null;
  if (!videoPath) {
    onStageChange?.('uploading_video');
    const videoResult = await uploadVideo(params.video.value, userId, postId);
    if (!videoResult.ok) {
      return { ok: false, error: videoResult.error, session: { postId, posterPath, videoPath: null } };
    }
    videoPath = videoResult.storagePath;
  }

  onStageChange?.('publishing');
  const { error } = await supabase.rpc('create_post', {
    p_caption: parsed.data.caption ?? null,
    p_format: 'video',
    p_media: [
      {
        position: 0,
        media_type: 'video',
        storage_path: videoPath,
        poster_path: posterPath,
        width: params.video.value.width,
        height: params.video.value.height,
        duration_ms: params.video.value.durationMs,
      },
    ],
    p_id: postId,
    p_purpose: parsed.data.purpose ?? null,
    p_community_id: parsed.data.communityId ?? null,
  });

  if (error) {
    return {
      ok: false,
      error: friendlyError(error, 'Could not share your post.'),
      session: { postId, posterPath, videoPath },
    };
  }

  return { ok: true };
}

/**
 * The single path both camera and library selection funnel through for
 * poster generation — this is what guarantees the two sources can never
 * diverge in how (or whether) a poster gets attached. Every non-'selected'
 * pickOrRecordPostVideo outcome (cancel, permission denial, format/duration/
 * size rejection, recording failure) passes through unchanged; poster
 * generation is only ever attempted once a video has actually been
 * selected. A poster-generation failure is reported as its own status
 * rather than silently falling back to the plain PickPostVideoResult shape,
 * so callers can't accidentally treat a poster-less video as selected.
 */
export type PickVideoAttachmentResult =
  | Exclude<PickPostVideoResult, { status: 'selected' }>
  | { status: 'selected'; video: PickedPostVideo; poster: VideoPoster }
  | { status: 'poster_failed'; error: string };

export async function pickVideoAttachment(source: 'camera' | 'library'): Promise<PickVideoAttachmentResult> {
  const result = await pickOrRecordPostVideo(source);
  if (result.status !== 'selected') return result;

  const posterResult = await generateVideoPoster(result.video.uri);
  if (!posterResult.ok) return { status: 'poster_failed', error: posterResult.error };

  return { status: 'selected', video: result.video, poster: posterResult.poster };
}

export type CreatePostParams = {
  caption: string;
  image: PickedPostImage | null;
  video: { value: PickedPostVideo; poster: VideoPoster } | null;
  /** Optional structured purpose tag (Phase 7, Task 7.2) — accepted and
   * threaded through to create_post, but nothing in the composer UI sets
   * this yet (no picker exists — that's a later task). Optional so every
   * existing call site keeps working unchanged, defaulting to null. */
  purpose?: PostPurpose | null;
  /** Optional community scoping (Phase 9, Task 9.4) — accepted and
   * threaded through to create_post, but nothing in the composer UI sets
   * this yet (no community UI exists — that's a later task). Optional so
   * every existing call site keeps working unchanged, defaulting to
   * null. create_post itself rejects the call if the caller isn't a
   * member of the given community — this hook does not duplicate that
   * check client-side. */
  communityId?: string | null;
};

/**
 * Kept separate from feed-context.tsx, same posture as the other two
 * creation hooks — creation is a one-shot RPC call, not a feed-item
 * mutation. Format is derived from whether an image or video is attached
 * ('photo'/'video' vs 'text'), not chosen by the caller — matches the
 * approved Post architecture: the user creates a Post and attaches media,
 * they don't pick a "post type." The video branch delegates entirely to
 * publishVideoPost (Task 3.5) — its own resumable, poster-first/video-
 * second/create_post-last orchestration; the image/text branch below is
 * untouched from before Task 3.5.
 */
export function useCreatePost() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createPost = useCallback(
    async (
      { caption, image, video, purpose = null, communityId = null }: CreatePostParams,
      previousSession: PublishSession | null = null,
      onStageChange?: (stage: PublishStage) => void
    ): Promise<PublishResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.', session: null };

      if (video) {
        return publishVideoPost({ caption, video, purpose, communityId }, previousSession, userId, onStageChange);
      }

      const format = image ? 'photo' : 'text';
      const parsed = createPostSchema.safeParse({
        format,
        caption: caption || undefined,
        purpose,
        communityId,
        media: image
          ? [{ position: 0, mediaType: 'image', storagePath: 'pending', width: image.width, height: image.height }]
          : [],
      });
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid post.', session: null };
      }

      // Same pattern as Recommendation's image flow: the id is reserved
      // client-side and used as both the storage path segment and the
      // p_id the RPC creates the row with, so an uploaded image and its
      // eventual feed_items row agree from the start.
      let id: string | null = null;
      // Task 3.1: create_post now takes a p_media array, not flat
      // p_image_* params — this is the minimal change to keep the
      // existing photo flow working through the new signature. No video
      // selection/capture/preview/poster/playback UI is added here; that
      // is Task 3.2 onward.
      const media: {
        position: number;
        media_type: 'image';
        storage_path: string;
        width: number;
        height: number;
      }[] = [];
      if (image) {
        id = Crypto.randomUUID();
        const path = `${userId}/${id}/image.${image.extension}`;
        const response = await fetch(image.uri);
        // React Native conformance: storage-js 2.110.7 documents that Blob/File/
        // FormData uploads "do not work as intended" on React Native and to upload
        // an ArrayBuffer instead. Pass the fetched bytes as an ArrayBuffer; since
        // blob.type is no longer available, derive the content type locally.
        const body = await response.arrayBuffer();
        const { error: uploadError } = await supabase.storage
          .from('post-media')
          .upload(path, body, { contentType: imageContentType(image.extension) });
        if (uploadError) return { ok: false, error: friendlyError(uploadError, 'Could not upload image.'), session: null };
        media.push({
          position: 0,
          media_type: 'image',
          storage_path: path,
          width: image.width,
          height: image.height,
        });
      }

      const { error } = await supabase.rpc('create_post', {
        p_caption: parsed.data.caption ?? null,
        p_format: parsed.data.format,
        p_media: media,
        p_id: id,
        p_purpose: parsed.data.purpose ?? null,
        p_community_id: parsed.data.communityId ?? null,
      });

      if (error) return { ok: false, error: friendlyError(error, 'Could not share your post.'), session: null };
      return { ok: true };
    },
    [userId]
  );

  return { createPost };
}
