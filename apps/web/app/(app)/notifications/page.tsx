"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, MessageCircle, UserPlus, AtSign, Users, Check } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { notifications as initialNotifications, usersById, postsById } from "@/lib/mock-data";
import { cn, timeAgo } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { AppNotification, NotificationType } from "@/lib/types";

const typeMeta: Record<NotificationType, { label: string; icon: typeof Heart; color: string }> = {
  follow: { label: "New followers", icon: UserPlus, color: "text-accent" },
  like: { label: "Likes", icon: Heart, color: "text-danger" },
  comment: { label: "Comments", icon: MessageCircle, color: "text-info" },
  mention: { label: "Mentions", icon: AtSign, color: "text-accent" },
  community: { label: "Community activity", icon: Users, color: "text-fg-muted" },
};

const groupOrder: NotificationType[] = ["follow", "like", "comment", "mention", "community"];

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>(initialNotifications);

  const unreadCount = items.filter((n) => !n.read).length;

  function markAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  function markRead(id: string) {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  const grouped = groupOrder
    .map((type) => ({ type, items: items.filter((n) => n.type === type) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="max-w-xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Notifications</h1>
          {unreadCount > 0 && (
            <p className="text-sm text-fg-muted mt-1">{unreadCount} unread</p>
          )}
        </div>
        {unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={markAllRead}>
            <Check size={14} /> Mark all read
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-8">
        {grouped.map(({ type, items: groupItems }) => {
          const meta = typeMeta[type];
          const Icon = meta.icon;
          return (
            <section key={type}>
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle mb-3">
                <Icon size={13} className={meta.color} /> {meta.label}
              </h2>
              <div className="flex flex-col gap-1">
                {groupItems.map((notification) => {
                  const actors = notification.actorIds.map((id) => usersById[id]).filter(Boolean);
                  const primaryActor = actors[0];
                  const post = notification.postId ? postsById[notification.postId] : undefined;
                  if (!primaryActor) return null;

                  return (
                    <button
                      key={notification.id}
                      onClick={() => markRead(notification.id)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-3 text-left transition-colors w-full",
                        notification.read ? "hover:bg-surface" : "bg-surface hover:bg-surface-2",
                      )}
                    >
                      <div className="relative shrink-0">
                        <Avatar user={primaryActor} size="md" />
                        {!notification.read && (
                          <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-bg" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug">
                          <Link
                            href={`/profile/${primaryActor.username}`}
                            className="font-semibold hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {primaryActor.displayName}
                          </Link>{" "}
                          <span className="text-fg-muted">{notification.message}</span>
                        </p>
                        <p className="text-xs text-fg-subtle mt-0.5">{timeAgo(notification.createdAt)} ago</p>
                      </div>
                      {post && (
                        <div className={cn("h-11 w-11 rounded-sm shrink-0", getSeededMediaClass(post.id), post.gradient)} />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
        {grouped.length === 0 && (
          <p className="text-center text-fg-subtle text-sm py-16">You&apos;re all caught up.</p>
        )}
      </div>
    </div>
  );
}
