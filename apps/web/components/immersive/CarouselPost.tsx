"use client";

import { useState, type UIEvent } from "react";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { Post } from "@/lib/types";

export function CarouselPost({ post }: { post: Post }) {
  const items = post.carouselItems ?? [];
  const [index, setIndex] = useState(0);

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const nextIndex = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIndex !== index) setIndex(nextIndex);
  }

  return (
    <div className="absolute inset-0 bg-black">
      <div
        className="h-full w-full flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
        style={{ touchAction: "pan-x" }}
        onScroll={handleScroll}
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "h-full w-full shrink-0 snap-start flex items-center justify-center",
              getSeededMediaClass(item.id),
              item.gradient,
            )}
          >
            {item.caption && (
              <span className="text-sm font-semibold text-black/70 bg-white/50 rounded-full px-3.5 py-1.5">
                {item.caption}
              </span>
            )}
          </div>
        ))}
      </div>

      {items.length > 1 && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
          {items.map((item, i) => (
            <span
              key={item.id}
              className={cn(
                "h-1.5 rounded-full transition-all duration-200",
                i === index ? "w-5 bg-white" : "w-1.5 bg-white/40",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
