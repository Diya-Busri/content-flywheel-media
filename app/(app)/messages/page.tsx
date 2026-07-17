"use client";

import { useState } from "react";
import { ChevronLeft, Send } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { conversations as initialConversations, usersById } from "@/lib/mock-data";
import { cn, timeAgo } from "@/lib/utils";
import type { Conversation } from "@/lib/types";

export default function MessagesPage() {
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const active = conversations.find((c) => c.id === activeId) ?? null;

  function openConversation(id: string) {
    setActiveId(id);
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread: false } : c)));
  }

  function sendMessage() {
    if (!active || !draft.trim()) return;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === active.id
          ? {
              ...c,
              messages: [
                ...c.messages,
                {
                  id: `m-${Date.now()}`,
                  senderId: "u-current",
                  text: draft.trim(),
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : c,
      ),
    );
    setDraft("");
  }

  return (
    <div className="max-w-5xl mx-auto md:px-4 md:py-6">
      <div className="flex flex-col md:grid md:grid-cols-[320px_1fr] md:border md:border-border md:rounded-lg overflow-hidden md:h-[calc(100dvh-7rem)]">
        <div
          className={cn(
            "border-border md:border-r flex flex-col md:h-full",
            active ? "hidden md:flex" : "flex",
          )}
        >
          <div className="px-4 py-4 border-b border-border">
            <h1 className="text-xl font-extrabold tracking-tight">Messages</h1>
          </div>
          <div className="flex-1 overflow-y-auto">
            {conversations.map((conv) => {
              const partner = usersById[conv.participantIds[0]];
              const lastMessage = conv.messages[conv.messages.length - 1];
              if (!partner || !lastMessage) return null;
              return (
                <button
                  key={conv.id}
                  onClick={() => openConversation(conv.id)}
                  className={cn(
                    "flex items-center gap-3 w-full text-left px-4 py-3 hover:bg-surface transition-colors",
                    activeId === conv.id && "bg-surface",
                  )}
                >
                  <Avatar user={partner} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <p className="text-sm font-semibold truncate min-w-0">{partner.displayName}</p>
                      <span className="text-xs text-fg-subtle shrink-0">{timeAgo(lastMessage.createdAt)}</span>
                    </div>
                    <p
                      className={cn(
                        "text-xs truncate mt-0.5",
                        conv.unread ? "text-fg font-medium" : "text-fg-subtle",
                      )}
                    >
                      {lastMessage.senderId === "u-current" ? "You: " : ""}
                      {lastMessage.text}
                    </p>
                  </div>
                  {conv.unread && <span className="h-2.5 w-2.5 rounded-full bg-accent shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className={cn("flex-col md:h-full", active ? "flex" : "hidden md:flex")}>
          {active ? (
            <ActiveConversation
              conversation={active}
              onBack={() => setActiveId(null)}
              draft={draft}
              setDraft={setDraft}
              onSend={sendMessage}
            />
          ) : (
            <div className="hidden md:flex flex-1 items-center justify-center text-sm text-fg-subtle">
              Select a conversation to start messaging.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActiveConversation({
  conversation,
  onBack,
  draft,
  setDraft,
  onSend,
}: {
  conversation: Conversation;
  onBack: () => void;
  draft: string;
  setDraft: (v: string) => void;
  onSend: () => void;
}) {
  const partner = usersById[conversation.participantIds[0]];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg md:static md:z-auto md:h-full">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <button onClick={onBack} className="md:hidden p-1 -ml-1 text-fg-muted hover:text-fg" aria-label="Back to conversations">
          <ChevronLeft size={20} />
        </button>
        <Avatar user={partner} size="sm" />
        <p className="font-semibold text-sm">{partner.displayName}</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {conversation.messages.map((message) => {
          const isMe = message.senderId === "u-current";
          return (
            <div key={message.id} className={cn("flex", isMe ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[75%] rounded-lg px-4 py-2.5 text-sm leading-relaxed",
                  isMe
                    ? "bg-accent text-accent-foreground rounded-br-sm"
                    : "bg-surface-2 text-fg rounded-bl-sm",
                )}
              >
                {message.text}
              </div>
            </div>
          );
        })}
      </div>

      <form
        className="flex items-center gap-2 px-4 py-3 border-t border-border"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a message..."
          aria-label="Write a message"
          className="flex-1 bg-surface-2 border border-border rounded-full px-4 py-2.5 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={!draft.trim()}
          className="text-accent disabled:text-fg-subtle p-2"
        >
          <Send size={19} />
        </button>
      </form>
    </div>
  );
}
