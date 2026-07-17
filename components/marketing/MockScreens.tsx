import { BadgeCheck, Heart, MessageCircle, Bookmark, Home, Compass, PlusSquare, Bell, User } from "lucide-react";
import { posts, usersById } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

function MiniNav() {
  const items = [Home, Compass, PlusSquare, Bell, User];
  return (
    <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 py-2.5 border-t border-border bg-bg-elevated">
      {items.map((Icon, i) => (
        <Icon key={i} size={16} className={i === 0 ? "text-accent" : "text-fg-subtle"} />
      ))}
    </div>
  );
}

export function FeedMockScreen() {
  const sample = [posts[0], posts[1], posts[3]];
  return (
    <div className="h-full flex flex-col bg-bg text-fg">
      <div className="flex items-center justify-between px-3 pt-6 pb-2">
        <span className="text-xs font-extrabold">Feed Forward</span>
        <div className="h-4 w-4 rounded-full bg-accent/20 border border-accent/40" />
      </div>
      <div className="flex-1 overflow-hidden flex flex-col gap-3 px-3 pb-10">
        {sample.map((post) => {
          const author = usersById[post.authorId];
          return (
            <div key={post.id} className="rounded-md border border-border bg-surface p-2">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className={cn("h-5 w-5 rounded-full bg-gradient-to-br", author.avatarColor)} />
                <span className="text-[9px] font-semibold truncate">{author.displayName}</span>
                {author.isVerified && <BadgeCheck size={9} className="text-accent" />}
              </div>
              <div className={cn("h-16 rounded-sm bg-gradient-to-br mb-1.5", post.gradient)} />
              <div className="flex items-center gap-2 text-fg-subtle">
                <Heart size={10} />
                <MessageCircle size={10} />
                <Bookmark size={10} className="ml-auto" />
              </div>
            </div>
          );
        })}
      </div>
      <MiniNav />
    </div>
  );
}

export function FeedStudioMockScreen() {
  const rows = [
    { label: "Friends vs. Discovery", value: 62 },
    { label: "Following vs. New", value: 40 },
    { label: "Chronological vs. Recommended", value: 55 },
    { label: "Smaller creator boost", value: 78 },
  ];
  return (
    <div className="h-full flex flex-col bg-bg text-fg px-3 pt-6 pb-10">
      <span className="text-[10px] font-bold text-fg-subtle uppercase tracking-wide mb-1">
        Feed Studio
      </span>
      <span className="text-sm font-extrabold mb-4">Your feed, your call</span>
      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex justify-between text-[9px] text-fg-muted mb-1">
              <span>{row.label}</span>
            </div>
            <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
              <div className="h-full bg-accent rounded-full" style={{ width: `${row.value}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-md border border-accent/30 bg-accent/10 p-2.5">
        <p className="text-[9px] text-fg-muted leading-relaxed">
          Boosting smaller creators, reducing repetition, political content set to reduced.
        </p>
      </div>
      <MiniNav />
    </div>
  );
}

export function ProfileMockScreen() {
  const user = usersById["u-priya"];
  const grid = posts.slice(0, 6);
  return (
    <div className="h-full flex flex-col bg-bg text-fg px-3 pt-6 pb-10">
      <div className="flex items-center gap-3 mb-3">
        <div className={cn("h-12 w-12 rounded-full bg-gradient-to-br", user.avatarColor)} />
        <div>
          <p className="text-xs font-bold flex items-center gap-1">
            {user.displayName} <BadgeCheck size={10} className="text-accent" />
          </p>
          <p className="text-[9px] text-fg-subtle">@{user.username}</p>
        </div>
      </div>
      <div className="flex gap-3 mb-3 text-[9px] text-fg-muted">
        <span>
          <b className="text-fg">132K</b> followers
        </span>
        <span>
          <b className="text-fg">402</b> posts
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {grid.map((post) => (
          <div key={post.id} className={cn("aspect-square rounded-[3px] bg-gradient-to-br", post.gradient)} />
        ))}
      </div>
      <MiniNav />
    </div>
  );
}
