import { createPostSchema } from '@feedforward/shared';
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

export type PickedPostImage = {
  uri: string;
  width: number;
  height: number;
  /** File extension inferred from the asset, defaulting to jpg — same
   * posture as use-create-recommendation.ts's own picker. */
  extension: string;
};

/** Same expo-image-picker flow as Recommendation's composer — reused
 * directly, no new picker logic. */
export async function pickPostImage(): Promise<PickedPostImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    allowsEditing: false,
  });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  const extensionMatch = /\.([a-zA-Z0-9]+)$/.exec(asset.uri);
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    extension: extensionMatch?.[1]?.toLowerCase() ?? 'jpg',
  };
}

export type CreatePostParams = {
  caption: string;
  image: PickedPostImage | null;
};

/**
 * Kept separate from feed-context.tsx, same posture as the other two
 * creation hooks — creation is a one-shot RPC call, not a feed-item
 * mutation. Format is derived from whether an image is attached ('photo'
 * vs 'text'), not chosen by the caller — matches the approved Post
 * architecture: the user creates a Post and attaches media, they don't
 * pick a "post type."
 */
export function useCreatePost() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const createPost = useCallback(
    async ({ caption, image }: CreatePostParams): Promise<ActionResult> => {
      if (!supabase || !userId) return { ok: false, error: 'Not signed in.' };

      const format = image ? 'photo' : 'text';
      const parsed = createPostSchema.safeParse({
        format,
        caption: caption || undefined,
        media: image
          ? [{ mediaType: 'image', storagePath: 'pending', width: image.width, height: image.height }]
          : [],
      });
      if (!parsed.success) {
        return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid post.' };
      }

      // Same pattern as Recommendation's image flow: the id is reserved
      // client-side and used as both the storage path segment and the
      // p_id the RPC creates the row with, so an uploaded image and its
      // eventual feed_items row agree from the start.
      let id: string | null = null;
      let imagePath: string | null = null;
      let imageWidth: number | null = null;
      let imageHeight: number | null = null;
      if (image) {
        id = Crypto.randomUUID();
        const path = `${userId}/${id}/image.${image.extension}`;
        const response = await fetch(image.uri);
        const blob = await response.blob();
        const { error: uploadError } = await supabase.storage
          .from('post-media')
          .upload(path, blob, { contentType: blob.type || 'image/jpeg' });
        if (uploadError) return { ok: false, error: friendlyError(uploadError, 'Could not upload image.') };
        imagePath = path;
        imageWidth = image.width;
        imageHeight = image.height;
      }

      const { error } = await supabase.rpc('create_post', {
        p_caption: parsed.data.caption ?? null,
        p_format: parsed.data.format,
        p_image_path: imagePath,
        p_image_width: imageWidth,
        p_image_height: imageHeight,
        p_id: id,
      });

      if (error) return { ok: false, error: friendlyError(error, 'Could not share your post.') };
      return { ok: true };
    },
    [userId]
  );

  return { createPost };
}
