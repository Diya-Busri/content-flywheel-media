import { Zap, ZapOff, Timer, Grid3x3, Sparkles, RotateCw, Gauge } from "lucide-react";
import { cn } from "@/lib/utils";

interface CameraControlsProps {
  flash: "off" | "on" | "auto";
  onCycleFlash: () => void;
  gridOn: boolean;
  onToggleGrid: () => void;
  beautyOn: boolean;
  onToggleBeauty: () => void;
  timerSec: 0 | 3 | 10;
  onCycleTimer: () => void;
  speed: number;
  onCycleSpeed: () => void;
  onSwitchCamera: () => void;
  canSwitchCamera: boolean;
}

const flashIcon = { off: ZapOff, on: Zap, auto: Zap };

function ControlButton({
  active,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "flex h-11 w-11 flex-col items-center justify-center rounded-full backdrop-blur transition-colors",
        active ? "bg-accent text-accent-foreground" : "bg-black/40 text-white hover:bg-black/60",
      )}
    >
      {children}
    </button>
  );
}

export function CameraControls({
  flash,
  onCycleFlash,
  gridOn,
  onToggleGrid,
  beautyOn,
  onToggleBeauty,
  timerSec,
  onCycleTimer,
  speed,
  onCycleSpeed,
  onSwitchCamera,
  canSwitchCamera,
}: CameraControlsProps) {
  const FlashIcon = flashIcon[flash];

  return (
    <div className="flex flex-col items-center gap-3">
      {canSwitchCamera && (
        <ControlButton label="Switch camera" onClick={onSwitchCamera}>
          <RotateCw size={18} />
        </ControlButton>
      )}
      <ControlButton label={`Flash ${flash}`} active={flash !== "off"} onClick={onCycleFlash}>
        <FlashIcon size={18} />
      </ControlButton>
      <ControlButton label="Toggle grid" active={gridOn} onClick={onToggleGrid}>
        <Grid3x3 size={18} />
      </ControlButton>
      <ControlButton label="Toggle beauty filter" active={beautyOn} onClick={onToggleBeauty}>
        <Sparkles size={18} />
      </ControlButton>
      <ControlButton
        label={`Timer ${timerSec === 0 ? "off" : `${timerSec} seconds`}`}
        active={timerSec !== 0}
        onClick={onCycleTimer}
      >
        <Timer size={18} />
        {timerSec !== 0 && <span className="text-[9px] font-bold leading-none">{timerSec}s</span>}
      </ControlButton>
      <ControlButton label={`Recording speed ${speed}x`} active={speed !== 1} onClick={onCycleSpeed}>
        <Gauge size={18} />
        <span className="text-[9px] font-bold leading-none">{speed}x</span>
      </ControlButton>
    </div>
  );
}
