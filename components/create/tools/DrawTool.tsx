"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { cn } from "@/lib/utils";

const COLORS = ["#CDFA3F", "#FFFFFF", "#FF6B6B", "#6FB3FF", "#FFBF5C", "#0A0B0D"];
const CANVAS_W = 270;
const CANVAS_H = 480;

export function DrawTool() {
  const { draft, setDrawing } = useCreation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState(COLORS[0]);
  const [brushSize, setBrushSize] = useState(6);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (draft.drawingDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = draft.drawingDataUrl;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function getPos(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  }

  function handleDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function handleMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function commit() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDrawing(canvas.toDataURL("image/png"));
  }

  function handleUp() {
    drawing.current = false;
    commit();
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawing(null);
  }

  return (
    <div className="flex flex-col items-center gap-3 px-4 py-3">
      <div className="overflow-hidden rounded-lg border border-white/15" style={{ width: CANVAS_W / 2, height: CANVAS_H / 2 }}>
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ width: CANVAS_W / 2, height: CANVAS_H / 2, touchAction: "none" }}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="bg-transparent"
        />
      </div>
      <div className="flex items-center gap-2">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setColor(c)}
            aria-label={`Brush color ${c}`}
            aria-pressed={color === c}
            className={cn("h-7 w-7 rounded-full border-2", color === c ? "border-accent" : "border-white/20")}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <label className="flex w-full max-w-[200px] flex-col gap-1">
        <span className="text-xs text-white/60">Brush size — {brushSize}px</span>
        <input
          type="range"
          min={2}
          max={20}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          aria-label="Brush size"
          className="h-1.5 w-full accent-accent"
        />
      </label>
      <button
        type="button"
        onClick={clearCanvas}
        className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
      >
        <Eraser size={13} /> Clear drawing
      </button>
      <p className="text-center text-xs text-white/40">Drawings are composited over your media in the preview.</p>
    </div>
  );
}
