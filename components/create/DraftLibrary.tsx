"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Video, Image as ImageIcon, Layers, Type, Vote, Copy, Trash2, Pencil, Check, X } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { timeAgo } from "@/lib/utils";
import type { DraftFormat } from "@/lib/creation-types";

const formatIcon: Record<DraftFormat, typeof Video> = {
  video: Video,
  photo: ImageIcon,
  carousel: Layers,
  text: Type,
};

export function DraftLibrary() {
  const { drafts, loadDraftIntoSession, deleteDraft, duplicateDraft, renameDraft } = useCreation();
  const router = useRouter();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");

  if (drafts.length === 0) return null;

  function resume(id: string) {
    if (loadDraftIntoSession(id)) router.push("/create/editor");
  }

  function startRename(id: string, currentTitle: string) {
    setRenamingId(id);
    setNameDraft(currentTitle);
  }

  function commitRename(id: string) {
    if (nameDraft.trim()) renameDraft(id, nameDraft.trim());
    setRenamingId(null);
  }

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-fg-subtle">Recent drafts</h2>
      <div className="flex flex-col gap-2">
        {drafts.map((draft) => {
          const Icon = formatIcon[draft.format];
          const isRenaming = renamingId === draft.id;
          const hasInteractive = Boolean(draft.interactive.format);
          return (
            <div
              key={draft.id}
              className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3"
            >
              <button
                type="button"
                onClick={() => resume(draft.id)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-muted"
                aria-label={`Resume ${draft.title}`}
              >
                <Icon size={20} />
              </button>
              <button type="button" onClick={() => resume(draft.id)} className="min-w-0 flex-1 text-left">
                {isRenaming ? (
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(draft.id);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="w-full rounded-md border border-border bg-bg px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    />
                    <button type="button" onClick={() => commitRename(draft.id)} aria-label="Save name" className="p-1 text-accent">
                      <Check size={15} />
                    </button>
                    <button type="button" onClick={() => setRenamingId(null)} aria-label="Cancel rename" className="p-1 text-fg-subtle">
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="truncate text-sm font-semibold text-fg">{draft.title}</p>
                    <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
                      {draft.clips.length > 0 && `${draft.clips.length} clip${draft.clips.length > 1 ? "s" : ""} · `}
                      {hasInteractive && (
                        <span className="inline-flex items-center gap-0.5 text-accent">
                          <Vote size={10} /> Interactive ·
                        </span>
                      )}
                      Edited {timeAgo(draft.updatedAt)} ago
                    </p>
                  </>
                )}
              </button>
              {!isRenaming && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startRename(draft.id, draft.title)}
                    aria-label="Rename draft"
                    className="p-2 text-fg-subtle hover:text-fg"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateDraft(draft.id)}
                    aria-label="Duplicate draft"
                    className="p-2 text-fg-subtle hover:text-fg"
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDraft(draft.id)}
                    aria-label="Delete draft"
                    className="p-2 text-fg-subtle hover:text-danger"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
