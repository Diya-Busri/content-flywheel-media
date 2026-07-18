"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { useImmersiveMode } from "@/lib/immersive-mode-context";
import { InteractivePostView } from "@/components/interactive/InteractivePostView";
import type { FeedItem, FeedStudioSettings } from "@/lib/types";
import { FeedModeSwitcher, type FeedMode } from "./FeedModeSwitcher";
import { ImmersivePost } from "./ImmersivePost";

interface ImmersiveFeedProps {
  items: FeedItem[];
  settings: FeedStudioSettings;
  mode: FeedMode;
  onModeChange: (mode: FeedMode) => void;
}

// Applying the immersive layout synchronously (before paint) avoids a
// one-frame flash of the non-immersive chrome when switching feed tabs.
// Falls back to useEffect on the server, where layout effects are a no-op.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function ImmersiveFeed({ items, settings, mode, onModeChange }: ImmersiveFeedProps) {
  const { setImmersive } = useImmersiveMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<Map<string, HTMLElement>>(new Map());
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const [muted, setMuted] = useState(true);

  useIsomorphicLayoutEffect(() => {
    setImmersive(true);
    return () => setImmersive(false);
  }, [setImmersive]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const id = entry.target.getAttribute("data-post-id");
            if (id) setActiveId(id);
          }
        }
      },
      { root, threshold: [0.6] },
    );

    itemsRef.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  // Backstop for fast flicks: scroll-snap guarantees the container always
  // rests exactly on an item boundary, so once scrolling settles we can
  // recompute the active item directly from scroll position. This corrects
  // rare cases where IntersectionObserver's sampling misses an element
  // during a very fast programmatic or high-velocity scroll.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    function settle() {
      if (!root || root.clientHeight === 0) return;
      const index = Math.round(root.scrollTop / root.clientHeight);
      const settledItem = items[index];
      if (settledItem) setActiveId(settledItem.id);
    }

    let timeoutId: ReturnType<typeof setTimeout>;
    function onScroll() {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(settle, 120);
    }

    root.addEventListener("scrollend", settle);
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timeoutId);
      root.removeEventListener("scrollend", settle);
      root.removeEventListener("scroll", onScroll);
    };
  }, [items]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;

      event.preventDefault();
      const currentIndex = items.findIndex((item) => item.id === activeId);
      const nextIndex = event.key === "ArrowDown"
        ? Math.min(currentIndex + 1, items.length - 1)
        : Math.max(currentIndex - 1, 0);
      const nextItem = items[nextIndex];
      const el = nextItem && itemsRef.current.get(nextItem.id);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, activeId]);

  const activeIndex = items.findIndex((item) => item.id === activeId);

  return (
    <div className="relative h-full w-full bg-black">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/65 to-transparent px-4 pb-6"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="pointer-events-auto">
          <FeedModeSwitcher value={mode} onChange={onModeChange} overlay />
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute videos" : "Mute videos"}
            aria-pressed={!muted}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60"
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <Link
            href="/feed-studio"
            aria-label="Open Feed Studio"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-accent backdrop-blur hover:bg-black/60"
          >
            <SlidersHorizontal size={17} />
          </Link>
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-full w-full snap-y snap-mandatory overflow-y-scroll no-scrollbar"
      >
        {items.map((item, index) => {
          const registerRef = (el: HTMLElement | null) => {
            if (el) itemsRef.current.set(item.id, el);
            else itemsRef.current.delete(item.id);
          };
          const preload = index === activeIndex || index === activeIndex + 1 ? "auto" : "metadata";

          if (item.kind === "interactive") {
            return (
              <InteractivePostView key={item.id} post={item.post} settings={settings} registerRef={registerRef} />
            );
          }

          return (
            <ImmersivePost
              key={item.id}
              post={item.post}
              isActive={item.id === activeId}
              preload={preload}
              muted={muted}
              settings={settings}
              registerRef={registerRef}
            />
          );
        })}
        {items.length === 0 && (
          <div className="flex h-full w-full items-center justify-center px-8 text-center text-sm text-white/70">
            No posts match your current Feed Studio settings. Try adjusting your balance in Feed
            Studio.
          </div>
        )}
      </div>
    </div>
  );
}
