"use client";

import { useRouter } from "next/navigation";
import { Video, Camera, Upload, Layers, Type, Vote } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { defaultAdjustments } from "@/lib/creation-types";
import type { ClipKind, DraftFormat, MediaClip } from "@/lib/creation-types";
import { DraftLibrary } from "./DraftLibrary";

function makeClip(url: string, kind: ClipKind, source: MediaClip["source"]): MediaClip {
  const durationSec = kind === "photo" ? 4 : 8;
  return {
    id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    url,
    kind,
    source,
    durationSec,
    trimStart: 0,
    trimEnd: durationSec,
    speed: 1,
    volume: 100,
    rotation: 0,
    cropAspect: "original",
    filterId: "original",
    adjustments: { ...defaultAdjustments },
  };
}

const tileClass =
  "flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-2 cursor-pointer";

function TileIcon({ icon: Icon }: { icon: typeof Video }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent">
      <Icon size={20} />
    </span>
  );
}

function TileLabel({ label, desc }: { label: string; desc: string }) {
  return (
    <span>
      <span className="block text-sm font-semibold text-fg">{label}</span>
      <span className="block text-xs text-fg-subtle">{desc}</span>
    </span>
  );
}

export function CreateHub() {
  const router = useRouter();
  const { startNewDraft, addClip, setInteractive } = useCreation();

  function goToCamera(mode: "video" | "photo", interactive?: boolean) {
    startNewDraft(mode);
    if (interactive) setInteractive({ format: "choose" });
    router.push(`/create/camera?mode=${mode}`);
  }

  function handleUploadFiles(files: FileList | null, forceCarousel = false) {
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);
    const clips = fileArray.map((file) => makeClip(URL.createObjectURL(file), file.type.startsWith("video") ? "video" : "photo", "upload"));
    const format: DraftFormat = forceCarousel || clips.length > 1 ? "carousel" : clips[0].kind;
    startNewDraft(format);
    clips.forEach((clip) => addClip(clip));
    router.push("/create/editor");
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="mb-1 text-2xl font-extrabold tracking-tight">Create</h1>
      <p className="mb-6 text-fg-muted">What are you making today?</p>

      <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => goToCamera("video")} className={tileClass}>
          <TileIcon icon={Video} />
          <TileLabel label="Record video" desc="Use your camera" />
        </button>

        <button type="button" onClick={() => goToCamera("photo")} className={tileClass}>
          <TileIcon icon={Camera} />
          <TileLabel label="Take photo" desc="Snap a photo" />
        </button>

        <label htmlFor="create-hub-upload" className={tileClass}>
          <TileIcon icon={Upload} />
          <TileLabel label="Upload" desc="From your device" />
          <input
            id="create-hub-upload"
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files)}
          />
        </label>

        <label htmlFor="create-hub-carousel" className={tileClass}>
          <TileIcon icon={Layers} />
          <TileLabel label="Carousel" desc="Multiple photos" />
          <input
            id="create-hub-carousel"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files, true)}
          />
        </label>

        <button
          type="button"
          onClick={() => {
            startNewDraft("text");
            router.push("/create/editor");
          }}
          className={tileClass}
        >
          <TileIcon icon={Type} />
          <TileLabel label="Text post" desc="Just words, no media" />
        </button>

        <button type="button" onClick={() => goToCamera("video", true)} className={tileClass}>
          <TileIcon icon={Vote} />
          <TileLabel label="Interactive post" desc="Choose, predict or continue" />
        </button>
      </div>

      <DraftLibrary />
    </div>
  );
}
