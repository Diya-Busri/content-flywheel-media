import Image from "next/image";
import { mediaAssets } from "@/lib/media";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { Post } from "@/lib/types";

interface PhotoPostProps {
  post: Post;
  isActive: boolean;
  priority: boolean;
}

export function PhotoPost({ post, isActive, priority }: PhotoPostProps) {
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;

  if (!asset) {
    return <div className={cn("absolute inset-0", getSeededMediaClass(post.id), post.gradient)} />;
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <Image
        src={asset.poster}
        alt={post.caption}
        fill
        sizes="(min-width: 768px) 420px, 100vw"
        priority={priority}
        className={cn("object-cover motion-reduce:animate-none", isActive && "animate-kenburns")}
      />
    </div>
  );
}
