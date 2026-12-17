"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { PageData, Point, Stroke, TextBox, ToolType } from "@/types/notebook";

interface NoteCanvasProps {
  page: PageData;
  tool: ToolType;
  color: string;
  strokeSize: number;
  stylusOnly?: boolean;
  fitToPage?: boolean;
  onUpdatePage: (updated: PageData) => void;
}

const DEFAULT_WIDTH = 794; // A4-like width at 96dpi
const DEFAULT_HEIGHT = 1123;

export default function NoteCanvas({
  page,
  tool,
  color,
  strokeSize,
  stylusOnly = true,
  fitToPage = false,
  onUpdatePage,
}: NoteCanvasProps) {
  const canvasWidth = page.width || DEFAULT_WIDTH;
  const canvasHeight = page.height || DEFAULT_HEIGHT;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const drawTemplate = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      if (page.imageUrl || page.pdfUrl) {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      if (page.template === "blank") return;

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;

      if (page.template === "lined") {
        const spacing = 36;
        for (let y = 80; y < canvasHeight - 40; y += spacing) {
          ctx.beginPath();
          ctx.moveTo(40, y);
          ctx.lineTo(canvasWidth - 40, y);
          ctx.stroke();
        }
        // Margin line
        ctx.strokeStyle = "#fca5a5";
        ctx.beginPath();
        ctx.moveTo(96, 0);
        ctx.lineTo(96, canvasHeight);
        ctx.stroke();
      } else if (page.template === "grid") {
        const spacing = 28;
        for (let x = 0; x <= canvasWidth; x += spacing) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, canvasHeight);
          ctx.stroke();
        }
        for (let y = 0; y <= canvasHeight; y += spacing) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvasWidth, y);
          ctx.stroke();
        }
      } else if (page.template === "dotted") {
        const spacing = 28;
        ctx.fillStyle = "#cbd5e1";
        for (let x = spacing; x < canvasWidth; x += spacing) {
          for (let y = spacing; y < canvasHeight; y += spacing) {
            ctx.beginPath();
            ctx.arc(x, y, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    },
    [page.template, page.imageUrl, page.pdfUrl, canvasWidth, canvasHeight]
  );

  const drawStroke = (ctx: CanvasRenderingContext2D, stroke: Stroke) => {
    if (stroke.points.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.globalAlpha = stroke.tool === "highlighter" ? 0.35 : 1;

    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const curr = stroke.points[i];
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
    ctx.stroke();
    ctx.restore();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    drawTemplate(ctx);
    page.strokes.forEach((s) => drawStroke(ctx, s));
    if (currentStroke) {
      drawStroke(ctx, currentStroke);
    }
  }, [page, currentStroke, drawTemplate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const preventStylusScroll = (e: TouchEvent) => {
      const touch = e.touches[0] as (Touch & { touchType?: string }) | undefined;
      if (touch?.touchType === "stylus") {
        e.preventDefault();
      }
    };
    canvas.addEventListener("touchstart", preventStylusScroll, { passive: false });
    canvas.addEventListener("touchmove", preventStylusScroll, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", preventStylusScroll);
      canvas.removeEventListener("touchmove", preventStylusScroll);
    };
  }, []);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvasWidth / rect.width;
    const scaleY = canvasHeight / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const eraseAt = (pt: Point) => {
    const threshold = 18;
    const remaining = page.strokes.filter(
      (s) =>
        !s.points.some(
          (p) => Math.hypot(p.x - pt.x, p.y - pt.y) < threshold + s.size / 2
        )
    );
    if (remaining.length !== page.strokes.length) {
      onUpdatePage({ ...page, strokes: remaining });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylusOnly && e.pointerType === "touch") {
      e.currentTarget.style.touchAction = "pan-x pan-y pinch-zoom";
      return;
    }
    if (e.pointerType === "pen") {
      e.currentTarget.style.touchAction = "none";
      e.preventDefault();
    }
    const pt = getPointerPos(e);

    if (tool === "text") {
      const newBox: TextBox = {
        id: crypto.randomUUID(),
        x: pt.x,
        y: pt.y,
        text: "",
        color,
        fontSize: 18,
      };
      onUpdatePage({ ...page, textBoxes: [...page.textBoxes, newBox] });
      setEditingTextId(newBox.id);
      return;
    }

    if (tool === "eraser") {
      setIsDrawing(true);
      eraseAt(pt);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDrawing(true);
    setCurrentStroke({
      id: crypto.randomUUID(),
      tool: tool === "highlighter" ? "highlighter" : "pen",
      color,
      size: tool === "highlighter" ? Math.max(strokeSize * 3, 18) : strokeSize,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylusOnly && e.pointerType === "touch") return;
    if (e.pointerType === "pen") e.preventDefault();
    if (!isDrawing) return;
    const pt = getPointerPos(e);

    if (tool === "eraser") {
      eraseAt(pt);
      return;
    }

    if (currentStroke) {
      setCurrentStroke({
        ...currentStroke,
        points: [...currentStroke.points, pt],
      });
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    if (currentStroke && currentStroke.points.length > 1) {
      onUpdatePage({
        ...page,
        strokes: [...page.strokes, currentStroke],
      });
    }
    setCurrentStroke(null);
  };

  const updateTextBox = (id: string, text: string) => {
    onUpdatePage({
      ...page,
      textBoxes: page.textBoxes.map((tb) => (tb.id === id ? { ...tb, text } : tb)),
    });
  };

  const removeTextBox = (id: string) => {
    onUpdatePage({
      ...page,
      textBoxes: page.textBoxes.filter((tb) => tb.id !== id),
    });
  };

  return (
    <div
      style={
        fitToPage
          ? {
              aspectRatio: `${canvasWidth} / ${canvasHeight}`,
              height: "calc(100dvh - 150px)",
              maxWidth: "100%",
            }
          : undefined
      }
      className={`relative mx-auto shadow-xl rounded-lg overflow-hidden border border-slate-200 bg-white ${
        fitToPage ? "w-auto" : "w-full max-w-[794px]"
      }`}
    >
      {page.imageUrl && (
        <img
          src={page.imageUrl}
          alt="Imported"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
        />
      )}
      {page.pdfUrl && (
        <iframe
          src={page.pdfUrl}
          title="Imported PDF"
          className="absolute inset-0 w-full h-full border-0"
        />
      )}
      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: "none" }}
        className={`relative z-10 cursor-crosshair block ${
          fitToPage ? "w-full h-full" : "w-full h-auto"
        }`}
      />
      {/* Text Boxes Overlay */}
      {page.textBoxes.map((tb) => {
        const leftPct = (tb.x / canvasWidth) * 100;
        const topPct = (tb.y / canvasHeight) * 100;
        const isEditing = editingTextId === tb.id;

        return (
          <div
            key={tb.id}
            style={{ left: `${leftPct}%`, top: `${topPct}%`, color: tb.color }}
            className="absolute z-10 min-w-[120px]"
          >
            {isEditing ? (
              <textarea
                autoFocus
                value={tb.text}
                onChange={(e) => updateTextBox(tb.id, e.target.value)}
                onBlur={() => {
                  setEditingTextId(null);
                  if (!tb.text.trim()) removeTextBox(tb.id);
                }}
                placeholder="Type note..."
                className="bg-white/90 border border-blue-400 rounded px-2 py-1 text-base outline-none shadow-sm resize both min-w-[160px]"
                style={{ color: tb.color }}
              />
            ) : (
              <div
                onClick={() => setEditingTextId(tb.id)}
                className="cursor-text whitespace-pre-wrap px-1 py-0.5 rounded hover:bg-blue-50/50 text-base font-medium"
              >
                {tb.text}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
