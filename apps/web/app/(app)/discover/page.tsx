"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, TrendingUp, MapPin, Users as UsersIcon } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import {
  users,
  posts,
  interests,
  trendingTopics,
  communities,
  suggestedAccountIds,
  usersById,
} from "@/lib/mock-data";
import { cn, formatCount } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";

export default function DiscoverPage() {
  const [query, setQuery] = useState("");
  const [activeInterest, setActiveInterest] = useState<string | null>(null);

  const emergingCreators = useMemo(
    () => users.filter((u) => u.isCreator && u.followers < 25000).slice(0, 4),
    [],
  );
  const localPosts = useMemo(() => posts.filter((p) => p.isLocal).slice(0, 4), []);
  const suggestedAccounts = suggestedAccountIds.map((id) => usersById[id]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const matchedUsers = users.filter(
      (u) => u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q),
    );
    const matchedTopics = trendingTopics.filter((t) => t.tag.toLowerCase().includes(q));
    return { matchedUsers, matchedTopics };
  }, [query]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-10">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight mb-4">Discover</h1>
        <div className="relative">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            placeholder="Search creators, topics, tags..."
            aria-label="Search Zolop"
            className="w-full rounded-full border border-border bg-surface pl-11 pr-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
      </div>

      {searchResults && (
        <section className="flex flex-col gap-4 -mt-4">
          {searchResults.matchedUsers.length === 0 && searchResults.matchedTopics.length === 0 && (
            <p className="text-sm text-fg-subtle">No results for &quot;{query}&quot;.</p>
          )}
          {searchResults.matchedUsers.map((user) => (
            <Link
              key={user.id}
              href={`/profile/${user.username}`}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3 hover:border-border-strong"
            >
              <Avatar user={user} size="md" />
              <div className="min-w-0">
                <p className="font-semibold text-sm">{user.displayName}</p>
                <p className="text-xs text-fg-subtle">@{user.username}</p>
              </div>
            </Link>
          ))}
          {searchResults.matchedTopics.map((topic) => (
            <div key={topic.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
              <TrendingUp size={16} className="text-accent" />
              <div className="min-w-0">
                <p className="font-semibold text-sm">#{topic.tag}</p>
                <p className="text-xs text-fg-subtle">{formatCount(topic.postCount)} posts</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {!searchResults && (
        <>
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-3">
              Interest categories
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {interests.map((interest) => (
                <Chip
                  key={interest.id}
                  active={activeInterest === interest.id}
                  onClick={() => setActiveInterest((prev) => (prev === interest.id ? null : interest.id))}
                >
                  <span aria-hidden>{interest.emoji}</span> {interest.label}
                </Chip>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-3">
              Trending topics
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {trendingTopics.map((topic, idx) => (
                <div
                  key={topic.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3.5"
                >
                  <span className="text-sm font-mono text-fg-subtle w-4">{idx + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm">#{topic.tag}</p>
                    <p className="text-xs text-fg-subtle">
                      {topic.category} · {formatCount(topic.postCount)} posts
                    </p>
                  </div>
                  <TrendingUp size={15} className="text-accent shrink-0" />
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
                Emerging creators
              </h2>
              <span className="text-xs text-fg-subtle">Boosted by Feed Studio</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {emergingCreators.map((user) => (
                <div key={user.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3.5">
                  <Avatar user={user} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{user.displayName}</p>
                    <p className="text-xs text-fg-subtle truncate">
                      {formatCount(user.followers)} followers
                    </p>
                  </div>
                  <Button size="sm" variant="secondary">
                    Follow
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-center gap-2 mb-3">
              <MapPin size={15} className="text-accent" />
              <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
                Local content
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {localPosts.map((post) => {
                const author = usersById[post.authorId];
                return (
                  <Link key={post.id} href={`/profile/${author.username}`} className="block">
                    <div className={cn("aspect-square rounded-md", getSeededMediaClass(post.id), post.gradient)} />
                    <p className="text-xs text-fg-muted mt-1.5 truncate">{post.location}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <section>
            <div className="flex items-center gap-2 mb-3">
              <UsersIcon size={15} className="text-accent" />
              <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
                Communities
              </h2>
            </div>
            <div className="flex flex-col gap-3">
              {communities.map((community) => (
                <div
                  key={community.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4"
                >
                  <span className="text-2xl shrink-0" aria-hidden>
                    {community.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm">{community.name}</p>
                    <p className="text-xs text-fg-muted leading-relaxed mt-0.5">{community.description}</p>
                    <p className="text-xs text-fg-subtle mt-1">{formatCount(community.memberCount)} members</p>
                  </div>
                  <Button size="sm" variant="secondary" className="shrink-0">
                    Join
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-3">
              Suggested accounts
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {suggestedAccounts.map((user) => (
                <Link
                  key={user.id}
                  href={`/profile/${user.username}`}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3.5 hover:border-border-strong"
                >
                  <Avatar user={user} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{user.displayName}</p>
                    <p className="text-xs text-fg-subtle truncate">@{user.username}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
