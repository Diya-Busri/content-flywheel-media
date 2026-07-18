"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Pause, Trash2, AlertTriangle } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { musicCategories, musicLibrary, soundEffects } from "@/lib/mock-creation-data";
import { cn } from "@/lib/utils";

type Tab = "volume" | "voiceover" | "music" | "sfx";

export function AudioTool() {
  const { draft, setAudio } = useCreation();
  const [tab, setTab] = useState<Tab>("volume");

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex gap-1 rounded-full bg-white/10 p-1 text-xs font-semibold">
        {(["volume", "voiceover", "music", "sfx"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={cn("flex-1 rounded-full py-1.5 capitalize", tab === t ? "bg-white text-black" : "text-white/70")}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "volume" && (
        <div className="flex flex-col gap-3">
          <label className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/70">Mute original audio</span>
            <ToggleSwitch checked={draft.audio.muteOriginal} onChange={(v) => setAudio({ muteOriginal: v })} />
          </label>
          <VolumeSlider
            label="Original audio"
            value={draft.audio.originalVolume}
            disabled={draft.audio.muteOriginal}
            onChange={(v) => setAudio({ originalVolume: v })}
          />
          <VolumeSlider label="Music" value={draft.audio.musicVolume} onChange={(v) => setAudio({ musicVolume: v })} />
          <VolumeSlider
            label="Voiceover"
            value={draft.audio.voiceoverVolume}
            onChange={(v) => setAudio({ voiceoverVolume: v })}
          />
          <div className="flex gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-white/70">
              <input
                type="checkbox"
                checked={draft.audio.fadeIn}
                onChange={(e) => setAudio({ fadeIn: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              Fade in
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-white/70">
              <input
                type="checkbox"
                checked={draft.audio.fadeOut}
                onChange={(e) => setAudio({ fadeOut: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              Fade out
            </label>
          </div>
        </div>
      )}

      {tab === "voiceover" && <VoiceoverPanel />}
      {tab === "music" && <MusicPanel />}
      {tab === "sfx" && <SfxPanel />}
    </div>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className={cn("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-accent" : "bg-white/20")}
    >
      <span
        className={cn("absolute top-1 h-4 w-4 rounded-full bg-white transition-transform", checked ? "translate-x-6" : "translate-x-1")}
      />
    </button>
  );
}

function VolumeSlider({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex flex-col gap-1", disabled && "opacity-40")}>
      <span className="flex items-center justify-between text-xs text-white/70">
        {label}
        <span className="tabular-nums text-white/50">{value}%</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="h-1.5 w-full accent-accent"
      />
    </label>
  );
}

function VoiceoverPanel() {
  const { draft, setAudio } = useCreation();
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setAudio({ voiceoverUrl: URL.createObjectURL(blob) });
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Microphone access was denied or isn't available.");
    }
  }

  function stop() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  return (
    <div className="flex flex-col items-center gap-3 py-2 text-center">
      {error && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle size={12} /> {error}
        </p>
      )}
      <button
        type="button"
        onClick={recording ? stop : start}
        className={cn(
          "flex h-14 w-14 items-center justify-center rounded-full",
          recording ? "bg-danger text-white" : "bg-accent text-accent-foreground",
        )}
        aria-label={recording ? "Stop recording voiceover" : "Record voiceover"}
      >
        {recording ? <Square size={20} /> : <Mic size={22} />}
      </button>
      <p className="text-xs text-white/50">{recording ? "Recording…" : "Record a voiceover with your microphone"}</p>

      {draft.audio.voiceoverUrl && !recording && (
        <div className="flex w-full items-center gap-2 rounded-lg border border-white/15 p-2">
          <audio src={draft.audio.voiceoverUrl} controls className="h-8 flex-1" />
          <button
            type="button"
            onClick={() => setAudio({ voiceoverUrl: null })}
            aria-label="Delete voiceover"
            className="p-1 text-white/50 hover:text-danger"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function MusicPanel() {
  const { draft, setAudio } = useCreation();
  const [category, setCategory] = useState<string>("Upbeat");
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  function togglePreview(trackId: string, url: string | null) {
    if (!url) return;
    if (previewingId === trackId) {
      audioRef.current?.pause();
      setPreviewingId(null);
      return;
    }
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = url;
    audioRef.current.play().catch(() => {});
    audioRef.current.onended = () => setPreviewingId(null);
    setPreviewingId(trackId);
  }

  const tracks = musicLibrary.filter((t) => t.category === category);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {musicCategories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold",
              category === c ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {tracks.map((track) => (
          <div
            key={track.id}
            className={cn(
              "flex items-center gap-3 rounded-lg border p-2",
              draft.audio.musicTrackId === track.id ? "border-accent" : "border-white/10",
            )}
          >
            <span className={cn("h-9 w-9 shrink-0 rounded-md bg-gradient-to-br", track.colorFrom, track.colorTo)} />
            <button
              type="button"
              onClick={() => setAudio({ musicTrackId: draft.audio.musicTrackId === track.id ? null : track.id })}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-sm font-medium text-white">{track.title}</p>
              <p className="truncate text-xs text-white/50">{track.artist}</p>
            </button>
            <button
              type="button"
              onClick={() => togglePreview(track.id, track.url)}
              aria-label={previewingId === track.id ? `Pause ${track.title}` : `Preview ${track.title}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white"
            >
              {previewingId === track.id ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
            </button>
          </div>
        ))}
      </div>
      <p className="text-xs text-white/40">Original placeholder tracks made for this prototype — no commercial music.</p>
    </div>
  );
}

function SfxPanel() {
  const { draft, setAudio } = useCreation();

  function toggle(id: string) {
    const active = draft.audio.soundEffectIds.includes(id);
    setAudio({
      soundEffectIds: active
        ? draft.audio.soundEffectIds.filter((x) => x !== id)
        : [...draft.audio.soundEffectIds, id],
    });
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {soundEffects.map((fx) => {
        const active = draft.audio.soundEffectIds.includes(fx.id);
        return (
          <button
            key={fx.id}
            type="button"
            onClick={() => toggle(fx.id)}
            aria-pressed={active}
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border p-3",
              active ? "border-accent bg-accent/10" : "border-white/10",
            )}
          >
            <span className="text-xl">{fx.emoji}</span>
            <span className="text-[11px] font-medium text-white/80">{fx.label}</span>
          </button>
        );
      })}
    </div>
  );
}
