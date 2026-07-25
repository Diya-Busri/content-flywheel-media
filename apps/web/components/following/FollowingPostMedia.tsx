"use client";

import { useEffect, useRef, useState, type UIEvent } from "react";
import Image from "next/image";
import { Play, Volume2, VolumeX } from "lucide-react";
import { mediaAssets } from "@/lib/media";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { FollowingPreferences, Post } from "@/lib/types";

export function FollowingPostMedia({
  post,
  autoplayPreference,
  active = true,
}: {
  post: Post;
  autoplayPreference: FollowingPreferences["autoplayPreference"];
  /** Whether this is the currently-selected slide (relevant inside a horizontally-swiped stack). */
  active?: boolean;
}) {
  if (post.format === "video")
    return <FollowingVideo post={post} autoplayPreference={autoplayPreference} active={active} />;
  if (post.format === "photo") return <FollowingPhoto post={post} />;
  if (post.format === "carousel") return <FollowingCarousel post={post} />;
  return <FollowingTextCanvas post={post} />;
}

function FollowingVideo({
  post,
  autoplayPreference,
  active,
}: {
  post: Post;
  autoplayPreference: FollowingPreferences["autoplayPreference"];
  active: boolean;
}) {
  const wrapperRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const reducedMotion = usePrefersReducedMotion();
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;
  const autoAllowed = autoplayPreference !== "tap" && !reducedMotion && active;

  useEffect(() => {
    if (!autoAllowed) {
      videoRef.current?.pause();
      return;
    }
    const wrapper = wrapperRef.current;
    const video = videoRef.current;
    if (!wrapper || !video) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.7) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: [0.7] },
    );
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [autoAllowed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, []);

  function handleTap() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  return (
    <button
      ref={wrapperRef}
      type="button"
      onClick={handleTap}
      aria-label={playing ? "Pause video" : "Play video"}
      className="relative block aspect-[4/5] w-full cursor-pointer overflow-hidden bg-black"
    >
      {asset ? (
        <video
          ref={videoRef}
          src={asset.video}
          poster={asset.poster}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className={cn("h-full w-full", getSeededMediaClass(post.id), post.gradient)} />
      )}

      {!playing && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/10">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 backdrop-blur">
            <Play size={26} className="ml-1 text-white" />
          </span>
        </span>
      )}

      {asset && (
        <span
          role="button"
          tabIndex={0}
          aria-label={muted ? "Unmute" : "Mute"}
          onClick={(e) => {
            e.stopPropagation();
            setMuted((m) => !m);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.stopPropagation();
              setMuted((m) => !m);
            }
          }}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur"
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </span>
      )}

      {post.durationLabel && (
        <span className="absolute bottom-3 right-3 rounded-full bg-black/50 px-2 py-1 text-xs font-medium text-white">
          {post.durationLabel}
        </span>
      )}
    </button>
  );
}

function FollowingPhoto({ post }: { post: Post }) {
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;
  if (!asset) {
    return <div className={cn("aspect-[4/5] w-full", getSeededMediaClass(post.id), post.gradient)} />;
  }
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden bg-black">
      <Image src={asset.poster} alt={post.caption} fill sizes="(min-width: 768px) 576px, 100vw" className="object-cover" />
    </div>
  );
}

function FollowingCarousel({ post }: { post: Post }) {
  const items = post.carouselItems ?? [];
  const [index, setIndex] = useState(0);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const nextIndex = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIndex !== index) setIndex(nextIndex);
  }

  return (
    <div className="relative w-full">
      <div
        className="flex aspect-[4/5] w-full overflow-x-auto snap-x snap-mandatory no-scrollbar"
        style={{ touchAction: "pan-x" }}
        onScroll={handleScroll}
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "flex h-full w-full shrink-0 snap-start items-end p-4",
              getSeededMediaClass(item.id),
              item.gradient,
            )}
          >
            {item.caption && (
              <span className="rounded-full bg-white/50 px-3 py-1.5 text-sm font-semibold text-black/70">
                {item.caption}
              </span>
            )}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <span className="absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          {index + 1}/{items.length}
        </span>
      )}
    </div>
  );
}

function FollowingTextCanvas({ post }: { post: Post }) {
  return (
    <div
      className={cn(
        "flex min-h-56 w-full items-center justify-center p-8",
        getSeededMediaClass(post.id),
        post.gradient,
      )}
    >
      <p className="max-w-md text-center text-2xl font-extrabold leading-snug text-black/85">
        {post.caption}
      </p>
    </div>
  );
}
