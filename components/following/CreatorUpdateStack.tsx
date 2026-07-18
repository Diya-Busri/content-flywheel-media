"use client";

import { useState, type UIEvent } from "react";
import Link from "next/link";
import { BadgeCheck, Star, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { CommentSheet } from "@/components/post/CommentSheet";
import { isPostNew, type CreatorGroup } from "@/lib/following-engine";
import { timeAgo } from "@/lib/utils";
import type { FollowingPreferences } from "@/lib/types";
import { FollowingPostMedia } from "./FollowingPostMedia";
import { FollowingPostBody } from "./FollowingPostBody";
import { CreatorUpdateProgress } from "./CreatorUpdateProgress";

interface CreatorUpdateStackProps {
  group: CreatorGroup;
  autoplayPreference: FollowingPreferences["autoplayPreference"];
  lastVisitAt: string;
  onView?: (postId: string) => void;
}

export function CreatorUpdateStack({ group, autoplayPreference, lastVisitAt, onView }: CreatorUpdateStackProps) {
  const { author, posts } = group;
  const [index, setIndex] = useState(0);
  const [commentsOpen, setCommentsOpen] = useState(false);

  const activePost = posts[index];
  const newCount = posts.filter((post) => isPostNew(post, lastVisitAt)).length;

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const nextIndex = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIndex !== index) {
      setIndex(nextIndex);
      onView?.(posts[nextIndex].id);
    }
  }

  return (
    <section className="border-b border-border pb-4">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <Link href={`/profile/${author.username}`} className="shrink-0">
          <Avatar user={author} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Link
              href={`/profile/${author.username}`}
              className="truncate text-sm font-semibold text-fg hover:underline"
            >
              {author.displayName}
            </Link>
            {author.isVerified && <BadgeCheck size={14} className="shrink-0 text-accent" />}
            {author.isCloseFriend && <Star size={12} className="shrink-0 fill-accent text-accent" />}
          </div>
          <p className="text-xs text-fg-subtle">
            posted {posts.length} update{posts.length > 1 ? "s" : ""} today
            {newCount > 0 ? ` · ${newCount} new` : ""}
          </p>
        </div>
        <CreatorUpdateProgress index={index} total={posts.length} />
      </div>

      <div
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
        style={{ touchAction: "pan-x" }}
        onScroll={handleScroll}
      >
        {posts.map((post, i) => (
          <div key={post.id} className="w-full shrink-0 snap-start">
            <FollowingPostMedia post={post} autoplayPreference={autoplayPreference} active={i === index} />
          </div>
        ))}
      </div>

      <p className="px-4 pt-2 text-xs text-fg-subtle">
        {timeAgo(activePost.createdAt)} ago{activePost.location ? ` · ${activePost.location}` : ""}
      </p>

      <FollowingPostBody post={activePost} author={author} onOpenComments={() => setCommentsOpen(true)} />

      <Link
        href={`/profile/${author.username}`}
        className="mx-4 mt-3 flex items-center justify-center gap-1 rounded-full border border-border py-2 text-xs font-semibold text-fg-muted hover:border-border-strong hover:text-fg"
      >
        View {author.displayName.split(" ")[0]}&apos;s profile <ChevronRight size={13} />
      </Link>

      <CommentSheet post={activePost} open={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </section>
  );
}
