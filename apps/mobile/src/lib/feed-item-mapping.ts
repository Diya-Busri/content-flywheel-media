import type {
  FeedHelpRequest,
  FeedItem,
  FeedItemBase,
  FeedItemKind,
  FeedItemStatus,
  FeedItemVisibility,
  FeedOffer,
  FeedOpportunity,
  FeedPoll,
  FeedPollMedia,
  FeedPost,
  FeedPostMedia,
  FeedProgressUpdate,
  FeedProgressUpdateMedia,
  FeedRecommendation,
  FeedRecommendationImage,
  GoalStage,
  PostPurpose,
} from '@feedforward/shared';

import { supabase } from '@/lib/supabase';

/**
 * Task 1.2: the single RPC-row-to-FeedItem mapper and signed-media-URL
 * resolver, shared by every RPC that returns this row shape
 * (get_opportunity_feed, get_profile_feed, search_feed_items) — previously
 * feed-context.tsx and use-profile-feed.ts each carried their own copy
 * (use-search.ts already reused use-profile-feed.ts's), which had started
 * to drift in nothing but log-message prefixes. Consolidated here so a
 * future kind's payload shape only needs to change in one place.
 */

/** The 'post' kind's jsonb payload shape, as built by each RPC's post arm
 * — mirrors get_home_feed's row shape minus the fields already covered by
 * the envelope (id/author/created_at/...). */
type PostPayload = {
  format: FeedPost['format'];
  caption: string | null;
  status: FeedPost['status'];
  purpose: PostPurpose | null;
  like_count: number;
  comment_count: number;
  bookmark_count: number;
  repost_count: number;
  share_count: number;
  liked: boolean;
  bookmarked: boolean;
  /** Raw jsonb_agg — no url/poster_url yet, those are filled in by
   * resolveMediaUrls after this row is mapped. */
  media: Omit<FeedPostMedia, 'url' | 'poster_url'>[] | null;
};

/** The 'progress_update' kind's jsonb payload shape, as built by each
 * RPC's progress_update arm. */
type ProgressUpdatePayload = {
  body: string;
  goal_label: string | null;
  stage_from: GoalStage | null;
  stage_to: GoalStage | null;
  purpose: PostPurpose | null;
  bookmarked: boolean;
  comment_count: number;
  media: Omit<FeedProgressUpdateMedia, 'url' | 'poster_url'>[] | null;
};

/** The 'recommendation' kind's jsonb payload shape, as built by each RPC's
 * recommendation arm. No `media` array (unlike Post/Progress Update) — a
 * recommendation carries at most one plain image, not an ordered list, so
 * `image` is a single nullable object instead. */
type RecommendationPayload = {
  title: string;
  reason: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
  image: Omit<FeedRecommendationImage, 'url'> | null;
};

/** The 'opportunity'/'help_request' kinds' jsonb payload shape, as built by
 * each RPC's opportunity/help_request arms. Identical shape for both — see
 * LISTING_KINDS's comment on why the two kinds still get separate FeedItem
 * variants despite this. */
type ListingPayload = {
  title: string;
  description: string;
  link_url: string | null;
  bookmarked: boolean;
  comment_count: number;
};

/** The 'offer' kind's jsonb payload shape, as built by each RPC's offer
 * arm. No link_url (internally listed) and no comment_count (never part
 * of Phase 14's approved scope — see the offer arm's own migration
 * comment). `status` is present only from get_profile_feed's arm
 * (20260730190000) — get_opportunity_feed's and search_feed_items' arms
 * only ever return active offers and omit this key entirely, which is
 * why FeedOffer['status'] is optional. */
type OfferPayload = {
  title: string;
  description: string;
  status?: 'active' | 'archived';
  bookmarked: boolean;
};

/** The 'poll' kind's jsonb payload shape, as built by each RPC's poll
 * arm (Task 10.4, closed_at added Task 10.7). No like_count/bookmarked —
 * see FeedPoll's own comment on why. */
type PollPayload = {
  question: string;
  closed_at: string | null;
  comment_count: number;
  media: Omit<FeedPollMedia, 'url' | 'poster_url'>[] | null;
};

/** The common row envelope every consuming RPC (get_opportunity_feed,
 * get_profile_feed, search_feed_items) returns. get_opportunity_feed's own
 * row additionally carries `rank_score`/`page_rank` — that extension stays
 * local to feed-context.tsx, since ranking/pagination fields are specific
 * to that one RPC, not part of the row shape every consumer shares. */
export type FeedItemRpcRow = {
  id: string;
  kind: FeedItemKind;
  author_id: string;
  status: FeedItemStatus;
  visibility: FeedItemVisibility;
  goal_category: string | null;
  obstacle_tag_slugs: string[] | null;
  intent_slugs: string[] | null;
  skill_tags: string[] | null;
  location_slug: string | null;
  language: string | null;
  seq: number;
  created_at: string;
  updated_at: string;
  author_username: string;
  author_display_name: string | null;
  author_avatar_path: string | null;
  author_is_private: boolean;
  payload: unknown;
};

export function mapRpcRowToFeedItem(row: FeedItemRpcRow): FeedItem | null {
  const base: FeedItemBase = {
    id: row.id,
    author: {
      id: row.author_id,
      username: row.author_username,
      display_name: row.author_display_name,
      avatar_path: row.author_avatar_path,
      is_private: row.author_is_private,
    },
    status: row.status,
    visibility: row.visibility,
    goal_category: row.goal_category,
    obstacle_tag_slugs: row.obstacle_tag_slugs ?? [],
    intent_slugs: row.intent_slugs ?? [],
    skill_tags: row.skill_tags ?? [],
    location_slug: row.location_slug,
    language: row.language,
    seq: row.seq,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  switch (row.kind) {
    case 'post': {
      const payload = row.payload as PostPayload;
      const post: FeedPost = {
        id: row.id,
        author_id: row.author_id,
        format: payload.format,
        caption: payload.caption,
        status: payload.status,
        purpose: payload.purpose,
        // Not yet returned by any feed RPC (Task 9.4 is infrastructure
        // only — see Post.community_id's own comment). Always null here
        // until a later task adds it to the RPC's jsonb payload.
        community_id: null,
        like_count: payload.like_count,
        comment_count: payload.comment_count,
        bookmark_count: payload.bookmark_count,
        repost_count: payload.repost_count,
        share_count: payload.share_count,
        seq: row.seq,
        created_at: row.created_at,
        updated_at: row.updated_at,
        liked: payload.liked,
        bookmarked: payload.bookmarked,
        media: (payload.media ?? []).map((item) => ({ ...item, url: null, poster_url: null })),
        author: base.author,
      };
      return { ...base, kind: 'post', post };
    }
    case 'progress_update': {
      const payload = row.payload as ProgressUpdatePayload;
      const progress_update: FeedProgressUpdate = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        goal_label: payload.goal_label,
        stage_from: payload.stage_from,
        stage_to: payload.stage_to,
        body: payload.body,
        purpose: payload.purpose,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        media: (payload.media ?? []).map((item) => ({ ...item, url: null, poster_url: null })),
        created_at: row.created_at,
      };
      return { ...base, kind: 'progress_update', progress_update };
    }
    case 'recommendation': {
      const payload = row.payload as RecommendationPayload;
      const recommendation: FeedRecommendation = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        reason: payload.reason,
        link_url: payload.link_url,
        goal_category: row.goal_category as FeedRecommendation['goal_category'],
        image: payload.image ? { ...payload.image, url: null } : null,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'recommendation', recommendation };
    }
    case 'opportunity': {
      const payload = row.payload as ListingPayload;
      const opportunity: FeedOpportunity = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        description: payload.description,
        link_url: payload.link_url,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'opportunity', opportunity };
    }
    case 'help_request': {
      const payload = row.payload as ListingPayload;
      const help_request: FeedHelpRequest = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        description: payload.description,
        link_url: payload.link_url,
        bookmarked: payload.bookmarked,
        comment_count: payload.comment_count,
        created_at: row.created_at,
      };
      return { ...base, kind: 'help_request', help_request };
    }
    case 'poll': {
      const payload = row.payload as PollPayload;
      const poll: FeedPoll = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        question: payload.question,
        closed_at: payload.closed_at,
        comment_count: payload.comment_count,
        media: (payload.media ?? []).map((item) => ({ ...item, url: null, poster_url: null })),
        created_at: row.created_at,
      };
      return { ...base, kind: 'poll', poll };
    }
    case 'offer': {
      const payload = row.payload as OfferPayload;
      const offer: FeedOffer = {
        id: row.id,
        author_id: row.author_id,
        author: base.author,
        title: payload.title,
        description: payload.description,
        status: payload.status,
        bookmarked: payload.bookmarked,
        created_at: row.created_at,
      };
      return { ...base, kind: 'offer', offer };
    }
    default:
      // Kinds beyond post/progress_update/recommendation/opportunity/
      // help_request/poll don't have a client-side variant yet. Skipping
      // unknown kinds rather than throwing keeps this forward-compatible
      // if an RPC ever returns a kind this build of the client doesn't
      // know how to render yet.
      console.warn(`[feed] skipping feed item of unhandled kind: ${row.kind}`);
      return null;
  }
}

// Post-media, progress-media and recommendation-media are all private
// buckets (see each storage migration's comment on why), so a raw
// storage_path/poster_path is never directly loadable — every page's media
// is resolved to short-lived signed URLs right after fetching, one batched
// call per bucket rather than one per image. 1 hour is long enough for a
// normal scroll session and short enough to bound exposure if a URL is
// ever captured somewhere it shouldn't be (logs, screenshots).
const SIGNED_URL_EXPIRY_SECONDS = 60 * 60;

async function signUrlsForBucket(bucket: string, paths: Set<string>): Promise<Map<string, string>> {
  const urlByPath = new Map<string, string>();
  if (!supabase || paths.size === 0) return urlByPath;
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(Array.from(paths), SIGNED_URL_EXPIRY_SECONDS);
  if (error) {
    console.warn(`[feed] failed to sign media URLs for ${bucket}:`, error.message);
    return urlByPath;
  }
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
  }
  return urlByPath;
}

function resolveOne<T extends { storage_path: string; poster_path: string | null }>(
  media: T,
  urlByPath: Map<string, string>
): T & { url: string | null; poster_url: string | null } {
  return {
    ...media,
    url: urlByPath.get(media.storage_path) ?? null,
    poster_url: media.poster_path ? (urlByPath.get(media.poster_path) ?? null) : null,
  };
}

/** A recommendation's image has no poster_path (no video variant), so it
 * can't satisfy resolveOne's generic constraint — this is the one-off
 * equivalent for a single, plain image field instead of a media array. */
function resolveImage(
  image: Omit<FeedRecommendationImage, 'url'> | null,
  urlByPath: Map<string, string>
): FeedRecommendationImage | null {
  if (!image) return null;
  return { ...image, url: urlByPath.get(image.storage_path) ?? null };
}

export async function resolveMediaUrls(items: FeedItem[]): Promise<FeedItem[]> {
  if (!supabase) return items;
  const postPaths = new Set<string>();
  const progressPaths = new Set<string>();
  // Poll media shares this same Set — poll_media reuses the existing
  // recommendation-media bucket verbatim (Task 10.3), no dedicated
  // poll-media bucket, so a single signing call already covers both.
  const recommendationPaths = new Set<string>();
  for (const item of items) {
    if (item.kind === 'post') {
      for (const media of item.post.media) {
        postPaths.add(media.storage_path);
        if (media.poster_path) postPaths.add(media.poster_path);
      }
    } else if (item.kind === 'progress_update') {
      for (const media of item.progress_update.media) {
        progressPaths.add(media.storage_path);
        if (media.poster_path) progressPaths.add(media.poster_path);
      }
    } else if (item.kind === 'recommendation') {
      if (item.recommendation.image) recommendationPaths.add(item.recommendation.image.storage_path);
    } else if (item.kind === 'poll') {
      for (const media of item.poll.media) {
        recommendationPaths.add(media.storage_path);
        if (media.poster_path) recommendationPaths.add(media.poster_path);
      }
    }
  }
  if (postPaths.size === 0 && progressPaths.size === 0 && recommendationPaths.size === 0) return items;

  const [postUrlByPath, progressUrlByPath, recommendationUrlByPath] = await Promise.all([
    signUrlsForBucket('post-media', postPaths),
    signUrlsForBucket('progress-media', progressPaths),
    signUrlsForBucket('recommendation-media', recommendationPaths),
  ]);

  return items.map((item) => {
    if (item.kind === 'post') {
      return { ...item, post: { ...item.post, media: item.post.media.map((media) => resolveOne(media, postUrlByPath)) } };
    }
    if (item.kind === 'progress_update') {
      return {
        ...item,
        progress_update: {
          ...item.progress_update,
          media: item.progress_update.media.map((media) => resolveOne(media, progressUrlByPath)),
        },
      };
    }
    if (item.kind === 'recommendation') {
      return {
        ...item,
        recommendation: {
          ...item.recommendation,
          image: resolveImage(item.recommendation.image, recommendationUrlByPath),
        },
      };
    }
    if (item.kind === 'poll') {
      return { ...item, poll: { ...item.poll, media: item.poll.media.map((media) => resolveOne(media, recommendationUrlByPath)) } };
    }
    return item;
  });
}
