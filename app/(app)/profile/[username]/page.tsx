"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, MapPin, MessageCircle, Pin, Grid3x3, Bookmark, Images } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Chip";
import { PostCard } from "@/components/post/PostCard";
import { users, posts } from "@/lib/mock-data";
import { cn, formatCount } from "@/lib/utils";
import type { PostCategory } from "@/lib/types";

type Tab = "posts" | "media" | "saved" | "collections";

const categoryLabels: Record<PostCategory, string> = {
  comedy: "Comedy",
  education: "Learning",
  lifestyle: "Lifestyle",
  music: "Music",
  sports: "Sports",
  food: "Food",
  tech: "Technology",
  art: "Art & Design",
  travel: "Travel",
  pets: "Pets",
  news: "News",
  gaming: "Gaming",
};

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const user = users.find((u) => u.username === params.username);
  const [tab, setTab] = useState<Tab>("posts");
  const [following, setFollowing] = useState(user?.isFollowing ?? false);

  const authorPosts = useMemo(
    () => posts.filter((p) => p.authorId === user?.id),
    [user],
  );
  const pinnedPosts = authorPosts.slice(0, 1);
  const savedPosts = useMemo(() => posts.filter((p) => p.saved && p.authorId === user?.id), [user]);
  const collections = useMemo(() => {
    const byCategory = new Map<PostCategory, typeof authorPosts>();
    for (const post of authorPosts) {
      byCategory.set(post.category, [...(byCategory.get(post.category) ?? []), post]);
    }
    return Array.from(byCategory.entries());
  }, [authorPosts]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <h1 className="text-xl font-bold mb-2">Profile not found</h1>
        <p className="text-fg-muted mb-6">There&apos;s no prototype account at this username.</p>
        <Link href="/discover">
          <Button variant="secondary">Back to Discover</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className={cn("h-32 sm:h-40 bg-gradient-to-br", user.avatarColor, "opacity-40")} />
      <div className="px-4 -mt-12 sm:-mt-14">
        <div className="flex items-end justify-between gap-4">
          <Avatar user={user} size="xl" className="ring-4 ring-bg" />
          <div className="flex items-center gap-2 pb-1">
            <Button variant="secondary" size="icon" aria-label="Message">
              <MessageCircle size={17} />
            </Button>
            <Button
              variant={following ? "secondary" : "primary"}
              onClick={() => setFollowing((v) => !v)}
            >
              {following ? "Following" : "Follow"}
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center gap-1.5">
            <h1 className="text-xl font-extrabold tracking-tight">{user.displayName}</h1>
            {user.isVerified && <BadgeCheck size={18} className="text-accent" />}
          </div>
          <p className="text-sm text-fg-subtle">@{user.username}</p>
        </div>

        <p className="text-sm text-fg mt-3 leading-relaxed max-w-md">{user.bio}</p>

        <div className="flex items-center gap-3 mt-3 flex-wrap">
          {user.location && (
            <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
              <MapPin size={12} /> {user.location}
            </span>
          )}
          {user.tags.map((tag) => (
            <Badge key={tag}>{categoryLabels[tag as PostCategory] ?? tag}</Badge>
          ))}
        </div>

        <div className="flex items-center gap-5 mt-4 text-sm">
          <span>
            <b className="font-bold">{formatCount(user.posts)}</b>{" "}
            <span className="text-fg-subtle">posts</span>
          </span>
          <span>
            <b className="font-bold">{formatCount(user.followers)}</b>{" "}
            <span className="text-fg-subtle">followers</span>
          </span>
          <span>
            <b className="font-bold">{formatCount(user.following)}</b>{" "}
            <span className="text-fg-subtle">following</span>
          </span>
        </div>
      </div>

      <div className="flex border-b border-border mt-6 px-2 overflow-x-auto no-scrollbar">
        {(
          [
            { id: "posts", label: "Posts", icon: Grid3x3 },
            { id: "media", label: "Media", icon: Images },
            { id: "saved", label: "Saved", icon: Bookmark },
            { id: "collections", label: "Collections", icon: Pin },
          ] as { id: Tab; label: string; icon: typeof Grid3x3 }[]
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 px-4 py-3 text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap",
              tab === id ? "border-accent text-accent" : "border-transparent text-fg-muted hover:text-fg",
            )}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "posts" && (
        <div>
          {pinnedPosts.length > 0 && (
            <div className="px-4 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-fg-subtle uppercase tracking-wide mb-1">
                <Pin size={12} /> Pinned
              </p>
            </div>
          )}
          {authorPosts.length === 0 && (
            <p className="text-center text-fg-subtle text-sm py-16">No posts yet.</p>
          )}
          {authorPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {tab === "media" && (
        <div className="grid grid-cols-3 gap-0.5 sm:gap-1 px-0.5 sm:px-1 pt-1">
          {authorPosts.map((post) => (
            <div key={post.id} className={cn("aspect-square bg-gradient-to-br", post.gradient)} />
          ))}
          {authorPosts.length === 0 && (
            <p className="col-span-3 text-center text-fg-subtle text-sm py-16">No media yet.</p>
          )}
        </div>
      )}

      {tab === "saved" && (
        <div>
          {savedPosts.length === 0 ? (
            <p className="text-center text-fg-subtle text-sm py-16 px-4">
              Saved posts are private and only visible to {user.displayName === "You" ? "you" : "the account owner"}.
            </p>
          ) : (
            savedPosts.map((post) => <PostCard key={post.id} post={post} />)
          )}
        </div>
      )}

      {tab === "collections" && (
        <div className="grid sm:grid-cols-2 gap-3 px-4 py-4">
          {collections.map(([category, items]) => (
            <div key={category} className="rounded-lg border border-border bg-surface p-4">
              <div className="grid grid-cols-3 gap-1 mb-3">
                {items.slice(0, 3).map((p) => (
                  <div key={p.id} className={cn("aspect-square rounded-sm bg-gradient-to-br", p.gradient)} />
                ))}
              </div>
              <p className="font-semibold text-sm">{categoryLabels[category]}</p>
              <p className="text-xs text-fg-subtle">{items.length} posts</p>
            </div>
          ))}
          {collections.length === 0 && (
            <p className="col-span-2 text-center text-fg-subtle text-sm py-16">No collections yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
