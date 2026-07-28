import { createRecommendationSchema, type GoalCategory } from '@feedforward/shared';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';

import type { ActionResult } from '@/lib/auth-context';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

function friendlyError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

export type PickedRecommendationImage = {
  uri: string;
  width: number;
  height: number;
  /** File extension inferred from the asset, defaulting to jpg — Supabase
   * Storage doesn't need a "real" extension to serve the object correctly,
   * this is only for a tidier storage path. */
  extension: string;
  /** The picker's reported MIME type, carried so the upload can set an
   * accurate contentType without a Blob (React Native conformance — see the
   * upload below). Null when the picker doesn't report one. */
  mimeType: string | null;
};

/**
 * F3 (Year 1.5 frontend audit) — discriminated result, mirroring use-
 * create-post.ts's own PickImageResult (kept as an independent type
 * rather than a shared import, to keep this a small, low-risk, per-file
 * change rather than a cross-file consolidation). Before F3 this
 * returned `PickedRecommendationImage | null`, so a denied permission or
 * a genuine picker error was indistinguishable from a plain cancel, and
 * neither was ever surfaced to the user.
 */
export type PickRecommendationImageResult =
  | { status: 'selected'; image: PickedRecommendationImage }
  | { status: 'canceled' }
  | { status: 'permission_denied'; canAskAgain: boolean }
  | { status: 'error'; error: string };

/**
 * Wraps expo-image-picker's camera-roll flow — the first place in this app
 * that actually picks and uploads user media (Progress Update deferred
 * media entirely; edit-profile.tsx's avatar upload is still a "coming
 * soon" placeholder). Requests permission each call rather than caching
 * the result — expo-image-picker's own request function already no-ops
 * quickly if permission was already granted, so there's no need to track
 * that state here too.
 */
export async function pickRecommendationImage(): Promise<PickRecommendationImageResult> {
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
        mimeType: asset.mimeType ?? null,
      },
    };
  } catch (error) {
    return { status: 'error', error: friendlyError(error, "Couldn't open your photos.") };
  }
}

export type CreateRecommendationParams = {
  title: string;
  reason: string;
  linkUrl: string | null;
  goalCategory: GoalCategory | null;
  image: PickedRecommendationImage | null;
};

/**
 * Kept separate from feed-context.tsx (which owns feed *reading* and
 * mutating *existing* items, not creation flows) — same posture as
 * use-create-progress-update.ts. Uploads the picked image to the
 * recommendation-media bucket before calling the RPC, since the RPC needs
 * a storage path, not a local file URI.
 */
export function useCreateRecommendation() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createRecommendation = useCallback(
    async ({ title, reason, linkUrl, goalCategory, image }: CreateRecommendationParams): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };

      const parsed = createRecommendationSchema.safeParse({
        title,
        reason,
        linkUrl: linkUrl || null,
        goalCategory,
      });
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid recommendation.' };
      }

      // The recommendation-media storage policy parses the recommendation
      // id out of the upload path's second segment and joins feed_items on
      // it — so when there's an image, this id has to be reserved and used
      // as the actual feed_items.id the RPC creates, not left for the
      // server to choose afterward. create_recommendation's p_id param
      // exists specifically for this: pass the same id used in the upload
      // path so the row and the object agree. Text-only recommendations
      // have nothing to pre-reserve a path for, so p_id stays null and the
      // server generates one as usual.
      let id: string | null = null;
      let imagePath: string | null = null;
      let imageWidth: number | null = null;
      let imageHeight: number | null = null;
      if (image) {
        id = Crypto.randomUUID();
        const path = `${userId}/${id}/image.${image.extension}`;
        const response = await fetch(image.uri);
        // React Native conformance: storage-js 2.110.7 documents that Blob/File/
        // FormData uploads "do not work as intended" on React Native and to upload
        // an ArrayBuffer instead. The picker's asset.mimeType (carried on the
        // picked image) remains the content type — only the body representation
        // changes.
        const body = await response.arrayBuffer();
        const { error: uploadError } = await supabase.storage
          .from('recommendation-media')
          .upload(path, body, { contentType: image.mimeType || 'image/jpeg' });
        if (uploadError) return { ok: false, error: friendlyError(uploadError, 'Could not upload image.') };
        imagePath = path;
        imageWidth = image.width;
        imageHeight = image.height;
      }

      const { error } = await supabase.rpc('create_recommendation', {
        p_title: parsed.data.title,
        p_reason: parsed.data.reason,
        p_link_url: parsed.data.linkUrl ?? null,
        p_goal_category: parsed.data.goalCategory ?? null,
        p_image_path: imagePath,
        p_image_width: imageWidth,
        p_image_height: imageHeight,
        p_id: id,
      });

      if (error) return { ok: false, error: friendlyError(error, 'Could not share your recommendation.') };
      return { ok: true };
    },
    [userId]
  );

  return { createRecommendation };
}
