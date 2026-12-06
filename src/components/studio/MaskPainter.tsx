"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type MaskTool = "brush" | "erase" | "rect";

export interface MaskPainterHandle {
  exportMask: () => Promise<Blob | null>;
  clear: () => void;
  undo: () => void;
  redo: () => void;
  hasMask: () => boolean;
}

const MAX = 2048;

/** Paint the edit area on top of an image. Exported mask: white = edit, black = keep. */
export const MaskPainter = forwardRef<MaskPainterHandle, {
  src: string;
  width: number;
  height: number;
  tool: MaskTool;
  brush: number; // % of image width
  enabled: boolean;
  onChange?: (has: boolean) => void;
}>(function MaskPainter({ src, width, height, tool, brush, enabled, onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scale = Math.min(1, MAX / Math.max(width, height));
  const W = Math.round(width * scale);
  const H = Math.round(height * scale);
  const undoStack = useRef<ImageData[]>([]);
  const redoStack = useRef<ImageData[]>([]);
  const drawing = useRef<{ x: number; y: number; snap?: ImageData } | null>(null);
  const [painted, setPainted] = useState(false);

  const ctx = () => canvas.current!.getContext("2d", { willReadFrequently: true })!;
  const snapshot = () => ctx().getImageData(0, 0, W, H);
  const checkPainted = () => {
    const d = ctx().getImageData(0, 0, W, H).data;
    let has = false;
    for (let i = 3; i < d.length; i += 64) if (d[i] > 0) { has = true; break; }
    setPainted(has);
    onChange?.(has);
  };

  useEffect(() => {
    // Reset when image changes.
    if (!canvas.current) return;
    ctx().clearRect(0, 0, W, H);
    undoStack.current = [];
    redoStack.current = [];
    setPainted(false);
    onChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, W, H]);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const radius = () => Math.max(2, (brush / 100) * W * 0.5);

  const dot = (x: number, y: number) => {
    const c = ctx();
    c.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over";
    c.fillStyle = "#005c28";
    c.beginPath();
    c.arc(x, y, radius(), 0, Math.PI * 2);
    c.fill();
  };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ctx();
    c.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over";
    c.strokeStyle = "#005c28";
    c.lineWidth = radius() * 2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  };

  const down = (e: React.PointerEvent) => {
    if (!enabled) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    undoStack.current.push(snapshot());
    if (undoStack.current.length > 30) undoStack.current.shift();
    redoStack.current = [];
    const p = pos(e);
    drawing.current = { ...p, snap: tool === "rect" ? snapshot() : undefined };
    if (tool !== "rect") dot(p.x, p.y);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const p = pos(e);
    if (tool === "rect") {
      const c = ctx();
      c.putImageData(drawing.current.snap!, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "#005c28";
      c.fillRect(drawing.current.x, drawing.current.y, p.x - drawing.current.x, p.y - drawing.current.y);
    } else {
      line(drawing.current, p);
      drawing.current = { ...p };
    }
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = null;
    checkPainted();
  };

  useImperativeHandle(ref, () => ({
    hasMask: () => painted,
    clear: () => {
      undoStack.current.push(snapshot());
      ctx().clearRect(0, 0, W, H);
      checkPainted();
    },
    undo: () => {
      const s = undoStack.current.pop();
      if (!s) return;
      redoStack.current.push(snapshot());
      ctx().putImageData(s, 0, 0);
      checkPainted();
    },
    redo: () => {
      const s = redoStack.current.pop();
      if (!s) return;
      undoStack.current.push(snapshot());
      ctx().putImageData(s, 0, 0);
      checkPainted();
    },
    exportMask: async () => {
      if (!painted) return null;
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      const o = out.getContext("2d")!;
      o.drawImage(canvas.current!, 0, 0);
      o.globalCompositeOperation = "source-in";
      o.fillStyle = "#ffffff";
      o.fillRect(0, 0, W, H);
      o.globalCompositeOperation = "destination-over";
      o.fillStyle = "#000000";
      o.fillRect(0, 0, W, H);
      return new Promise((res) => out.toBlob((b) => res(b), "image/png"));
    },
  }));

  return (
    <div className="stage-inner">
      { }
      <img src={src} alt="Source" draggable={false} />
      <canvas
        ref={canvas}
        width={W}
        height={H}
        className="mask-canvas"
        style={{ opacity: 0.5, cursor: enabled ? "crosshair" : "default", pointerEvents: enabled ? "auto" : "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
    </div>
  );
});
