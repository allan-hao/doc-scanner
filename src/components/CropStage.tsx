import React, { useEffect, useRef, useState } from 'react';
import { Point, Quad } from '../types/scanner';
import { getRotatedCanvas, loadImage } from '../utils/scanner';

interface CropStageProps {
  originalUrl: string;
  rotation: 0 | 90 | 180 | 270;
  corners: Quad;
  onChangeCorners: (next: Quad) => void;
}

type DragTarget =
  | { type: 'corner'; index: number }
  | { type: 'edge'; indexA: number; indexB: number; startPt: Point; initialQuad: Quad }
  | null;

export const CropStage: React.FC<CropStageProps> = ({
  originalUrl,
  rotation,
  corners,
  onChangeCorners,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [stageDims, setStageDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [activeCornerPt, setActiveCornerPt] = useState<Point | null>(null);

  // Load and rotate image onto an offscreen canvas for crisp rendering + loupe sampling
  useEffect(() => {
    let cancelled = false;
    loadImage(originalUrl).then((img) => {
      if (cancelled) return;
      const rotated = getRotatedCanvas(img, rotation, 1600);
      setSourceCanvas(rotated);
    });
    return () => {
      cancelled = true;
    };
  }, [originalUrl, rotation]);

  // Measure available container and fit image cleanly without overflowing
  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current || !sourceCanvas) return;
      const rect = containerRef.current.getBoundingClientRect();
      const availW = Math.max(200, rect.width - 48);
      const availH = Math.max(200, rect.height - 48);
      const scale = Math.min(availW / sourceCanvas.width, availH / sourceCanvas.height);
      setStageDims({
        w: Math.max(100, Math.round(sourceCanvas.width * scale)),
        h: Math.max(100, Math.round(sourceCanvas.height * scale)),
      });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [sourceCanvas]);

  // Draw base image onto display canvas
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !sourceCanvas || stageDims.w === 0) return;
    canvas.width = stageDims.w;
    canvas.height = stageDims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(sourceCanvas, 0, 0, stageDims.w, stageDims.h);
  }, [sourceCanvas, stageDims]);

  // Draw magnifier loupe when dragging a corner
  useEffect(() => {
    const loupe = loupeCanvasRef.current;
    if (!loupe || !sourceCanvas || !activeCornerPt) return;
    const ctx = loupe.getContext('2d');
    if (!ctx) return;

    const size = 124;
    loupe.width = size;
    loupe.height = size;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    const sx = activeCornerPt.x * sourceCanvas.width;
    const sy = activeCornerPt.y * sourceCanvas.height;
    const sampleRadius = 32; // ~2x zoom into 124px

    ctx.drawImage(
      sourceCanvas,
      sx - sampleRadius,
      sy - sampleRadius,
      sampleRadius * 2,
      sampleRadius * 2,
      0,
      0,
      size,
      size
    );

    // Crosshair
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [sourceCanvas, activeCornerPt]);

  const toNormalizedPoint = (clientX: number, clientY: number): Point => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  useEffect(() => {
    if (!dragTarget) return;

    const handlePointerMove = (e: PointerEvent) => {
      const pt = toNormalizedPoint(e.clientX, e.clientY);

      if (dragTarget.type === 'corner') {
        const next: Quad = [...corners] as Quad;
        next[dragTarget.index] = pt;
        onChangeCorners(next);
        setActiveCornerPt(pt);
      } else if (dragTarget.type === 'edge') {
        const dx = pt.x - dragTarget.startPt.x;
        const dy = pt.y - dragTarget.startPt.y;
        const next: Quad = dragTarget.initialQuad.map((p) => ({ ...p })) as Quad;
        const a = dragTarget.initialQuad[dragTarget.indexA];
        const b = dragTarget.initialQuad[dragTarget.indexB];
        next[dragTarget.indexA] = {
          x: Math.max(0, Math.min(1, a.x + dx)),
          y: Math.max(0, Math.min(1, a.y + dy)),
        };
        next[dragTarget.indexB] = {
          x: Math.max(0, Math.min(1, b.x + dx)),
          y: Math.max(0, Math.min(1, b.y + dy)),
        };
        onChangeCorners(next);
      }
    };

    const handlePointerUp = () => {
      setDragTarget(null);
      setActiveCornerPt(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragTarget, corners, onChangeCorners]);

  const pxPoints = corners.map((c) => ({ x: c.x * stageDims.w, y: c.y * stageDims.h }));
  const midPoints = [0, 1, 2, 3].map((i) => {
    const a = pxPoints[i];
    const b = pxPoints[(i + 1) % 4];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, indexA: i, indexB: (i + 1) % 4 };
  });

  const maskPath =
    stageDims.w > 0
      ? `M 0 0 H ${stageDims.w} V ${stageDims.h} H 0 Z M ${pxPoints[0].x} ${pxPoints[0].y} L ${pxPoints[1].x} ${pxPoints[1].y} L ${pxPoints[2].x} ${pxPoints[2].y} L ${pxPoints[3].x} ${pxPoints[3].y} Z`
      : '';

  // Position loupe on opposite horizontal side so user's pointer doesn't cover it
  const loupeOnRight = activeCornerPt ? activeCornerPt.x < 0.5 : false;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-center justify-center p-6 select-none overflow-hidden"
    >
      {stageDims.w > 0 && (
        <div
          className="relative shadow-md border border-slate-300 bg-white"
          style={{ width: stageDims.w, height: stageDims.h }}
        >
          <canvas ref={displayCanvasRef} className="block w-full h-full" />

          <svg
            width={stageDims.w}
            height={stageDims.h}
            viewBox={`0 0 ${stageDims.w} ${stageDims.h}`}
            className="absolute inset-0 overflow-visible touch-none"
          >
            <path d={maskPath} fill="rgba(15, 23, 42, 0.45)" fillRule="evenodd" />

            <polygon
              points={pxPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#2563eb"
              strokeWidth={2}
              strokeLinejoin="round"
            />

            {/* Edge midpoint handles */}
            {midPoints.map((m, idx) => (
              <g key={`edge-${idx}`}>
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={14}
                  fill="transparent"
                  className="cursor-move"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const startPt = toNormalizedPoint(e.clientX, e.clientY);
                    setDragTarget({
                      type: 'edge',
                      indexA: m.indexA,
                      indexB: m.indexB,
                      startPt,
                      initialQuad: corners.map((p) => ({ ...p })) as Quad,
                    });
                  }}
                />
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={4.5}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth={2}
                  className="pointer-events-none"
                />
              </g>
            ))}

            {/* 4 Corner handles */}
            {pxPoints.map((p, idx) => {
              const isDraggingThis =
                dragTarget?.type === 'corner' && dragTarget.index === idx;
              return (
                <g key={`corner-${idx}`}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={22}
                    fill="transparent"
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragTarget({ type: 'corner', index: idx });
                      setActiveCornerPt(corners[idx]);
                    }}
                  />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isDraggingThis ? 10 : 8}
                    fill="#ffffff"
                    stroke="#1d4ed8"
                    strokeWidth={3}
                    className="pointer-events-none transition-all duration-100"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {activeCornerPt && (
        <div
          className={`absolute top-5 ${
            loupeOnRight ? 'right-5' : 'left-5'
          } pointer-events-none rounded-full border-2 border-blue-700 shadow-lg overflow-hidden bg-slate-900`}
        >
          <canvas ref={loupeCanvasRef} className="w-[124px] h-[124px] block" />
        </div>
      )}
    </div>
  );
};
