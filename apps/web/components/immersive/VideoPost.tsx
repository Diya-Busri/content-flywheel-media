"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { mediaAssets } from "@/lib/media";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { Post } from "@/lib/types";

interface VideoPostProps {
  post: Post;
  isActive: boolean;
  preload: "auto" | "metadata" | "none";
  muted: boolean;
}

export function VideoPost({ post, isActive, preload, muted }: VideoPostProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (isActive && !reducedMotion) {
      const playPromise = el.play();
      if (playPromise) playPromise.catch(() => {});
    } else {
      el.pause();
      el.currentTime = 0;
      // Resets the progress bar to match the video element being rewound.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setProgress(0);
    }
  }, [isActive, reducedMotion]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) el.muted = muted;
  }, [muted]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const onTimeUpdate = () => setProgress(el.duration ? el.currentTime / el.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
    };
  }, []);

  function handleTap() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }

  return (
    <button
      type="button"
      onClick={handleTap}
      aria-label={playing ? "Pause video" : "Play video"}
      className="absolute inset-0 h-full w-full bg-black cursor-pointer"
    >
      {asset ? (
        <video
          ref={videoRef}
          src={asset.video}
          poster={asset.poster}
          muted={muted}
          loop
          playsInline
          preload={preload}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className={cn("h-full w-full", getSeededMediaClass(post.id), post.gradient)} />
      )}

      {asset && !playing && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur">
            <Play size={30} className="text-white ml-1" />
          </span>
        </span>
      )}

      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
        <span className="block h-full bg-accent" style={{ width: `${progress * 100}%` }} />
      </span>
    </button>
  );
}
