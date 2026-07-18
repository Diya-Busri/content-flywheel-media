function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function RecordingProgress({
  elapsedSec,
  maxDurationSec,
  size = 84,
  showLabel = true,
}: {
  elapsedSec: number;
  maxDurationSec: number;
  size?: number;
  showLabel?: boolean;
}) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(1, elapsedSec / maxDurationSec);
  const offset = circumference * (1 - progress);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={4} className="fill-none stroke-white/20" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={4}
          strokeLinecap="round"
          className="fill-none stroke-danger transition-[stroke-dashoffset] duration-150"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      {showLabel && (
        <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-white">
          {formatClock(elapsedSec)}
        </span>
      )}
    </div>
  );
}

export { formatClock };
