import { categoryLabels } from "@/lib/feed-engine";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { Post } from "@/lib/types";

export function TextPost({ post }: { post: Post }) {
  return (
    <div className={cn("absolute inset-0 flex items-center justify-center p-10", getSeededMediaClass(post.id), post.gradient)}>
      <div
        aria-hidden
        className="absolute inset-0 opacity-25"
        style={{ background: "radial-gradient(circle at 28% 22%, white, transparent 55%)" }}
      />
      <div className="relative max-w-sm text-center">
        <span className="inline-block text-xs font-bold uppercase tracking-[0.2em] text-black/60 mb-5">
          {categoryLabels[post.category]}
        </span>
        <p className="text-black/85 font-extrabold text-3xl md:text-4xl leading-tight text-balance">
          {post.caption}
        </p>
      </div>
    </div>
  );
}
