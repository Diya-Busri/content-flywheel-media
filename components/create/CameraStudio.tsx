"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  X,
  Mic,
  MicOff,
  Upload,
  ChevronRight,
  Circle,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { defaultAdjustments } from "@/lib/creation-types";
import type { ClipKind, MediaClip } from "@/lib/creation-types";
import { cn } from "@/lib/utils";
import { CameraControls } from "./CameraControls";
import { RecordingProgress, formatClock } from "./RecordingProgress";

const DURATION_OPTIONS = [15, 30, 60, 180] as const;
const FALLBACK_VIDEO_ASSETS = ["casual", "tech", "food", "fitness", "comedy"];

type PermissionState = "idle" | "requesting" | "granted" | "denied" | "unsupported";

function makeClip(url: string, kind: ClipKind, source: MediaClip["source"], durationSec: number): MediaClip {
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

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  return `${Math.round(sec / 60)}m`;
}

export function CameraStudio({ initialMode }: { initialMode: "video" | "photo" }) {
  const router = useRouter();
  const { draft, addClip, removeClip, retakeLastClip } = useCreation();

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"video" | "photo">(initialMode);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [permissionState, setPermissionState] = useState<PermissionState>("idle");
  const [multiCamAvailable, setMultiCamAvailable] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [maxDurationSec, setMaxDurationSec] = useState<number>(30);
  const [flash, setFlash] = useState<"off" | "on" | "auto">("off");
  const [gridOn, setGridOn] = useState(false);
  const [beautyOn, setBeautyOn] = useState(false);
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [recordSpeed, setRecordSpeed] = useState(1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(true);

  // Request the camera only once the user has actually reached this screen
  // by choosing Record or Take Photo from the Create Hub — never on a bare
  // page load. Re-runs when the user switches front/back camera.
  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setPermissionState("unsupported");
        return;
      }
      setPermissionState("requesting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setPermissionState("granted");
      } catch {
        if (!cancelled) setPermissionState("denied");
      }
    }

    start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facingMode]);

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices
      ?.()
      .then((devices) => setMultiCamAvailable(devices.filter((d) => d.kind === "videoinput").length > 1))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const stream = streamRef.current;
    const audioTrack = stream?.getAudioTracks()[0];
    if (audioTrack) audioTrack.enabled = micOn;
  }, [micOn]);

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      setElapsedSec(elapsed);
      if (elapsed >= maxDurationSec) finishRecording();
    }, 100);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, maxDurationSec]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      // Firing the capture once the on-screen countdown reaches zero is a
      // one-time sync with that timer, not a derived-state loop.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCountdown(null);
      if (mode === "photo") capturePhoto();
      else beginRecording();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c ?? 1) - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  function capturePhoto() {
    const video = videoRef.current;
    if (permissionState !== "granted" || !video || video.videoWidth === 0) {
      const asset = FALLBACK_VIDEO_ASSETS[Math.floor(Math.random() * FALLBACK_VIDEO_ASSETS.length)];
      addClip(makeClip(`/media/poster/${asset}.jpg`, "photo", "camera", 4));
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        addClip(makeClip(URL.createObjectURL(blob), "photo", "camera", 4));
      },
      "image/jpeg",
      0.92,
    );
  }

  function beginRecording() {
    startTimeRef.current = Date.now();
    setIsRecording(true);

    const stream = streamRef.current;
    if (permissionState !== "granted" || !stream) return; // simulated path: timer alone drives it

    const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported?.(t));
    try {
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
        const duration = Math.max(0.5, (Date.now() - startTimeRef.current) / 1000);
        addClip(makeClip(URL.createObjectURL(blob), "video", "camera", duration));
      };
      recorder.start();
      recorderRef.current = recorder;
    } catch {
      // MediaRecorder unavailable for this stream — fall back to simulated finish
      recorderRef.current = null;
    }
  }

  function finishRecording() {
    setIsRecording(false);
    setElapsedSec(0);
    const duration = Math.max(1, (Date.now() - startTimeRef.current) / 1000);

    if (recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
      return;
    }
    // Simulated path (no live recorder): synthesize a clip from local assets
    // so the rest of the creation flow keeps working end to end.
    if (permissionState !== "granted") {
      const asset = FALLBACK_VIDEO_ASSETS[Math.floor(Math.random() * FALLBACK_VIDEO_ASSETS.length)];
      addClip(makeClip(`/media/video/${asset}.mp4`, "video", "camera", duration));
    }
  }

  function handleRecordActivate() {
    if (countdown !== null) return;
    if (mode === "photo") {
      if (timerSec > 0) setCountdown(timerSec);
      else capturePhoto();
      return;
    }
    if (isRecording) {
      finishRecording();
      return;
    }
    if (timerSec > 0) {
      setCountdown(timerSec);
      return;
    }
    beginRecording();
  }

  function handleSwitchCamera() {
    setFacingMode((f) => (f === "user" ? "environment" : "user"));
  }

  function cycleFlash() {
    setFlash((f) => (f === "off" ? "on" : f === "on" ? "auto" : "off"));
    const track = streamRef.current?.getVideoTracks()[0];
    track
      ?.applyConstraints({ advanced: [{ torch: flash === "off" } as MediaTrackConstraintSet] })
      .catch(() => {});
  }

  function cycleTimer() {
    setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0));
  }

  function cycleSpeed() {
    setRecordSpeed((s) => {
      const options = [0.5, 1, 2, 3];
      const idx = options.indexOf(s);
      return options[(idx + 1) % options.length];
    });
  }

  function handleUploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const kind: ClipKind = file.type.startsWith("video") ? "video" : "photo";
      addClip(makeClip(URL.createObjectURL(file), kind, "upload", kind === "photo" ? 4 : 8));
    });
  }

  function handleClose() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    router.push("/create");
  }

  function handleContinue() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    router.push("/create/editor");
  }

  const showLivePreview = permissionState === "granted";
  const showSimulated = permissionState === "denied" || permissionState === "unsupported";

  return (
    <div className="fixed inset-0 z-[100] flex h-dvh w-full flex-col bg-black">
      <div className="relative flex-1 overflow-hidden">
        {showLivePreview && (
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={cn(
              "h-full w-full object-cover",
              facingMode === "user" && "-scale-x-100",
              beautyOn && "brightness-105 contrast-95 saturate-105",
            )}
          />
        )}

        {showSimulated && (
          <div className="relative h-full w-full">
            <video
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover opacity-70"
              src="/media/video/casual.mp4"
            />
            <div className="absolute inset-x-4 top-24 flex items-center gap-2 rounded-lg border border-warning/40 bg-black/60 px-3 py-2 text-xs text-warning backdrop-blur">
              <AlertTriangle size={14} className="shrink-0" />
              {permissionState === "unsupported"
                ? "Camera isn't supported in this browser — using a simulated viewfinder."
                : "Camera access was denied — using a simulated viewfinder. Recordings use placeholder clips."}
            </div>
          </div>
        )}

        {(permissionState === "idle" || permissionState === "requesting") && (
          <div className="flex h-full w-full items-center justify-center text-sm text-white/60">
            Starting camera…
          </div>
        )}

        {gridOn && (
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="border border-white/20" />
            ))}
          </div>
        )}

        {countdown !== null && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="text-8xl font-extrabold text-white drop-shadow-lg">{countdown}</span>
          </div>
        )}

        <div
          className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4"
          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        >
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera"
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur"
          >
            <X size={20} />
          </button>

          <div className="pointer-events-auto flex gap-1.5 rounded-full bg-black/40 p-1 backdrop-blur">
            {DURATION_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setMaxDurationSec(d)}
                aria-pressed={maxDurationSec === d}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-semibold",
                  maxDurationSec === d ? "bg-accent text-accent-foreground" : "text-white/80",
                )}
              >
                {formatDuration(d)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMicOn((m) => !m)}
            aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
            aria-pressed={!micOn}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur"
          >
            {micOn ? <Mic size={18} /> : <MicOff size={18} className="text-danger" />}
          </button>
        </div>

        <div className="absolute right-3 top-24">
          <CameraControls
            flash={flash}
            onCycleFlash={cycleFlash}
            gridOn={gridOn}
            onToggleGrid={() => setGridOn((v) => !v)}
            beautyOn={beautyOn}
            onToggleBeauty={() => setBeautyOn((v) => !v)}
            timerSec={timerSec}
            onCycleTimer={cycleTimer}
            speed={recordSpeed}
            onCycleSpeed={cycleSpeed}
            onSwitchCamera={handleSwitchCamera}
            canSwitchCamera={multiCamAvailable && showLivePreview}
          />
        </div>

      </div>

      {draft.clips.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-black px-4 py-2 no-scrollbar">
          {draft.clips.map((clip, index) => (
            <div key={clip.id} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-surface-2">
              {clip.kind === "photo" ? (
                <Image src={clip.url} alt="" fill sizes="56px" className="object-cover" unoptimized />
              ) : (
                <video src={clip.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
              )}
              <span className="absolute bottom-0 left-0 right-0 bg-black/60 py-0.5 text-center text-[9px] font-semibold text-white">
                {index + 1}
              </span>
              <button
                type="button"
                onClick={() => removeClip(clip.id)}
                aria-label={`Delete clip ${index + 1}`}
                className="absolute right-0 top-0 flex h-5 w-5 items-center justify-center rounded-bl-md bg-black/60 text-white"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={retakeLastClip}
            className="ml-1 shrink-0 whitespace-nowrap rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
          >
            Retake last
          </button>
        </div>
      )}

      <div
        className="flex items-center justify-between px-8 pb-6 pt-4"
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Upload from library"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <Upload size={18} />
        </button>

        <div className="flex flex-col items-center gap-3">
          {isRecording ? (
            <span className="text-xs font-semibold tabular-nums text-white">
              {formatClock(elapsedSec)} / {formatClock(maxDurationSec)}
            </span>
          ) : (
            <div className="flex rounded-full border border-white/20 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode("photo")}
                aria-pressed={mode === "photo"}
                className={cn("rounded-full px-3 py-1", mode === "photo" ? "bg-white text-black" : "text-white/70")}
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => setMode("video")}
                aria-pressed={mode === "video"}
                className={cn("rounded-full px-3 py-1", mode === "video" ? "bg-white text-black" : "text-white/70")}
              >
                Video
              </button>
            </div>
          )}

          <div className="relative flex h-[72px] w-[72px] items-center justify-center">
            {isRecording && (
              <div className="pointer-events-none absolute inset-[-6px]">
                <RecordingProgress elapsedSec={elapsedSec} maxDurationSec={maxDurationSec} size={84} showLabel={false} />
              </div>
            )}
            <button
              type="button"
              onClick={handleRecordActivate}
              aria-label={mode === "photo" ? "Take photo" : isRecording ? "Stop recording" : "Start recording"}
              className={cn(
                "flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 transition-transform active:scale-95",
                isRecording ? "border-transparent" : "border-white",
              )}
            >
              {mode === "photo" ? (
                <Circle size={54} className="fill-white text-white" />
              ) : (
                <span
                  className={cn(
                    "transition-all",
                    isRecording ? "h-7 w-7 rounded-md bg-danger" : "h-14 w-14 rounded-full bg-danger",
                  )}
                />
              )}
            </button>
          </div>
        </div>

        {draft.clips.length > 0 ? (
          <button
            type="button"
            onClick={handleContinue}
            className="flex h-11 items-center gap-1 rounded-full bg-accent px-4 text-sm font-bold text-accent-foreground"
          >
            Next <ChevronRight size={16} />
          </button>
        ) : (
          <div className="w-11" aria-hidden />
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => handleUploadFiles(e.target.files)}
      />
    </div>
  );
}
