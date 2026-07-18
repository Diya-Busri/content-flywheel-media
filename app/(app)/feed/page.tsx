"use client";

import { useMemo, useState } from "react";
import { ImmersiveFeed } from "@/components/immersive/ImmersiveFeed";
import { FeedModeSwitcher, type FeedMode } from "@/components/immersive/FeedModeSwitcher";
import { FollowingFeed } from "@/components/following/FollowingFeed";
import { posts } from "@/lib/mock-data";
import { rankPosts, buildDiscoverFeedItems } from "@/lib/feed-engine";
import { useFeedStudio } from "@/lib/feed-studio-context";
import { useInteractive } from "@/lib/interactive-context";

export default function FeedPage() {
  const [mode, setMode] = useState<FeedMode>("discover");
  const { settings } = useFeedStudio();
  const { posts: interactivePosts } = useInteractive();

  const discoverItems = useMemo(() => {
    const ranked = rankPosts(posts, settings);
    return buildDiscoverFeedItems(ranked, interactivePosts, settings);
  }, [settings, interactivePosts]);

  if (mode === "discover") {
    return (
      <div className="h-dvh w-full md:flex md:items-center md:justify-center md:bg-bg-elevated">
        <div className="relative h-full w-full overflow-hidden md:aspect-[9/16] md:h-full md:w-auto md:rounded-lg md:border md:border-border md:shadow-2xl">
          <ImmersiveFeed items={discoverItems} settings={settings} mode={mode} onModeChange={setMode} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto flex max-w-xl items-center justify-center px-4 py-3">
        <FeedModeSwitcher value={mode} onChange={setMode} />
      </div>
      <FollowingFeed />
    </div>
  );
}
