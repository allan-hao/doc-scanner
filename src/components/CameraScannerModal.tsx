import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flashlight,
  RefreshCw,
  ScanLine,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_ADJUSTMENTS, FULL_QUAD, Quad, ScanFilterMode } from '../types/scanner';
import {
  detectDocumentCornersFromCanvas,
  loadImage,
  renderScannedPage,
} from '../utils/scanner';

export interface CapturedCameraPage {
  id: string;
  name: string;
  originalUrl: string;
  width: number;
  height: number;
  fileSize: number;
  corners: Quad;
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
  filter: ScanFilterMode;
}

interface CameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmShots: (shots: CapturedCameraPage[]) => void;
  onFallbackNativeCamera: (files: FileList) => void;
}

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
  isOpen,
  onClose,
  onConfirmShots,
  onFallbackNativeCamera,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const nativeInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [autoDetectEnabled, setAutoDetectEnabled] = useState(true);
  const [liveQuad, setLiveQuad] = useState<Quad>(FULL_QUAD);
  const [hasDetectedEdge, setHasDetectedEdge] = useState(false);
  const [videoBox, setVideoBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [shutterFlash, setShutterFlash] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [shots, setShots] = useState<CapturedCameraPage[]>([]);

  const smoothedQuadRef = useRef<Quad>(FULL_QUAD);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopStream();
      setCameraState('starting');
      setErrorMsg('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setErrorMsg('当前浏览器环境不支持网页实时取景，请使用下方系统相机拍照。');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
          },
        });

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps.torch));
        }

        setCameraState('ready');
      } catch (err) {
        const errName = err instanceof Error ? err.name : 'UnknownError';
        const msg =
          errName === 'NotAllowedError' || errName === 'SecurityError'
            ? `未授予摄像头访问权限（${errName}），请在浏览器设置中允许相机权限。`
            : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
              ? `没有找到可用的摄像头设备（${errName}）。`
              : errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError'
                ? `摄像头不支持请求的画面参数（${errName}）。`
                : `无法打开摄像头（${errName}），建议换用系统浏览器重试。`;
        setErrorMsg(msg);
        setCameraState('error');
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }
    startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, startCamera, stopStream]);

  // Measure rendered video bounds for accurate SVG quad overlay
  useEffect(() => {
    if (!isOpen) return;
    const updateBox = () => {
      const video = videoRef.current;
      if (!video) return;
      const rect = video.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setVideoBox({ w: rect.width, h: rect.height });
      }
    };
    updateBox();
    const ro = new ResizeObserver(updateBox);
    if (videoRef.current) ro.observe(videoRef.current);
    return () => ro.disconnect();
  }, [isOpen, cameraState]);

  // Real-time document quad detection loop (~8 fps)
  useEffect(() => {
    if (!isOpen || cameraState !== 'ready' || !autoDetectEnabled) {
      setHasDetectedEdge(false);
      return;
    }

    let rafId = 0;
    let lastRun = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastRun < 120) return;
      lastRun = now;

      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      if (!analysisCanvasRef.current) {
        analysisCanvasRef.current = document.createElement('canvas');
      }
      const canvas = analysisCanvasRef.current;
      const scale = 240 / Math.max(video.videoWidth, video.videoHeight);
      const w = Math.max(40, Math.round(video.videoWidth * scale));
      const h = Math.max(40, Math.round(video.videoHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, w, h);

      const detected = detectDocumentCornersFromCanvas(canvas);
      const isFull =
        detected[0].x < 0.01 &&
        detected[0].y < 0.01 &&
        detected[2].x > 0.99 &&
        detected[2].y > 0.99;

      setHasDetectedEdge(!isFull);

      // Exponential smoothing to keep live overlay steady
      const alpha = 0.35;
      const prev = smoothedQuadRef.current;
      const next: Quad = [0, 1, 2, 3].map((i) => ({
        x: prev[i].x + (detected[i].x - prev[i].x) * alpha,
        y: prev[i].y + (detected[i].y - prev[i].y) * alpha,
      })) as Quad;

      smoothedQuadRef.current = next;
      setLiveQuad(next);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, cameraState, autoDetectEnabled]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleCaptureFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || isCapturing) return;

    setIsCapturing(true);
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 140);

    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = vw;
      rawCanvas.height = vh;
      const ctx = rawCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, vw, vh);

      // Save lossless PNG frame from live camera sensor before enhancement
      const rawBlob = await new Promise<Blob>((resolve, reject) => {
        rawCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('拍照帧读取失败'))),
          'image/png'
        );
      });
      const originalUrl = URL.createObjectURL(rawBlob);
      const img = await loadImage(originalUrl);

      const cornersToUse: Quad =
        autoDetectEnabled && hasDetectedEdge
          ? (smoothedQuadRef.current.map((p) => ({ ...p })) as Quad)
          : (FULL_QUAD.map((p) => ({ ...p })) as Quad);

      const { canvas: scannedCanvas, width, height } = renderScannedPage(
        img,
        {
          corners: cornersToUse,
          rotation: 0,
          filter: 'pencil',
          adjustments: { ...DEFAULT_ADJUSTMENTS },
        },
        2000
      );

      const shotNum = shots.length + 1;
      const newShot: CapturedCameraPage = {
        id: `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: `拍照扫描-${String(shotNum).padStart(2, '0')}.png`,
        originalUrl,
        width: vw,
        height: vh,
        fileSize: rawBlob.size,
        corners: cornersToUse,
        previewUrl: scannedCanvas.toDataURL('image/jpeg', 0.94),
        previewWidth: width,
        previewHeight: height,
        filter: 'pencil',
      };

      setShots((prev) => [...prev, newShot]);
    } finally {
      setIsCapturing(false);
    }
  }, [autoDetectEnabled, hasDetectedEdge, isCapturing, shots.length]);

  // Support Spacebar shutter shortcut
  useEffect(() => {
    if (!isOpen || cameraState !== 'ready') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleCaptureFrame();
      } else if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, cameraState, handleCaptureFrame, onClose]);

  const handleRemoveShot = (id: string) => {
    setShots((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.originalUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  const handleCancelAndClose = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.originalUrl));
    setShots([]);
    onClose();
  };

  const handleFinish = () => {
    if (shots.length === 0) return;
    const confirmed = [...shots];
    setShots([]);
    onConfirmShots(confirmed);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col text-white">
      <input
        ref={nativeInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFallbackNativeCamera(e.target.files);
            handleCancelAndClose();
          }
          e.target.value = '';
        }}
      />

      {/* Top Camera HUD */}
      <div className="h-14 shrink-0 px-4 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleCancelAndClose}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          关闭相机
        </button>

        <div className="text-xs text-slate-300 truncate text-center">
          {cameraState === 'ready'
            ? hasDetectedEdge
              ? '已锁定文稿边缘 · 按快门立即扫描增强'
              : '请将试卷平铺入框，保持光线充足'
            : '拍照扫描模式'}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              title="补光灯"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                torchOn
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Flashlight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAutoDetectEnabled((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              autoDetectEnabled
                ? 'bg-blue-700 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            自动找边
          </button>
          <button
            type="button"
            onClick={() =>
              setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
            }
            title="切换前后摄像头"
            className="p-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden">
        {cameraState === 'error' ? (
          <div className="max-w-md mx-auto p-6 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300 mb-4">
              <Camera className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-white mb-2">无法启动实时取景</p>
            <p className="text-xs text-slate-400 leading-relaxed mb-6">{errorMsg}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => nativeInputRef.current?.click()}
                className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4" />
                调用系统相机拍照
              </button>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                重试连接摄像头
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-center max-w-full max-h-full">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="max-w-full max-h-[calc(100vh-200px)] object-contain block"
            />

            {/* Live Detected Document Quad Overlay */}
            {cameraState === 'ready' &&
              autoDetectEnabled &&
              hasDetectedEdge &&
              videoBox.w > 0 && (
                <svg
                  width={videoBox.w}
                  height={videoBox.h}
                  viewBox={`0 0 ${videoBox.w} ${videoBox.h}`}
                  className="absolute inset-0 pointer-events-none"
                >
                  <polygon
                    points={liveQuad
                      .map((p) => `${p.x * videoBox.w},${p.y * videoBox.h}`)
                      .join(' ')}
                    fill="rgba(37, 99, 235, 0.14)"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                  />
                </svg>
              )}

            {shutterFlash && (
              <div className="absolute inset-0 bg-white/80 pointer-events-none" />
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls & Burst Strip */}
      <div className="shrink-0 bg-slate-950 border-t border-slate-800 px-4 py-3">
        {shots.length > 0 && (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-3 mb-2 border-b border-slate-800">
            {shots.map((shot, idx) => (
              <div
                key={shot.id}
                className="relative w-14 h-18 rounded border border-slate-700 bg-slate-900 overflow-hidden shrink-0 group"
              >
                <img
                  src={shot.previewUrl}
                  alt={shot.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-0.5 left-0.5 bg-slate-950/80 text-[10px] font-mono px-1 rounded text-white tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveShot(shot.id)}
                  title="删除这一页"
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded bg-slate-950/80 text-slate-300 hover:text-red-400 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 max-w-2xl mx-auto">
          <button
            type="button"
            onClick={() => nativeInputRef.current?.click()}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-3.5 h-3.5" />
            系统相机
          </button>

          <button
            type="button"
            disabled={cameraState !== 'ready' || isCapturing}
            onClick={handleCaptureFrame}
            aria-label="拍照扫描"
            className="w-16 h-16 rounded-full border-4 border-white bg-blue-600 hover:bg-blue-500 active:scale-95 transition-transform flex items-center justify-center disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            <Camera className="w-6 h-6 text-white" />
          </button>

          <button
            type="button"
            disabled={shots.length === 0}
            onClick={handleFinish}
            className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            {shots.length > 0 ? `完成导入 (${shots.length} 页)` : '完成导入'}
          </button>
        </div>
      </div>
    </div>
  );
};
