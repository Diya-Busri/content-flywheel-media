import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const BUCKET = 'profile-media';
const MAX_BYTES = 8 * 1024 * 1024; // 8 MiB — matches the bucket's own server-side limit
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

function extensionFor(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}

/**
 * profile-media is a public bucket (see 20260722100000_create_profile_media_
 * storage.sql's own comment) — object GETs bypass storage.objects RLS
 * entirely, so a plain public URL is correct here, unlike post-media/
 * progress-media/recommendation-media's signed-URL helper in
 * feed-item-mapping.ts. Shared by every profile-media field (avatar,
 * banner, and later brand logo) — they all resolve through the one bucket.
 */
export function getProfileMediaUrl(path: string | null | undefined): string | null {
  if (!supabase || !path) return null;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * profiles columns backed by the profile-media bucket. Extend this union
 * (and packages/shared/src/types.ts's Profile/OwnProfile interfaces) as
 * each new field ships. brand_logo_path's schema/view/RPC plumbing landed
 * in Task 2.5; this union entry (Task 8.3) is what actually makes it
 * writable via the shared upload mechanics below.
 */
export type ProfileMediaField = 'avatar_path' | 'banner_path' | 'brand_logo_path';

type ProfileMediaFieldConfig = {
  /** The profiles column this field persists its storage path to. */
  column: ProfileMediaField;
  /** Storage path segment: `{userId}/{pathSegment}-{uuid}.{ext}`. */
  pathSegment: string;
  /** expo-image-picker crop aspect ratio for this field's picker step. */
  aspect: [number, number];
};

/**
 * Shared upload/replace/remove mechanics for every profile-media field —
 * the single implementation of validation, unique path generation, upload,
 * profiles-column persistence, rollback cleanup if persistence fails,
 * replacement cleanup, removal, and refresh/sync. Introduced in Task 2.3
 * when banner joined avatar (Task 2.2) and both needed near-identical
 * mechanics; field-specific hooks below (useAvatar, useBanner, and later
 * useBrandLogo) are thin wrappers supplying only what differs between
 * fields — which column, which path segment, which crop aspect. Extend
 * this for any future profile-media field; never fork a parallel
 * use-<field>.ts implementation.
 *
 * Deliberately separate from updateProfile (auth-context.tsx), which
 * covers the deferred, form-submit-driven display_name/bio/is_private
 * fields — a profile-media field commits immediately on picking/removing,
 * a different interaction lifecycle that updateProfile's contract isn't
 * shaped for.
 */
export function useProfileMediaUpload({ column, pathSegment, aspect }: ProfileMediaFieldConfig) {
  const { session, profile, refreshProfile } = useAuth();
  const userId = session?.user.id ?? null;

  const upload = useCallback(async (): Promise<ActionResult> => {
    if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return { ok: false, error: 'Photo library permission is required.' };

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: true,
      aspect,
    });
    if (result.canceled || result.assets.length === 0) return { ok: true };

    const asset = result.assets[0];
    const mimeType = asset.mimeType ?? 'image/jpeg';
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return { ok: false, error: 'Choose a JPEG, PNG, or WEBP image.' };
    }
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      return { ok: false, error: 'Image must be 8 MB or smaller.' };
    }

    const response = await fetch(asset.uri);
    // React Native conformance: storage-js 2.110.7 documents that Blob/File/
    // FormData uploads "do not work as intended" on React Native and to upload
    // an ArrayBuffer instead. mimeType (captured/validated above) is unchanged
    // and remains the content type; only the upload body representation changes.
    const body = await response.arrayBuffer();
    if (body.byteLength > MAX_BYTES) {
      return { ok: false, error: 'Image must be 8 MB or smaller.' };
    }

    // Captured before the upload, not after — this is the object that will
    // need best-effort cleanup once the new one is confirmed live.
    const previousPath = profile?.[column] ?? null;
    const path = `${userId}/${pathSegment}-${Crypto.randomUUID()}.${extensionFor(mimeType)}`;

    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: mimeType });
    if (uploadError) return { ok: false, error: friendlyError(uploadError, 'Could not upload image.') };

    const { error: updateError } = await supabase.from('profiles').update({ [column]: path }).eq('id', userId);
    if (updateError) {
      // Nothing ever referenced this object — best-effort delete it (rollback
      // cleanup) so a failed save doesn't silently leak storage.
      await supabase.storage.from(BUCKET).remove([path]);
      return { ok: false, error: friendlyError(updateError, 'Could not save your changes.') };
    }

    await refreshProfile();

    // Best-effort: replacement always uses a brand-new unique path, so a
    // failed delete here never leaves a stale image visible — only an
    // unreferenced object behind, a storage-hygiene concern, not a
    // correctness one (see the Task 2.1 storage migration's own comment).
    if (previousPath) {
      const { error: removeError } = await supabase.storage.from(BUCKET).remove([previousPath]);
      if (removeError) console.warn(`[profile-media] failed to delete previous ${column} object:`, removeError.message);
    }

    return { ok: true };
  }, [userId, profile, refreshProfile, column, pathSegment, aspect]);

  const remove = useCallback(async (): Promise<ActionResult> => {
    if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };
    const previousPath = profile?.[column] ?? null;
    if (!previousPath) return { ok: true };

    const { error: updateError } = await supabase.from('profiles').update({ [column]: null }).eq('id', userId);
    if (updateError) return { ok: false, error: friendlyError(updateError, 'Could not remove.') };

    await refreshProfile();

    const { error: removeError } = await supabase.storage.from(BUCKET).remove([previousPath]);
    if (removeError) console.warn(`[profile-media] failed to delete removed ${column} object:`, removeError.message);

    return { ok: true };
  }, [userId, profile, refreshProfile, column]);

  return { upload, remove };
}

/** Square crop — matches every existing avatar-shaped circle in the UI. */
export function useAvatar() {
  const { upload, remove } = useProfileMediaUpload({ column: 'avatar_path', pathSegment: 'avatar', aspect: [1, 1] });
  return { uploadAvatar: upload, removeAvatar: remove };
}

/** Wide crop — a profile header banner, not a circle. */
export function useBanner() {
  const { upload, remove } = useProfileMediaUpload({ column: 'banner_path', pathSegment: 'banner', aspect: [3, 1] });
  return { uploadBanner: upload, removeBanner: remove };
}

/**
 * Square crop, like avatar — a logo/badge reads naturally square, unlike
 * banner's wide header strip. Task 8.3: makes the Task 2.5 schema field
 * actually writable, via the same shared upload/replace/remove/rollback/
 * cleanup mechanics avatar and banner already use — no new mechanism.
 */
export function useBrandLogo() {
  const { upload, remove } = useProfileMediaUpload({
    column: 'brand_logo_path',
    pathSegment: 'logo',
    aspect: [1, 1],
  });
  return { uploadBrandLogo: upload, removeBrandLogo: remove };
}
