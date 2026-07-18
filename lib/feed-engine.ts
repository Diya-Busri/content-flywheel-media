import type { FeedItem, FeedStudioSettings, InteractivePost, Post, PostCategory } from "./types";

export const categoryLabels: Record<PostCategory, string> = {
  comedy: "Comedy",
  education: "Learning",
  lifestyle: "Lifestyle",
  music: "Music",
  sports: "Sports",
  food: "Food",
  tech: "Technology",
  art: "Art & Design",
  travel: "Travel",
  pets: "Pets",
  news: "News",
  gaming: "Gaming",
};

/**
 * Pure scoring function so /feed-studio's live preview and /feed's real
 * ordering share identical behavior.
 */
export function rankPosts(allPosts: Post[], settings: FeedStudioSettings): Post[] {
  const scored = allPosts
    .filter((post) => passesHardFilters(post, settings))
    .map((post) => ({ post, score: scorePost(post, settings) }));

  if (settings.chronologicalVsRecommended <= 5) {
    return scored
      .sort((a, b) => new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime())
      .map((s) => s.post);
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.post);
}

interface HardFilterable {
  isPolitical: boolean;
  isShopping: boolean;
  isAiGenerated: boolean;
}

function passesHardFilters(post: HardFilterable, settings: FeedStudioSettings): boolean {
  if (post.isPolitical && settings.politicalContent === "hidden") return false;
  if (post.isShopping && settings.shoppingContent === "hidden") return false;
  if (post.isAiGenerated && settings.aiGeneratedContent === "hidden") return false;
  return true;
}

/**
 * Mixes Interactive Posts into an already-ranked Discover feed — one every
 * few regular posts — respecting the same Feed Studio content-visibility
 * filters. Interactive Posts never replace or reorder the regular posts;
 * they're inserted between them.
 */
export function buildDiscoverFeedItems(
  rankedPosts: Post[],
  interactivePosts: InteractivePost[],
  settings: FeedStudioSettings,
  interval = 4,
): FeedItem[] {
  const eligibleInteractive = interactivePosts.filter((post) => passesHardFilters(post, settings));
  const items: FeedItem[] = [];
  let interactiveIndex = 0;

  rankedPosts.forEach((post, index) => {
    items.push({ kind: "post", id: post.id, post });
    const shouldInsert = (index + 1) % interval === 0 && eligibleInteractive.length > 0;
    if (shouldInsert) {
      const interactive = eligibleInteractive[interactiveIndex % eligibleInteractive.length];
      items.push({ kind: "interactive", id: interactive.id, post: interactive });
      interactiveIndex += 1;
    }
  });

  return items;
}

function scorePost(post: Post, settings: FeedStudioSettings): number {
  let score = 100;

  const recencyHours = (Date.now() - new Date(post.createdAt).getTime()) / 36e5;
  const recencyBoost = Math.max(0, 30 - recencyHours * 0.3);
  score += recencyBoost * (settings.chronologicalVsRecommended / 100);

  const discoveryWeight = settings.friendsVsDiscovery / 100;
  if (post.isFollowedAuthor) {
    score += (1 - discoveryWeight) * 60;
  } else {
    score += discoveryWeight * 45;
  }

  const newCreatorWeight = settings.followingVsNew / 100;
  if (post.isFollowedAuthor) {
    score += (1 - newCreatorWeight) * 25;
  } else {
    score += newCreatorWeight * 35;
  }

  const categoryWeight = settings.categoryWeights[post.category] ?? 50;
  score += (categoryWeight - 50) * 0.6;

  if (post.isLocal) {
    score += (settings.localContent - 50) * 0.4;
  }

  if (post.isFromSmallCreator) {
    score += settings.smallCreatorBoost * 0.5;
  }

  if (post.isPolitical && settings.politicalContent === "reduced") {
    score -= 40;
  }

  if (post.isShopping && settings.shoppingContent === "reduced") {
    score -= 35;
  }

  if (post.isAiGenerated && settings.aiGeneratedContent === "labeled") {
    score -= 10;
  }

  score += ((100 - settings.repetitionReduction) / 100) * hashJitter(post.id) * 20;

  return score;
}

function hashJitter(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
    hash |= 0;
  }
  return (Math.abs(hash) % 100) / 100;
}

/**
 * Short, plain-English reasons a specific post is showing up, driven by the
 * same signals scorePost() uses — powers the "Why this post?" panel.
 */
export function getPostReasons(post: Post, settings: FeedStudioSettings): string[] {
  const reasons: string[] = [];

  if (post.isFollowedAuthor) {
    reasons.push("You follow this creator");
  } else if (settings.friendsVsDiscovery >= 60) {
    reasons.push("Discovery is turned up");
  }

  if (post.isFromSmallCreator && settings.smallCreatorBoost >= 45) {
    reasons.push("Emerging creator");
  }

  const categoryWeight = settings.categoryWeights[post.category] ?? 50;
  if (categoryWeight >= 60) {
    reasons.push(categoryLabels[post.category]);
  }

  if (post.isLocal && settings.localContent >= 45) {
    reasons.push("Local to you");
  }

  if (settings.chronologicalVsRecommended <= 10) {
    reasons.push("Recent post");
  }

  if (post.isAiGenerated && settings.aiGeneratedContent === "labeled") {
    reasons.push("AI-generated, shown as labeled");
  }

  if (reasons.length === 0) {
    reasons.push("Recommended for you");
  }

  return reasons.slice(0, 3);
}

export function summarizeFeedShift(settings: FeedStudioSettings): string[] {
  const notes: string[] = [];

  if (settings.friendsVsDiscovery <= 25) notes.push("Mostly people you know");
  else if (settings.friendsVsDiscovery >= 75) notes.push("Mostly new discovery");
  else notes.push("Balanced mix of friends and discovery");

  if (settings.chronologicalVsRecommended <= 10) notes.push("Newest posts first, no ranking");
  else if (settings.chronologicalVsRecommended >= 80) notes.push("Heavily recommended ordering");

  if (settings.smallCreatorBoost >= 60) notes.push("Boosting smaller creators");
  if (settings.repetitionReduction >= 70) notes.push("Actively reducing repeat topics");
  if (settings.politicalContent === "hidden") notes.push("Political content hidden");
  if (settings.shoppingContent === "hidden") notes.push("Shopping content hidden");
  if (settings.aiGeneratedContent === "hidden") notes.push("AI-generated content hidden");

  return notes;
}
