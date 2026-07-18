"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Check,
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  BadgeCheck,
  Eye,
  Sparkles,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useCreation } from "@/lib/creation-context";
import { usersById } from "@/lib/mock-data";
import { aspectRatioValue, buildCssFilter } from "@/lib/creation-engine";
import { cn } from "@/lib/utils";

type PreviewMode = "discover" | "following";

export function PostPreview() {
  const router = useRouter();
  const { draft, saveDraft } = useCreation();
  const [mode, setMode] = useState<PreviewMode>("discover");
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [published, setPublished] = useState(false);
  const author = usersById["u-current"];

  const primaryClip = draft.clips[0];
  const cssFilter = primaryClip ? buildCssFilter(primaryClip.filterId, primaryClip.adjustments) : undefined;
  const aspect = primaryClip ? aspectRatioValue(primaryClip.cropAspect) : undefined;

  function handlePublish() {
    saveDraft();
    setPublished(true);
  }

  if (published) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent/10 text-accent">
          <Check size={28} />
        </div>
        <h1 className="mb-2 text-2xl font-extrabold tracking-tight">Post published</h1>
        <p className="mb-8 leading-relaxed text-fg-muted">
          This is a prototype, so publishing is simulated locally — your post won&apos;t actually appear in the live
          feed, but everything up to this point (recording, editing, captions, interactive setup) ran for real in
          your browser.
        </p>
        <div className="flex gap-3">
          <Button onClick={() => router.push("/feed")}>Go to feed</Button>
          <Button variant="secondary" onClick={() => router.push("/create")}>
            Create another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6 pb-28">
      <Link href="/create/details" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft size={15} /> Back to editor
      </Link>
      <h1 className="mb-1 text-2xl font-extrabold tracking-tight">Preview</h1>
      <p className="mb-5 text-sm text-fg-muted">Posts look different in Discover versus Following — check both.</p>

      <div className="mb-4 flex items-center justify-between">
        <div className="inline-flex rounded-full border border-border bg-surface p-1">
          {(["discover", "following"] as PreviewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize",
                mode === m ? "bg-accent text-accent-foreground" : "text-fg-muted",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowSafeZones((v) => !v)}
          aria-pressed={showSafeZones}
          className={cn(
            "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
            showSafeZones ? "border-accent text-accent" : "border-border text-fg-muted",
          )}
        >
          <Eye size={13} /> Safe zones
        </button>
      </div>

      <div className="flex justify-center">
        {mode === "discover" ? (
          <DiscoverPreview aspect={aspect} cssFilter={cssFilter} showSafeZones={showSafeZones} />
        ) : (
          <FollowingPreview cssFilter={cssFilter} />
        )}
      </div>

      {draft.details.isAiGenerated && (
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-info">
          <Sparkles size={12} /> AI-generated content will be labeled on the post
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {author && <Avatar user={author} size="sm" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-fg-subtle">Publishing to {draft.details.audience.replace("-", " ")}</p>
          </div>
          <Button onClick={handlePublish}>Publish</Button>
        </div>
      </div>
    </div>
  );
}

function SafeZoneGuides() {
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-4 inset-y-16 rounded-md border border-dashed border-white/40" />
      <p className="absolute left-4 top-4 text-[9px] font-semibold uppercase tracking-wide text-white/50">Safe zone</p>
    </div>
  );
}

function DiscoverPreview({
  aspect,
  cssFilter,
  showSafeZones,
}: {
  aspect: string | undefined;
  cssFilter: string | undefined;
  showSafeZones: boolean;
}) {
  const { draft } = useCreation();
  const author = usersById["u-current"];
  const primaryClip = draft.clips[0];

  return (
    <div
      className="relative w-full max-w-[300px] overflow-hidden rounded-lg border border-border bg-black"
      style={{ aspectRatio: aspect ?? "9 / 16" }}
    >
      {draft.format === "text" ? (
        <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br p-8", draft.backgroundGradient)}>
          <p className="text-center text-xl font-extrabold leading-snug text-black/85">
            {draft.textPostContent || "Your text post"}
          </p>
        </div>
      ) : primaryClip ? (
        <div className="relative h-full w-full" style={{ filter: cssFilter }}>
          {primaryClip.kind === "photo" ? (
            <Image src={primaryClip.url} alt="" fill sizes="300px" className="object-cover" unoptimized />
          ) : (
            <video src={primaryClip.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
          )}
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs text-white/40">No media</div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 to-transparent" />

      {draft.drawingDataUrl && (
        <Image src={draft.drawingDataUrl} alt="" fill sizes="300px" className="pointer-events-none object-cover" unoptimized />
      )}

      {draft.textLayers.map((layer) => (
        <div
          key={layer.id}
          className={cn(
            "absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-center",
            layer.background === "solid" && "rounded bg-black",
            layer.background === "translucent" && "rounded bg-black/40",
          )}
          style={{ left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.width}%`, fontSize: layer.fontSize * 0.45, color: layer.color }}
        >
          {layer.text}
        </div>
      ))}

      {draft.captions.enabled && draft.captions.segments[0] && (
        <span className="absolute bottom-16 left-1/2 -translate-x-1/2 rounded bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">
          {draft.captions.segments[0].text}
        </span>
      )}

      {draft.interactive.format && (
        <div
          className={cn(
            "absolute w-[65%] -translate-x-1/2 -translate-y-1/2 rounded-md border p-2 text-[10px]",
            draft.interactive.style === "light" && "border-black/10 bg-white text-black",
            draft.interactive.style === "dark" && "border-white/15 bg-black/80 text-white",
            draft.interactive.style === "accent" && "border-accent/40 bg-accent/20 text-white",
          )}
          style={{ left: `${draft.interactive.x}%`, top: `${draft.interactive.y}%` }}
        >
          <p className="font-bold uppercase tracking-wide opacity-70">{draft.interactive.format}</p>
          <p className="font-semibold leading-snug">{draft.interactive.prompt || "Your prompt"}</p>
        </div>
      )}

      <div className="absolute bottom-8 left-2 right-10 flex items-center gap-1.5">
        {author && <Avatar user={author} size="xs" className="ring-1 ring-white/70" />}
        <span className="truncate text-[11px] font-semibold text-white">{author?.displayName}</span>
        {author?.isVerified && <BadgeCheck size={11} className="shrink-0 text-accent" />}
      </div>
      <p className="absolute bottom-2 left-2 right-10 truncate text-[10px] text-white/80">
        {draft.details.caption || "Your caption"}
      </p>

      <div className="absolute bottom-2 right-2 flex flex-col items-center gap-2 text-white">
        <Heart size={14} />
        <MessageCircle size={14} />
        <Bookmark size={14} />
        <Share2 size={14} />
      </div>

      {showSafeZones && <SafeZoneGuides />}
    </div>
  );
}

function FollowingPreview({ cssFilter }: { cssFilter: string | undefined }) {
  const { draft } = useCreation();
  const author = usersById["u-current"];
  const primaryClip = draft.clips[0];

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-2.5 p-3">
        {author && <Avatar user={author} size="sm" />}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{author?.displayName}</p>
          <p className="text-xs text-fg-subtle">Just now</p>
        </div>
      </div>

      {draft.format === "text" ? (
        <div className={cn("flex aspect-[4/5] items-center justify-center bg-gradient-to-br p-6", draft.backgroundGradient)}>
          <p className="text-center text-lg font-extrabold leading-snug text-black/85">
            {draft.textPostContent || "Your text post"}
          </p>
        </div>
      ) : primaryClip ? (
        <div className="relative aspect-[4/5] w-full bg-black" style={{ filter: cssFilter }}>
          {primaryClip.kind === "photo" ? (
            <Image src={primaryClip.url} alt="" fill sizes="384px" className="object-cover" unoptimized />
          ) : (
            <video src={primaryClip.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
          )}
          {draft.interactive.format && (
            <div
              className={cn(
                "absolute bottom-3 left-3 right-3 rounded-md border p-2 text-xs",
                draft.interactive.style === "light" && "border-black/10 bg-white text-black",
                draft.interactive.style === "dark" && "border-white/15 bg-black/80 text-white",
                draft.interactive.style === "accent" && "border-accent/40 bg-accent/20 text-white",
              )}
            >
              <p className="font-bold uppercase tracking-wide opacity-70">{draft.interactive.format}</p>
              <p className="font-semibold">{draft.interactive.prompt || "Your prompt"}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex aspect-[4/5] items-center justify-center text-xs text-fg-subtle">No media</div>
      )}

      <div className="flex items-center gap-4 p-3 text-fg-muted">
        <Heart size={18} />
        <MessageCircle size={18} />
        <Share2 size={18} />
        <Bookmark size={18} className="ml-auto" />
      </div>
      {draft.details.caption && (
        <p className="px-3 pb-3 text-sm leading-relaxed">
          <span className="mr-1.5 font-semibold">{author?.username}</span>
          {draft.details.caption}
        </p>
      )}
    </div>
  );
}
