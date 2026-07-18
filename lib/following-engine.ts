import type { FollowingPreferences, Post, User } from "./types";

export interface CreatorGroup {
  author: User;
  posts: Post[]; // oldest first, so "catching up" reads in order
}

export function getFollowedPosts(
  allPosts: Post[],
  usersById: Record<string, User>,
  mutedAccountIds: string[],
): Post[] {
  return allPosts.filter((post) => {
    if (!post.isFollowedAuthor) return false;
    if (mutedAccountIds.includes(post.authorId)) return false;
    return Boolean(usersById[post.authorId]);
  });
}

function sortByCreatedAtAsc(a: Post, b: Post): number {
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

function sortByCreatedAtDesc(a: Post, b: Post): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/**
 * Groups posts by creator (oldest-first within each group) and orders the
 * groups themselves by that creator's most recent post — so the feed stays
 * chronological at the "who's most recently active" level even though each
 * slot may contain several updates.
 */
export function groupIntoCreatorStacks(posts: Post[], usersById: Record<string, User>): CreatorGroup[] {
  const byAuthor = new Map<string, Post[]>();
  for (const post of posts) {
    const list = byAuthor.get(post.authorId) ?? [];
    list.push(post);
    byAuthor.set(post.authorId, list);
  }

  const groups: CreatorGroup[] = [];
  byAuthor.forEach((authorPosts, authorId) => {
    const author = usersById[authorId];
    if (!author) return;
    groups.push({ author, posts: [...authorPosts].sort(sortByCreatedAtAsc) });
  });

  groups.sort((a, b) => {
    const aLatest = a.posts[a.posts.length - 1];
    const bLatest = b.posts[b.posts.length - 1];
    return sortByCreatedAtDesc(aLatest, bLatest);
  });

  return groups;
}

export function isPostNew(post: Post, lastVisitAt: string): boolean {
  return new Date(post.createdAt).getTime() > new Date(lastVisitAt).getTime();
}

export interface CatchUpSummary {
  newPostCount: number;
  newPeopleCount: number;
}

export function getCatchUpSummary(posts: Post[], lastVisitAt: string): CatchUpSummary {
  const newPosts = posts.filter((post) => isPostNew(post, lastVisitAt));
  const newPeople = new Set(newPosts.map((post) => post.authorId));
  return { newPostCount: newPosts.length, newPeopleCount: newPeople.size };
}

/**
 * One (or a few, per preference) posts per followed creator — their most
 * recent update — so a full catch-up takes seconds, not a full scroll.
 */
export function getQuickCatchUpGroups(
  posts: Post[],
  usersById: Record<string, User>,
  preferences: FollowingPreferences,
): CreatorGroup[] {
  const groups = groupIntoCreatorStacks(posts, usersById);
  const capped = groups.map((group) => ({
    author: group.author,
    posts: group.posts.slice(-preferences.maxPostsPerCreatorQuickCatchUp),
  }));

  if (!preferences.closeFriendsPriority) return capped;

  return [...capped].sort((a, b) => {
    if (a.author.isCloseFriend === b.author.isCloseFriend) return 0;
    return a.author.isCloseFriend ? -1 : 1;
  });
}

export function getCloseFriendsPosts(posts: Post[], usersById: Record<string, User>): Post[] {
  return posts.filter((post) => usersById[post.authorId]?.isCloseFriend);
}

/**
 * Posts from (and including) the last-viewed post onward, so "Continue"
 * picks up right where the user left off instead of the very top.
 */
export function getContinuePosts(posts: Post[], lastViewedPostId: string | null): Post[] {
  if (!lastViewedPostId) return posts;
  const sorted = [...posts].sort(sortByCreatedAtDesc);
  const lastViewed = sorted.find((post) => post.id === lastViewedPostId);
  if (!lastViewed) return posts;
  const cutoff = new Date(lastViewed.createdAt).getTime();
  return sorted.filter((post) => new Date(post.createdAt).getTime() <= cutoff);
}
