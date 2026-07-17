import type { FeedStudioSettings, Post } from "./types";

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

function passesHardFilters(post: Post, settings: FeedStudioSettings): boolean {
  if (post.isPolitical && settings.politicalContent === "hidden") return false;
  if (post.isShopping && settings.shoppingContent === "hidden") return false;
  if (post.isAiGenerated && settings.aiGeneratedContent === "hidden") return false;
  return true;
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
