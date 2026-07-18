"use client";

import { useMemo, useState } from "react";
import { usersById } from "@/lib/mock-data";
import { getPostReasons } from "@/lib/feed-engine";
import type { FeedStudioSettings, Post } from "@/lib/types";
import { VideoPost } from "./VideoPost";
import { PhotoPost } from "./PhotoPost";
import { CarouselPost } from "./CarouselPost";
import { TextPost } from "./TextPost";
import { PostOverlay } from "./PostOverlay";
import { EngagementRail } from "./EngagementRail";
import { FeedReasonPanel } from "./FeedReasonPanel";
import { CommentSheet } from "@/components/post/CommentSheet";

interface ImmersivePostProps {
  post: Post;
  isActive: boolean;
  preload: "auto" | "metadata" | "none";
  muted: boolean;
  settings: FeedStudioSettings;
  registerRef: (el: HTMLElement | null) => void;
}

export function ImmersivePost({ post, isActive, preload, muted, settings, registerRef }: ImmersivePostProps) {
  const author = usersById[post.authorId];
  const reasons = useMemo(() => getPostReasons(post, settings), [post, settings]);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);

  if (!author) return null;

  return (
    <section
      ref={registerRef}
      data-post-id={post.id}
      className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-black"
      aria-roledescription="slide"
      aria-label={`Post by ${author.displayName}`}
    >
      {post.format === "video" && (
        <VideoPost post={post} isActive={isActive} preload={preload} muted={muted} />
      )}
      {post.format === "photo" && <PhotoPost post={post} isActive={isActive} priority={preload !== "none"} />}
      {post.format === "carousel" && <CarouselPost post={post} />}
      {post.format === "text" && <TextPost post={post} />}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/75 to-transparent"
      />

      <PostOverlay post={post} author={author} reasons={reasons} onOpenReason={() => setReasonOpen(true)} />
      <EngagementRail post={post} author={author} onOpenComments={() => setCommentsOpen(true)} />

      <FeedReasonPanel open={reasonOpen} onClose={() => setReasonOpen(false)} reasons={reasons} />
      <CommentSheet post={post} open={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </section>
  );
}
