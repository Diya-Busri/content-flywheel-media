"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { PostCard } from "@/components/post/PostCard";
import { SegmentedControl } from "@/components/ui/Toggle";
import { posts } from "@/lib/mock-data";
import { rankPosts } from "@/lib/feed-engine";
import { useFeedStudio } from "@/lib/feed-studio-context";

type FeedTab = "following" | "discover";

export default function FeedPage() {
  const [tab, setTab] = useState<FeedTab>("discover");
  const { settings } = useFeedStudio();

  const rankedPosts = useMemo(() => {
    const source = tab === "following" ? posts.filter((p) => p.isFollowedAuthor) : posts;
    return rankPosts(source, settings);
  }, [tab, settings]);

  return (
    <div className="max-w-xl mx-auto">
      <div className="hidden md:flex items-center justify-between px-4 py-4 border-b border-border sticky top-0 bg-bg/95 backdrop-blur z-30">
        <SegmentedControl
          label="Feed source"
          value={tab}
          onChange={setTab}
          options={[
            { value: "following", label: "Following" },
            { value: "discover", label: "Discover" },
          ]}
        />
        <Link
          href="/feed-studio"
          className="flex items-center gap-2 text-sm font-semibold text-accent border border-accent/40 rounded-full px-4 py-2 hover:bg-accent/10"
        >
          <SlidersHorizontal size={16} />
          Feed Studio
        </Link>
      </div>

      <div className="md:hidden flex items-center justify-center px-4 py-3 border-b border-border sticky top-0 bg-bg/95 backdrop-blur z-30">
        <SegmentedControl
          label="Feed source"
          value={tab}
          onChange={setTab}
          options={[
            { value: "following", label: "Following" },
            { value: "discover", label: "Discover" },
          ]}
        />
      </div>

      <div>
        {rankedPosts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
        {rankedPosts.length === 0 && (
          <p className="text-center text-fg-subtle text-sm py-16 px-4">
            No posts match your current Feed Studio settings for this tab. Try adjusting your
            balance in Feed Studio.
          </p>
        )}
      </div>
    </div>
  );
}
