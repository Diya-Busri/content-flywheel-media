"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, BookmarkCheck } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { CommentSheet } from "@/components/post/CommentSheet";
import { FeedReasonPanel } from "@/components/immersive/FeedReasonPanel";
import { EngagementRail } from "@/components/immersive/EngagementRail";
import { usersById } from "@/lib/mock-data";
import { mediaAssets } from "@/lib/media";
import { useInteractive } from "@/lib/interactive-context";
import { getInteractiveReasons } from "@/lib/interactive-engine";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { FeedStudioSettings, InteractivePost } from "@/lib/types";
import { InteractiveBadge } from "./InteractiveBadge";
import { InteractiveMeta } from "./InteractiveMeta";
import { ChoicePoll } from "./ChoicePoll";
import { PredictionPanel } from "./PredictionPanel";
import { ContinuePanel } from "./ContinuePanel";

interface InteractivePostViewProps {
  post: InteractivePost;
  settings: FeedStudioSettings;
  registerRef: (el: HTMLElement | null) => void;
}

export function InteractivePostView({ post, settings, registerRef }: InteractivePostViewProps) {
  const author = usersById[post.authorId];
  const { participation, vote, predict, submitContinuation, supportSubmission, toggleFollowResult } =
    useInteractive();
  const [reasonOpen, setReasonOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [following, setFollowing] = useState(author?.isFollowing ?? false);

  const reasons = useMemo(() => getInteractiveReasons(post, settings), [post, settings]);
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;
  const followingResult = participation.followingResults.includes(post.id);

  if (!author) return null;

  return (
    <section
      ref={registerRef}
      data-post-id={post.id}
      className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-black"
      aria-roledescription="slide"
      aria-label={`Interactive post by ${author.displayName}`}
    >
      {asset ? (
        <Image src={asset.poster} alt={post.prompt} fill sizes="100vw" className="object-cover" />
      ) : (
        <div className={cn("absolute inset-0", getSeededMediaClass(post.id), post.gradient)} />
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[65%] bg-gradient-to-t from-black/85 via-black/50 to-transparent"
      />

      <div className="absolute left-4 top-20 z-10 md:top-24">
        <InteractiveBadge format={post.format} />
      </div>

      <div className="absolute bottom-24 left-0 right-16 z-10 flex flex-col gap-2.5 px-4 md:bottom-10 md:px-6">
        <div className="flex items-center gap-2">
          <Link href={`/profile/${author.username}`} className="shrink-0">
            <Avatar user={author} size="sm" className="ring-2 ring-white/70" />
          </Link>
          <Link href={`/profile/${author.username}`} className="text-sm font-semibold text-white drop-shadow-sm">
            {author.displayName}
          </Link>
          {author.isVerified && <BadgeCheck size={14} className="shrink-0 text-accent" />}
          {!following && author.id !== "u-current" && (
            <button
              type="button"
              onClick={() => setFollowing(true)}
              className="ml-1 rounded-full border border-white/70 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
            >
              Follow
            </button>
          )}
        </div>

        {post.previousPartLabel && (
          <Link
            href={`/profile/${author.username}`}
            className="w-fit rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white/80 backdrop-blur hover:bg-black/50"
          >
            ← {post.previousPartLabel}
          </Link>
        )}

        <p className="max-w-md text-base font-bold leading-snug text-white drop-shadow-sm">{post.prompt}</p>

        <div className="max-w-md">
          {post.format === "choose" && (
            <ChoicePoll post={post} userVote={participation.votes[post.id]} onVote={(optionId) => vote(post.id, optionId)} />
          )}
          {post.format === "predict" && (
            <PredictionPanel
              post={post}
              userPrediction={participation.predictions[post.id]}
              onPredict={(outcomeId) => predict(post.id, outcomeId)}
              creatorFirstName={author.displayName.split(" ")[0]}
            />
          )}
          {post.format === "continue" && (
            <ContinuePanel
              post={post}
              submittedId={participation.submittedIds[post.id]}
              supportedIds={participation.supportedIds[post.id] ?? []}
              onSubmit={(text) => submitContinuation(post.id, text)}
              onSupport={(submissionId) => supportSubmission(post.id, submissionId)}
            />
          )}
        </div>

        {post.status !== "resolved" ? (
          <div className="rounded-lg border border-dashed border-white/25 bg-white/5 px-3 py-2 text-xs text-white/60">
            {`Result placeholder — ${author.displayName.split(" ")[0]} hasn't posted the outcome yet.`}
          </div>
        ) : (
          post.resultSummary && (
            <div className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-white/90">
              {post.resultSummary}
              {post.resultFollowUpLabel && (
                <Link href={`/profile/${author.username}`} className="ml-1.5 font-semibold text-accent hover:underline">
                  {post.resultFollowUpLabel} →
                </Link>
              )}
            </div>
          )
        )}

        <div className="flex items-center justify-between gap-3">
          <InteractiveMeta post={post} />
          <button
            type="button"
            onClick={() => toggleFollowResult(post.id)}
            aria-pressed={followingResult}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur transition-colors",
              followingResult
                ? "border-accent bg-accent text-accent-foreground"
                : "border-white/40 bg-black/30 text-white hover:bg-black/50",
            )}
          >
            <BookmarkCheck size={13} />
            {followingResult ? "Following result" : "Follow the result"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setReasonOpen(true)}
          className="w-fit max-w-full truncate rounded-full bg-black/35 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur hover:bg-black/50"
        >
          Shown because: {reasons.join(" · ")}
        </button>
      </div>

      <EngagementRail post={post} author={author} onOpenComments={() => setCommentsOpen(true)} />

      <FeedReasonPanel open={reasonOpen} onClose={() => setReasonOpen(false)} reasons={reasons} />
      <CommentSheet post={post} open={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </section>
  );
}
