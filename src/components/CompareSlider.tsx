import React, { useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { DocumentPage } from '../types/scanner';
import { loadImage, renderScannedPage } from '../utils/scanner';

interface CompareSliderProps {
  page: DocumentPage;
  scannedUrl: string | null;
}

export const CompareSlider: React.FC<CompareSliderProps> = ({ page, scannedUrl }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [rawCroppedUrl, setRawCroppedUrl] = useState<string | null>(null);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);

  // Render an un-filtered perspective crop for true apples-to-apples comparison
  useEffect(() => {
    let cancelled = false;
    loadImage(page.originalUrl).then((img) => {
      if (cancelled) return;
      const { canvas } = renderScannedPage(
        img,
        {
          corners: page.corners,
          rotation: page.rotation,
          filter: 'original',
          adjustments: { contrast: 0, brightness: 0, sharpness: 0, thresholdBias: 0 },
        },
        1200
      );
      setRawCroppedUrl(canvas.toDataURL('image/jpeg', 0.9));
    });
    return () => {
      cancelled = true;
    };
  }, [page.originalUrl, page.corners, page.rotation]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: PointerEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const pct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      setSplitPercent(pct);
    };
    const handleUp = () => setIsDragging(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isDragging]);

  if (!scannedUrl || !rawCroppedUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center text-sm text-slate-500">
        正在生成对比视图...
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center p-6 select-none overflow-hidden">
      <div
        ref={stageRef}
        className="relative max-w-full max-h-full shadow-md border border-slate-300 bg-white overflow-hidden touch-none"
        onPointerDown={(e) => {
          if (!stageRef.current) return;
          const rect = stageRef.current.getBoundingClientRect();
          const pct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
          setSplitPercent(pct);
          setIsDragging(true);
        }}
      >
        <img
          src={scannedUrl}
          alt="扫描增强效果"
          referrerPolicy="no-referrer"
          className="block max-h-[calc(100vh-220px)] w-auto object-contain pointer-events-none"
        />

        <div
          className="absolute inset-0 overflow-hidden pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
        >
          <img
            src={rawCroppedUrl}
            alt="纠偏原图"
            referrerPolicy="no-referrer"
            className="block w-full h-full object-contain"
          />
        </div>

        <div
          className="absolute inset-y-0 w-0.5 bg-blue-700 pointer-events-none"
          style={{ left: `${splitPercent}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white border-2 border-blue-700 shadow flex items-center justify-center text-blue-700">
            <MoveHorizontal className="w-4 h-4" />
          </div>
        </div>

        <div className="absolute bottom-3 left-3 bg-slate-900/75 text-white text-[11px] font-medium px-2 py-1 rounded pointer-events-none">
          原图纠偏
        </div>
        <div className="absolute bottom-3 right-3 bg-blue-700/85 text-white text-[11px] font-medium px-2 py-1 rounded pointer-events-none">
          扫描增强
        </div>
      </div>
    </div>
  );
};
