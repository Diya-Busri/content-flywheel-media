"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Video, Image as ImageIcon, Layers, Type, MapPin, Sparkles, Globe, Users, Lock, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Toggle, SegmentedControl } from "@/components/ui/Toggle";
import { Avatar } from "@/components/ui/Avatar";
import { usersById } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import type { PostFormat } from "@/lib/types";

const tabs: { id: PostFormat; label: string; icon: typeof Video }[] = [
  { id: "video", label: "Video", icon: Video },
  { id: "photo", label: "Photo", icon: ImageIcon },
  { id: "carousel", label: "Carousel", icon: Layers },
  { id: "text", label: "Text", icon: Type },
];

const previewGradients: Record<PostFormat, string> = {
  video: "from-orange-400 via-rose-500 to-purple-600",
  photo: "from-sky-300 via-indigo-400 to-violet-500",
  carousel: "from-amber-300 via-orange-400 to-pink-500",
  text: "from-lime-300 via-emerald-400 to-teal-500",
};

const audiences = [
  { value: "public", label: "Everyone", icon: Globe },
  { value: "followers", label: "Followers", icon: Users },
  { value: "private", label: "Only me", icon: Lock },
] as const;

export default function CreatePage() {
  const router = useRouter();
  const currentUser = usersById["u-current"];
  const [format, setFormat] = useState<PostFormat>("video");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [audience, setAudience] = useState<(typeof audiences)[number]["value"]>("public");
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [shareLocation, setShareLocation] = useState(false);
  const [published, setPublished] = useState(false);

  const tagList = tags
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#/, "").trim())
    .filter(Boolean);

  function handlePublish() {
    setPublished(true);
  }

  if (published) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center flex flex-col items-center">
        <div className="h-16 w-16 rounded-full bg-accent/10 text-accent flex items-center justify-center mb-6">
          <Check size={28} />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight mb-2">Post published</h1>
        <p className="text-fg-muted mb-8 leading-relaxed">
          This is a prototype, so your post won&apos;t actually appear in the feed — but that&apos;s
          exactly what a real publish flow here would confirm.
        </p>
        <div className="flex gap-3">
          <Button onClick={() => router.push("/feed")}>Go to feed</Button>
          <Button
            variant="secondary"
            onClick={() => {
              setPublished(false);
              setCaption("");
              setTags("");
            }}
          >
            Create another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-extrabold tracking-tight mb-1">Create</h1>
      <p className="text-fg-muted mb-6">Share something with your feed.</p>

      <div className="flex gap-2 border-b border-border mb-6 overflow-x-auto no-scrollbar">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setFormat(id)}
            aria-current={format === id ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 -mb-px transition-colors",
              format === id ? "border-accent text-accent" : "border-transparent text-fg-muted hover:text-fg",
            )}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-8">
        <div className="flex flex-col gap-5 min-w-0">
          <div
            className={cn(
              "rounded-lg border-2 border-dashed border-border-strong flex flex-col items-center justify-center gap-2 py-14 text-center bg-surface",
            )}
          >
            {format === "video" && <Video size={28} className="text-fg-subtle" />}
            {format === "photo" && <ImageIcon size={28} className="text-fg-subtle" />}
            {format === "carousel" && <Layers size={28} className="text-fg-subtle" />}
            {format === "text" && <Type size={28} className="text-fg-subtle" />}
            <p className="text-sm font-medium text-fg-muted mt-1">
              {format === "text" ? "Text posts don't need media" : `Drop a ${format} file or click to upload`}
            </p>
            {format !== "text" && (
              <p className="text-xs text-fg-subtle">Simulated upload — no file leaves this prototype</p>
            )}
          </div>

          <div>
            <label htmlFor="caption" className="text-sm font-semibold mb-1.5 block">
              Caption
            </label>
            <textarea
              id="caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={4}
              placeholder="Say something about this post..."
              className="w-full rounded-md border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>

          <div>
            <label htmlFor="tags" className="text-sm font-semibold mb-1.5 block">
              Tags
            </label>
            <input
              id="tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="webdev, tutorial, css"
              className="w-full rounded-md border border-border bg-surface px-4 py-3 text-sm placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {tagList.map((tag) => (
                  <span key={tag} className="text-xs text-accent">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold mb-2">Audience</p>
            <SegmentedControl label="Audience" value={audience} onChange={setAudience} options={audiences.map((a) => ({ value: a.value, label: a.label }))} />
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles size={14} className="text-info" /> AI-generated content
                </p>
                <p className="text-xs text-fg-muted mt-0.5">
                  Disclose if this post was made or substantially edited with AI tools.
                </p>
              </div>
              <Toggle checked={isAiGenerated} onChange={setIsAiGenerated} label="AI-generated content disclosure" />
            </div>
            <div className="flex items-center justify-between gap-4 pt-3 border-t border-border">
              <div className="min-w-0">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <MapPin size={14} className="text-fg-muted" /> Share location
                </p>
                <p className="text-xs text-fg-muted mt-0.5">Attach your approximate location to this post.</p>
              </div>
              <Toggle checked={shareLocation} onChange={setShareLocation} label="Share location" />
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-wide text-fg-subtle mb-3">
            Preview
          </p>
          <div className="rounded-lg border border-border bg-surface p-4 sticky top-20">
            <div className="flex items-center gap-2.5 mb-3">
              <Avatar user={currentUser} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{currentUser.displayName}</p>
                {shareLocation && <p className="text-xs text-fg-subtle">Austin, TX</p>}
              </div>
            </div>
            {isAiGenerated && (
              <span className="inline-flex items-center gap-1 text-xs text-info border border-info/30 rounded-full px-2.5 py-1 mb-3">
                <Sparkles size={11} /> AI-generated
              </span>
            )}
            {format === "text" ? (
              <div
                className={cn(
                  "rounded-md bg-gradient-to-br p-6 min-h-[140px] flex items-center justify-center",
                  previewGradients.text,
                )}
              >
                <p className="text-black/80 font-bold text-center leading-snug">
                  {caption || "Your text post will appear here"}
                </p>
              </div>
            ) : (
              <div
                className={cn(
                  "rounded-md bg-gradient-to-br aspect-square flex items-center justify-center",
                  previewGradients[format],
                )}
              >
                {format === "video" && (
                  <div className="h-12 w-12 rounded-full bg-black/30 flex items-center justify-center">
                    <Video size={20} className="text-white" />
                  </div>
                )}
                {format === "carousel" && (
                  <span className="text-xs font-medium text-black/60 bg-white/40 rounded-full px-2.5 py-1">
                    1/3
                  </span>
                )}
              </div>
            )}
            {format !== "text" && caption && (
              <p className="text-sm mt-3 leading-relaxed">
                <span className="font-semibold mr-1">{currentUser.username}</span>
                {caption}
              </p>
            )}
          </div>
          <Button className="w-full mt-4" size="lg" onClick={handlePublish}>
            Publish
          </Button>
        </div>
      </div>
    </div>
  );
}
