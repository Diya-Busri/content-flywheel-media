"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { posts, users, usersById } from "@/lib/mock-data";
import { useFollowing } from "@/lib/following-context";
import {
  getFollowedPosts,
  getCatchUpSummary,
  getQuickCatchUpGroups,
  getCloseFriendsPosts,
  getContinuePosts,
  groupIntoCreatorStacks,
  isPostNew,
  type CreatorGroup,
} from "@/lib/following-engine";
import { CatchUpHeader } from "./CatchUpHeader";
import { LatestPeopleRow } from "./LatestPeopleRow";
import { FollowingPost } from "./FollowingPost";
import { CreatorUpdateStack } from "./CreatorUpdateStack";
import { CaughtUpState } from "./CaughtUpState";
import { FollowingPreferencesPanel } from "./FollowingPreferencesPanel";
import type { FollowingMode } from "./FollowingModeSwitcher";

export function FollowingFeed() {
  const {
    preferences,
    lastVisitAt,
    markCaughtUp,
    lastViewedPostId,
    setLastViewedPostId,
  } = useFollowing();

  const [mode, setMode] = useState<FollowingMode>("quick");
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  // Freeze the visit timestamp for this viewing so "new" badges stay stable
  // even after markCaughtUp() advances it for the *next* visit.
  const [frozenLastVisit] = useState(lastVisitAt);

  useEffect(() => {
    // Recording this visit is a one-time sync on mount, for next time.
    markCaughtUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const followedPosts = useMemo(
    () => getFollowedPosts(posts, usersById, preferences.mutedAccountIds),
    [preferences.mutedAccountIds],
  );

  const summary = useMemo(() => getCatchUpSummary(followedPosts, frozenLastVisit), [followedPosts, frozenLastVisit]);

  const latestPeopleGroups = useMemo(
    () => groupIntoCreatorStacks(followedPosts, usersById),
    [followedPosts],
  );

  const followedAuthors = useMemo(() => users.filter((u) => u.isFollowing), []);

  const groups: CreatorGroup[] = useMemo(() => {
    if (mode === "quick") return getQuickCatchUpGroups(followedPosts, usersById, preferences);

    let basePosts = followedPosts;
    if (mode === "close-friends") basePosts = getCloseFriendsPosts(followedPosts, usersById);
    if (mode === "continue") basePosts = getContinuePosts(followedPosts, lastViewedPostId);

    if (preferences.creatorGrouping) return groupIntoCreatorStacks(basePosts, usersById);

    return [...basePosts]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((post) => ({ author: usersById[post.authorId], posts: [post] }))
      .filter((group): group is CreatorGroup => Boolean(group.author));
  }, [mode, followedPosts, preferences, lastViewedPostId]);

  return (
    <div className="mx-auto max-w-xl">
      <CatchUpHeader
        summary={summary}
        mode={mode}
        onModeChange={setMode}
        hasContinuePoint={Boolean(lastViewedPostId)}
        onOpenPreferences={() => setPreferencesOpen(true)}
      />

      <LatestPeopleRow groups={latestPeopleGroups} lastVisitAt={frozenLastVisit} />

      {groups.length === 0 && followedPosts.length === 0 ? (
        <div className="px-6 py-14 text-center text-sm text-fg-muted">
          You haven&apos;t followed anyone yet.{" "}
          <Link href="/discover" className="text-accent hover:underline">
            Find people to follow
          </Link>
          .
        </div>
      ) : (
        <>
          {groups.map((group) =>
            group.posts.length > 1 ? (
              <CreatorUpdateStack
                key={group.author.id}
                group={group}
                autoplayPreference={preferences.autoplayPreference}
                lastVisitAt={frozenLastVisit}
                onView={setLastViewedPostId}
              />
            ) : (
              <FollowingPost
                key={group.posts[0].id}
                post={group.posts[0]}
                author={group.author}
                autoplayPreference={preferences.autoplayPreference}
                isNew={isPostNew(group.posts[0], frozenLastVisit)}
                onView={setLastViewedPostId}
              />
            ),
          )}
          <CaughtUpState onOpenPreferences={() => setPreferencesOpen(true)} />
        </>
      )}

      <FollowingPreferencesPanel
        open={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
        followedAuthors={followedAuthors}
      />
    </div>
  );
}
