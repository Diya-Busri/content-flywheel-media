"use client";

import { useEffect, useState } from "react";
import { X, Heart, Send } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { comments as allComments, usersById } from "@/lib/mock-data";
import { timeAgo } from "@/lib/utils";
import type { Engageable } from "@/lib/types";

export function CommentSheet({
  post,
  open,
  onClose,
}: {
  post: Engageable;
  open: boolean;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const postComments = allComments.filter((c) => c.postId === post.id);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center">
      <button
        aria-label="Close comments"
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
      />
      <div className="relative w-full md:max-w-md md:max-h-[80vh] max-h-[85vh] bg-bg-elevated border-t md:border border-border rounded-t-lg md:rounded-lg flex flex-col animate-fade-up">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold">Comments · {postComments.length || post.commentCount}</h2>
          <button aria-label="Close" onClick={onClose} className="p-1 text-fg-subtle hover:text-fg">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-4">
          {postComments.length === 0 && (
            <p className="text-sm text-fg-subtle text-center py-8">
              No comments shown in this prototype yet — be the first to imagine one.
            </p>
          )}
          {postComments.map((comment) => {
            const commenter = usersById[comment.authorId];
            if (!commenter) return null;
            return (
              <div key={comment.id} className="flex gap-3">
                <Avatar user={commenter} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm">
                    <span className="font-semibold mr-1.5">{commenter.username}</span>
                    {comment.text}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-fg-subtle">
                    <span>{timeAgo(comment.createdAt)} ago</span>
                    <span>{comment.likeCount} likes</span>
                    <button className="font-medium hover:text-fg">Reply</button>
                  </div>
                </div>
                <button aria-label="Like comment" className="text-fg-subtle hover:text-danger p-1">
                  <Heart size={14} />
                </button>
              </div>
            );
          })}
        </div>
        <form
          className="flex items-center gap-2 px-4 py-3 border-t border-border"
          onSubmit={(e) => {
            e.preventDefault();
            setDraft("");
          }}
        >
          <Avatar user={usersById["u-current"]} size="sm" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a comment..."
            aria-label="Add a comment"
            className="flex-1 bg-surface-2 border border-border rounded-full px-4 py-2 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <button
            type="submit"
            aria-label="Post comment"
            disabled={!draft.trim()}
            className="text-accent disabled:text-fg-subtle p-2"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
