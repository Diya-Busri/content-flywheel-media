import Link from "next/link";
import { Video, Image as ImageIcon, Layers, Type, Star, Users } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { communities } from "@/lib/mock-data";
import { isPostNew, type CreatorGroup } from "@/lib/following-engine";
import { cn, timeAgo } from "@/lib/utils";
import type { PostFormat } from "@/lib/types";

const formatIcon: Record<PostFormat, typeof Video> = {
  video: Video,
  photo: ImageIcon,
  carousel: Layers,
  text: Type,
};

export function LatestPeopleRow({ groups, lastVisitAt }: { groups: CreatorGroup[]; lastVisitAt: string }) {
  if (groups.length === 0) return null;

  return (
    <div className="flex gap-4 overflow-x-auto no-scrollbar px-4 py-3 -mx-4 md:mx-0 md:px-0">
      {groups.map((group) => {
        const latest = group.posts[group.posts.length - 1];
        const newCount = group.posts.filter((p) => isPostNew(p, lastVisitAt)).length;
        const FormatIcon = formatIcon[latest.format];

        return (
          <Link
            key={group.author.id}
            href={`/profile/${group.author.username}`}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
          >
            <div className="relative">
              <div
                className={cn(
                  "rounded-full p-[2px]",
                  newCount > 0
                    ? "bg-gradient-to-br from-accent to-emerald-400"
                    : "bg-border-strong",
                )}
              >
                <Avatar user={group.author} size="lg" className="ring-2 ring-bg" />
              </div>
              {newCount > 0 && (
                <>
                  <span
                    aria-hidden
                    className="absolute inset-0 rounded-full animate-ping bg-accent/25"
                    style={{ animationDuration: "2.2s" }}
                  />
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground ring-2 ring-bg">
                    {newCount}
                  </span>
                </>
              )}
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 ring-2 ring-bg">
                {group.author.isCloseFriend ? (
                  <Star size={10} className="fill-accent text-accent" />
                ) : (
                  <FormatIcon size={10} className="text-fg-muted" />
                )}
              </span>
            </div>
            <span className="w-full truncate text-xs font-medium text-fg">
              {group.author.displayName.split(" ")[0]}
            </span>
            <span className="text-[10px] text-fg-subtle">{timeAgo(latest.createdAt)}</span>
          </Link>
        );
      })}

      {communities.slice(0, 2).map((community) => (
        <Link
          key={community.id}
          href="/discover"
          className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
        >
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-border-strong bg-surface text-2xl">
            <span aria-hidden>{community.emoji}</span>
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 ring-2 ring-bg">
              <Users size={10} className="text-fg-muted" />
            </span>
          </div>
          <span className="w-full truncate text-xs font-medium text-fg">{community.name}</span>
          <span className="text-[10px] text-fg-subtle">Community</span>
        </Link>
      ))}
    </div>
  );
}
