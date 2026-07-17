import { SegmentedControl } from "@/components/ui/Toggle";

interface VisibilityControlProps {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

export function VisibilityControl({ label, hint, value, onChange, options }: VisibilityControlProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-md border border-border bg-surface p-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg">{label}</p>
        <p className="text-xs text-fg-muted mt-0.5 leading-relaxed max-w-sm">{hint}</p>
      </div>
      <SegmentedControl label={label} value={value} onChange={onChange} options={options} />
    </div>
  );
}
