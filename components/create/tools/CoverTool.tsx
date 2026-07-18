"use client";

import { useState } from "react";
import Image from "next/image";
import { Camera, Upload, X } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { getSequencePosition } from "@/lib/creation-engine";

export function CoverTool({ playheadSec, activeClipId }: { playheadSec: number; activeClipId: string | null }) {
  const { draft, setDetails } = useCreation();
  const [busy, setBusy] = useState(false);

  const position = getSequencePosition(draft.clips, playheadSec);
  const clip = draft.clips.find((c) => c.id === activeClipId) ?? position?.clip;
  const localTime = clip?.id === position?.clip.id ? position?.localTime ?? 0 : 0;

  function captureFromClip() {
    if (!clip) return;
    if (clip.kind === "photo") {
      setDetails({ coverImageUrl: clip.url });
      return;
    }
    setBusy(true);
    const video = document.createElement("video");
    video.src = clip.url;
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(localTime, video.duration || localTime);
    };
    video.onseeked = () => {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 360;
      canvas.height = video.videoHeight || 640;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        setDetails({ coverImageUrl: canvas.toDataURL("image/jpeg", 0.9) });
      }
      setBusy(false);
    };
  }

  function handleUpload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setDetails({ coverImageUrl: URL.createObjectURL(file) });
  }

  return (
    <div className="flex flex-col items-center gap-3 px-4 py-4">
      {draft.details.coverImageUrl && (
        <div className="relative h-40 w-24 overflow-hidden rounded-lg border border-white/15">
          <Image src={draft.details.coverImageUrl} alt="Cover" fill sizes="96px" className="object-cover" unoptimized />
          <button
            type="button"
            onClick={() => setDetails({ coverImageUrl: null })}
            aria-label="Remove cover"
            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X size={11} />
          </button>
        </div>
      )}

      <div className="flex gap-2">
        {clip && (
          <button
            type="button"
            onClick={captureFromClip}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-bold text-accent-foreground disabled:opacity-50"
          >
            <Camera size={14} /> {busy ? "Capturing…" : "Use current frame"}
          </button>
        )}
        <label
          htmlFor="cover-upload"
          className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Upload size={14} /> Upload
          <input id="cover-upload" type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
        </label>
      </div>
      <p className="text-center text-xs text-white/40">The cover is what people see before they tap to play.</p>
    </div>
  );
}
