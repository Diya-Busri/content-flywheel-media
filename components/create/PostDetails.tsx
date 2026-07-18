"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  MapPin,
  Globe,
  Users,
  Star,
  Lock,
  Sparkles,
  BadgeDollarSign,
  Calendar,
  Layers,
  Image as ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { useCreation } from "@/lib/creation-context";
import { communities } from "@/lib/mock-data";
import { categoryLabels } from "@/lib/feed-engine";
import { cn } from "@/lib/utils";
import type { Audience } from "@/lib/creation-types";
import type { PostCategory } from "@/lib/types";

const AUDIENCES: { id: Audience; label: string; icon: typeof Globe; hint: string }[] = [
  { id: "everyone", label: "Everyone", icon: Globe, hint: "Visible in Discover and Following" },
  { id: "followers", label: "Followers", icon: Users, hint: "Only people who follow you" },
  { id: "close-friends", label: "Close friends", icon: Star, hint: "Your close friends list only" },
  { id: "only-me", label: "Only me", icon: Lock, hint: "Private — visible only to you" },
];

function extractTags(caption: string, prefix: string): string[] {
  const matches = caption.match(new RegExp(`${prefix}[a-zA-Z0-9_]+`, "g")) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1))));
}

export function PostDetails() {
  const router = useRouter();
  const { draft, setDetails, saveDraft } = useCreation();
  const { details } = draft;

  const hashtags = useMemo(() => extractTags(details.caption, "#"), [details.caption]);
  const mentions = useMemo(() => extractTags(details.caption, "@"), [details.caption]);

  function handleCaptionChange(value: string) {
    setDetails({ caption: value, hashtags: extractTags(value, "#"), mentions: extractTags(value, "@") });
  }

  function toggleTopic(topic: PostCategory) {
    const has = details.topics.includes(topic);
    setDetails({ topics: has ? details.topics.filter((t) => t !== topic) : [...details.topics, topic] });
  }

  function handleNext() {
    saveDraft();
    router.push("/create/preview");
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6 pb-28">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/create/editor" className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft size={15} /> Back to editor
        </Link>
      </div>
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight">Post details</h1>

      <div className="flex flex-col gap-6">
        <section>
          <label htmlFor="caption" className="mb-1.5 block text-sm font-semibold">
            Caption
          </label>
          <textarea
            id="caption"
            value={details.caption}
            onChange={(e) => handleCaptionChange(e.target.value)}
            rows={4}
            placeholder="Write a caption... use #hashtags and @mentions"
            className="w-full resize-none rounded-md border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          {(hashtags.length > 0 || mentions.length > 0) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {hashtags.map((h) => (
                <span key={h} className="text-xs text-accent">
                  #{h}
                </span>
              ))}
              {mentions.map((m) => (
                <span key={m} className="text-xs text-info">
                  @{m}
                </span>
              ))}
            </div>
          )}
        </section>

        {draft.format !== "text" && (
          <section>
            <p className="mb-1.5 text-sm font-semibold">Cover image</p>
            <div className="flex items-center gap-3">
              {details.coverImageUrl ? (
                <div className="relative h-20 w-14 overflow-hidden rounded-md border border-border">
                  <Image src={details.coverImageUrl} alt="Cover" fill sizes="56px" className="object-cover" unoptimized />
                </div>
              ) : (
                <div className="flex h-20 w-14 items-center justify-center rounded-md border border-dashed border-border-strong text-fg-subtle">
                  <ImageIcon size={18} />
                </div>
              )}
              <Link href="/create/editor" className="text-xs font-semibold text-accent hover:underline">
                {details.coverImageUrl ? "Change cover" : "Choose a cover"} in editor
              </Link>
            </div>
          </section>
        )}

        <section>
          <label htmlFor="location" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
            <MapPin size={14} className="text-fg-muted" /> Location
          </label>
          <input
            id="location"
            value={details.location}
            onChange={(e) => setDetails({ location: e.target.value })}
            placeholder="Add a location"
            className="w-full rounded-md border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold">Audience</p>
          <div className="grid grid-cols-2 gap-2">
            {AUDIENCES.map(({ id, label, icon: Icon, hint }) => (
              <button
                key={id}
                type="button"
                onClick={() => setDetails({ audience: id })}
                aria-pressed={details.audience === id}
                className={cn(
                  "flex flex-col items-start gap-1 rounded-lg border p-3 text-left",
                  details.audience === id ? "border-accent bg-accent/10" : "border-border bg-surface",
                )}
              >
                <Icon size={16} className={details.audience === id ? "text-accent" : "text-fg-muted"} />
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-xs text-fg-subtle">{hint}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <ToggleRow label="Comments" desc="Let people comment on this post" checked={details.commentsEnabled} onChange={(v) => setDetails({ commentsEnabled: v })} />
          <ToggleRow label="Allow remix" desc="Others can build on this post" checked={details.remixAllowed} onChange={(v) => setDetails({ remixAllowed: v })} />
          <ToggleRow label="Allow download" desc="Viewers can save the original media" checked={details.downloadAllowed} onChange={(v) => setDetails({ downloadAllowed: v })} />
          <ToggleRow
            label="AI-generated content"
            desc="Disclose if this was made or substantially edited with AI"
            icon={<Sparkles size={13} className="text-info" />}
            checked={details.isAiGenerated}
            onChange={(v) => setDetails({ isAiGenerated: v })}
          />
          <ToggleRow
            label="Branded content"
            desc="Disclose a paid partnership or sponsorship"
            icon={<BadgeDollarSign size={13} className="text-warning" />}
            checked={details.isBrandedContent}
            onChange={(v) => setDetails({ isBrandedContent: v })}
          />
        </section>

        <section>
          <label htmlFor="series" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
            <Layers size={14} className="text-fg-muted" /> Series
          </label>
          <input
            id="series"
            value={details.seriesName}
            onChange={(e) => setDetails({ seriesName: e.target.value })}
            placeholder="Add to a series (optional)"
            className="w-full rounded-md border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold">Community</p>
          <div className="flex flex-wrap gap-2">
            {communities.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setDetails({ communityId: details.communityId === c.id ? null : c.id })}
                aria-pressed={details.communityId === c.id}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
                  details.communityId === c.id ? "border-accent bg-accent/10 text-accent" : "border-border text-fg-muted",
                )}
              >
                <span>{c.emoji}</span> {c.name}
              </button>
            ))}
          </div>
        </section>

        <section>
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Calendar size={14} className="text-fg-muted" /> Schedule
          </p>
          <input
            type="datetime-local"
            value={details.scheduledAt ?? ""}
            onChange={(e) => setDetails({ scheduledAt: e.target.value || null })}
            className="w-full rounded-md border border-border bg-surface px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <p className="mt-1.5 text-xs text-fg-subtle">Leave blank to publish immediately.</p>
        </section>

        <section>
          <p className="mb-2 text-sm font-semibold">Feed Studio topics</p>
          <p className="mb-2 text-xs text-fg-subtle">
            Helps Feed Studio classify this post for discovery — matches the categories used across Feed Forward.
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(categoryLabels) as PostCategory[]).map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => toggleTopic(topic)}
                aria-pressed={details.topics.includes(topic)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium",
                  details.topics.includes(topic) ? "border-accent bg-accent/10 text-accent" : "border-border text-fg-muted",
                )}
              >
                {categoryLabels[topic]}
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-3">
          <Button variant="secondary" onClick={() => { saveDraft(); router.push("/create"); }}>
            Save draft
          </Button>
          <Button className="flex-1" onClick={handleNext}>
            Preview post
          </Button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange,
  icon,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          {icon} {label}
        </p>
        <p className="mt-0.5 text-xs text-fg-muted">{desc}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}
