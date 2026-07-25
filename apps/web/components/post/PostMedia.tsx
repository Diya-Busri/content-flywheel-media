"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { Post } from "@/lib/types";

export function PostMedia({ post }: { post: Post }) {
  const [activeSlide, setActiveSlide] = useState(0);

  if (post.format === "text") {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-md p-8 min-h-[220px]",
          getSeededMediaClass(post.id),
          post.gradient,
        )}
      >
        <p className="text-black/80 font-bold text-xl leading-snug text-center max-w-md">
          {post.caption}
        </p>
      </div>
    );
  }

  if (post.format === "carousel" && post.carouselItems) {
    return (
      <div>
        <div className="relative rounded-md overflow-hidden">
          <div
            className="flex transition-transform duration-300 ease-out"
            style={{ transform: `translateX(-${activeSlide * 100}%)` }}
          >
            {post.carouselItems.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "min-w-full aspect-[4/5] flex items-end p-4",
                  getSeededMediaClass(item.id),
                  item.gradient,
                )}
              >
                {item.caption && (
                  <span className="text-sm font-semibold text-black/70 bg-white/40 rounded-full px-3 py-1">
                    {item.caption}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="absolute top-3 right-3 rounded-full bg-black/40 text-white text-xs font-medium px-2 py-1 backdrop-blur">
            {activeSlide + 1}/{post.carouselItems.length}
          </div>
        </div>
        <div className="flex justify-center gap-1.5 pt-2">
          {post.carouselItems.map((item, idx) => (
            <button
              key={item.id}
              aria-label={`View slide ${idx + 1}`}
              onClick={() => setActiveSlide(idx)}
              className={cn(
                "h-1.5 rounded-full transition-all duration-200",
                idx === activeSlide ? "w-5 bg-accent" : "w-1.5 bg-border-strong",
              )}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative rounded-md overflow-hidden flex items-center justify-center",
        post.format === "video" ? "aspect-[4/5]" : "aspect-square",
        getSeededMediaClass(post.id),
        post.gradient,
      )}
    >
      {post.format === "video" && (
        <>
          <div className="flex items-center justify-center h-16 w-16 rounded-full bg-black/30 backdrop-blur">
            <Play size={28} className="text-white fill-white ml-1" />
          </div>
          {post.durationLabel && (
            <span className="absolute bottom-3 right-3 rounded-full bg-black/50 text-white text-xs font-medium px-2 py-1">
              {post.durationLabel}
            </span>
          )}
        </>
      )}
    </div>
  );
}
