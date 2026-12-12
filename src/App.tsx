import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Columns2,
  Crop,
  Eye,
  Maximize2,
  RotateCcw,
  RotateCw,
  ScanLine,
  Upload,
} from 'lucide-react';
import { CameraScannerModal, CapturedCameraPage } from './components/CameraScannerModal';
import { CompareSlider } from './components/CompareSlider';
import { CropStage } from './components/CropStage';
import { EmptyDropzone } from './components/EmptyDropzone';
import { InspectorPanel } from './components/InspectorPanel';
import { PageQueueSidebar } from './components/PageQueueSidebar';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_ADJUSTMENTS,
  DocumentPage,
  ExportSettings,
  FULL_QUAD,
  Quad,
  ScanAdjustments,
  ScanFilterMode,
  WorkspaceViewMode,
} from './types/scanner';
import {
  exportPagesIndividually,
  exportPagesToPdf,
  exportPagesToZip,
  exportSinglePageImage,
} from './utils/exporter';
import { extractPdfPages } from './utils/pdfImporter';
import { generateSampleDocuments } from './utils/sampleDocs';
import {
  clearImageCache,
  detectDocumentCorners,
  formatBytes,
  loadImage,
  renderScannedPage,
  rotateQuadCCW,
  rotateQuadCW,
} from './utils/scanner';

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pages, setPages] = useState<DocumentPage[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('preview');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    filenamePrefix: '扫描文稿',
    pdfPageSize: 'a4',
    pdfMargin: 'standard',
    imageFormat: 'png',
    jpegQuality: 0.92,
  });

  const activeIndex = useMemo(
    () => pages.findIndex((p) => p.id === activePageId),
    [pages, activePageId]
  );
  const activePage = activeIndex >= 0 ? pages[activeIndex] : null;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  // Process newly uploaded image and PDF files
  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(
        (f) =>
          f.type.startsWith('image/') ||
          f.type === 'application/pdf' ||
          f.name.toLowerCase().endsWith('.pdf')
      );
      if (files.length === 0) {
        showNotice('请选择或拖入图片（JPG、PNG、WebP）或 PDF 文件');
        return;
      }

      const newPages: DocumentPage[] = [];
      let hasPdfError = false;

      for (const file of files) {
        const isPdf =
          file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

        if (isPdf) {
          try {
            setImportProgress(`正在读取 ${file.name}...`);
            const extracted = await extractPdfPages(file, (cur, total) => {
              setImportProgress(`正在解析 PDF (${cur}/${total} 页)...`);
            });

            for (const pdfPage of extracted) {
              const img = await loadImage(pdfPage.objectUrl);
              const initialFilter: ScanFilterMode = 'pencil';
              const initialAdj = { ...DEFAULT_ADJUSTMENTS };
              const fullCorners = FULL_QUAD.map((p) => ({ ...p })) as Quad;
              const { canvas, width, height } = renderScannedPage(
                img,
                {
                  corners: fullCorners,
                  rotation: 0,
                  filter: initialFilter,
                  adjustments: initialAdj,
                },
                1650
              );

              newPages.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                name: pdfPage.name,
                originalUrl: pdfPage.objectUrl,
                width: pdfPage.width,
                height: pdfPage.height,
                fileSize: pdfPage.fileSize,
                rotation: 0,
                corners: fullCorners,
                filter: initialFilter,
                adjustments: initialAdj,
                previewUrl: canvas.toDataURL('image/jpeg', 0.9),
                previewWidth: width,
                previewHeight: height,
              });
            }
          } catch {
            hasPdfError = true;
          }
          continue;
        }

        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await loadImage(objectUrl);
          const detected = detectDocumentCorners(img, 0);
          const initialFilter: ScanFilterMode = 'pencil';
          const initialAdj = { ...DEFAULT_ADJUSTMENTS };
          const { canvas, width, height } = renderScannedPage(
            img,
            {
              corners: detected,
              rotation: 0,
              filter: initialFilter,
              adjustments: initialAdj,
            },
            1300
          );

          newPages.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            originalUrl: objectUrl,
            width: img.naturalWidth,
            height: img.naturalHeight,
            fileSize: file.size,
            rotation: 0,
            corners: detected,
            filter: initialFilter,
            adjustments: initialAdj,
            previewUrl: canvas.toDataURL('image/jpeg', 0.9),
            previewWidth: width,
            previewHeight: height,
          });
        } catch {
          URL.revokeObjectURL(objectUrl);
        }
      }

      setImportProgress(null);

      if (newPages.length > 0) {
        setPages((prev) => [...prev, ...newPages]);
        setActivePageId((prevActive) => prevActive ?? newPages[0].id);
        setViewMode('preview');
        showNotice(`已导入并扫描 ${newPages.length} 页文稿`);
      } else if (hasPdfError) {
        showNotice('PDF 解析失败，请确认文件未加密或未损坏');
      }
    },
    [showNotice]
  );

  // Load built-in realistic skewed samples
  const handleLoadSample = useCallback(async () => {
    const samples = generateSampleDocuments();
    const created: DocumentPage[] = [];

    for (const sample of samples) {
      const img = await loadImage(sample.dataUrl);
      const { canvas, width, height } = renderScannedPage(
        img,
        {
          corners: sample.suggestedCorners,
          rotation: 0,
          filter: 'pencil',
          adjustments: { ...DEFAULT_ADJUSTMENTS },
        },
        1300
      );

      created.push({
        id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: sample.name,
        originalUrl: sample.dataUrl,
        width: sample.width,
        height: sample.height,
        fileSize: sample.fileSize,
        rotation: 0,
        corners: sample.suggestedCorners,
        filter: 'pencil',
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        previewUrl: canvas.toDataURL('image/jpeg', 0.9),
        previewWidth: width,
        previewHeight: height,
      });
    }

    setPages((prev) => [...prev, ...created]);
    setActivePageId(created[0].id);
    setViewMode('preview');
    showNotice('已加载 2 页示例文稿，可切换「透视裁切」微调边角');
  }, [showNotice]);

  const handleCameraConfirm = useCallback(
    (shots: CapturedCameraPage[]) => {
      if (shots.length === 0) return;
      const converted: DocumentPage[] = shots.map((s) => ({
        id: s.id,
        name: s.name,
        originalUrl: s.originalUrl,
        width: s.width,
        height: s.height,
        fileSize: s.fileSize,
        rotation: 0,
        corners: s.corners,
        filter: s.filter,
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        previewUrl: s.previewUrl,
        previewWidth: s.previewWidth,
        previewHeight: s.previewHeight,
      }));
      setPages((prev) => [...prev, ...converted]);
      setActivePageId(converted[0].id);
      setViewMode('preview');
      setIsCameraOpen(false);
      showNotice(`已完成拍照并扫描 ${converted.length} 页文稿`);
    },
    [showNotice]
  );

  // Global window drag-and-drop + clipboard paste
  useEffect(() => {
    let dragCounter = 0;

    const onDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        dragCounter++;
        setGlobalDragActive(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    };
    const onDragLeave = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        dragCounter--;
        if (dragCounter <= 0) {
          dragCounter = 0;
          setGlobalDragActive(false);
        }
      }
    };
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        dragCounter = 0;
        setGlobalDragActive(false);
        handleFilesAdded(e.dataTransfer.files);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        handleFilesAdded(pastedFiles);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [handleFilesAdded]);

  // Re-render preview whenever active page's crop/filter/rotation/adjustments change
  const activeSignature = activePage
    ? JSON.stringify({
        id: activePage.id,
        r: activePage.rotation,
        c: activePage.corners,
        f: activePage.filter,
        a: activePage.adjustments,
      })
    : '';

  useEffect(() => {
    if (!activePage) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const img = await loadImage(activePage.originalUrl);
        if (cancelled) return;
        const { canvas, width, height } = renderScannedPage(img, activePage, 1650);
        if (cancelled) return;
        const previewUrl = canvas.toDataURL('image/jpeg', 0.94);
        setPages((prev) =>
          prev.map((p) =>
            p.id === activePage.id
              ? { ...p, previewUrl, previewWidth: width, previewHeight: height }
              : p
          )
        );
      } catch {
        // Ignore transient decode error
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSignature]);

  const updateActivePage = useCallback(
    (updater: (page: DocumentPage) => DocumentPage) => {
      if (!activePageId) return;
      setPages((prev) => prev.map((p) => (p.id === activePageId ? updater(p) : p)));
    },
    [activePageId]
  );

  const handleRotate = (dir: 'cw' | 'ccw') => {
    updateActivePage((page) => {
      const nextRot =
        dir === 'cw'
          ? (((page.rotation + 90) % 360) as 0 | 90 | 180 | 270)
          : (((page.rotation + 270) % 360) as 0 | 90 | 180 | 270);
      const nextCorners =
        dir === 'cw' ? rotateQuadCW(page.corners) : rotateQuadCCW(page.corners);
      return { ...page, rotation: nextRot, corners: nextCorners };
    });
  };

  const handleAutoDetectCorners = async () => {
    if (!activePage) return;
    const img = await loadImage(activePage.originalUrl);
    const detected = detectDocumentCorners(img, activePage.rotation);
    updateActivePage((page) => ({ ...page, corners: detected }));
    showNotice('已重新识别文档边缘四角');
  };

  const handleResetFullFrame = () => {
    updateActivePage((page) => ({
      ...page,
      corners: FULL_QUAD.map((p) => ({ ...p })) as Quad,
    }));
  };

  const handleApplyToAll = async () => {
    if (!activePage || pages.length < 2) return;
    const targetFilter = activePage.filter;
    const targetAdj = { ...activePage.adjustments };

    const updatedPages = await Promise.all(
      pages.map(async (p) => {
        const nextPage = {
          ...p,
          filter: targetFilter,
          adjustments: { ...targetAdj },
        };
        const img = await loadImage(nextPage.originalUrl);
        const { canvas, width, height } = renderScannedPage(img, nextPage, 1650);
        return {
          ...nextPage,
          previewUrl: canvas.toDataURL('image/jpeg', 0.94),
          previewWidth: width,
          previewHeight: height,
        };
      })
    );

    setPages(updatedPages);
    showNotice(`已将当前扫描模式应用到全部 ${updatedPages.length} 页`);
  };

  const handleMovePage = (id: string, direction: 'up' | 'down') => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const handleDeletePage = (id: string) => {
    setPages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target && target.originalUrl.startsWith('blob:')) {
        clearImageCache(target.originalUrl);
        URL.revokeObjectURL(target.originalUrl);
      }
      const next = prev.filter((p) => p.id !== id);
      if (activePageId === id) {
        setActivePageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    pages.forEach((p) => {
      if (p.originalUrl.startsWith('blob:')) {
        clearImageCache(p.originalUrl);
        URL.revokeObjectURL(p.originalUrl);
      }
    });
    setPages([]);
    setActivePageId(null);
  };

  const handleExportPdf = async () => {
    if (pages.length === 0) return;
    try {
      setExportProgress(`正在生成 PDF (0/${pages.length})`);
      await exportPagesToPdf(pages, exportSettings, (cur, total) => {
        setExportProgress(`正在生成 PDF (${cur}/${total})`);
      });
      showNotice(`已成功导出 ${pages.length} 页 PDF 文档`);
    } catch {
      showNotice('PDF 导出失败，请检查图片后重试');
    } finally {
      setExportProgress(null);
    }
  };

  const handleExportZip = async () => {
    if (pages.length === 0) return;
    try {
      setExportProgress(`正在打包图片 (0/${pages.length})`);
      await exportPagesToZip(pages, exportSettings, (cur, total) => {
        setExportProgress(`正在打包图片 (${cur}/${total})`);
      });
      showNotice(`已打包下载 ${pages.length} 张扫描图片 (.zip)`);
    } catch {
      showNotice('ZIP 打包失败，请重试');
    } finally {
      setExportProgress(null);
    }
  };

  const handleExportIndividualImages = async () => {
    if (pages.length === 0) return;
    try {
      setExportProgress(`正在下载图片 (0/${pages.length})`);
      await exportPagesIndividually(pages, exportSettings, (cur, total) => {
        setExportProgress(`正在下载图片 (${cur}/${total})`);
      });
      showNotice(`已触发下载 ${pages.length} 张扫描图片`);
    } catch {
      showNotice('批量下载失败，请尝试打包下载 ZIP');
    } finally {
      setExportProgress(null);
    }
  };

  const handleExportCurrentImage = async () => {
    if (!activePage || activeIndex < 0) return;
    try {
      setExportProgress('正在导出当前页...');
      await exportSinglePageImage(activePage, activeIndex, pages.length, exportSettings);
      showNotice(`已下载第 ${activeIndex + 1} 页图片`);
    } catch {
      showNotice('当前页导出失败');
    } finally {
      setExportProgress(null);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-hidden lg:overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesAdded(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <TopBar
        hasPages={pages.length > 0}
        pageCount={pages.length}
        isExporting={exportProgress !== null}
        onOpenCamera={() => setIsCameraOpen(true)}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onLoadSample={handleLoadSample}
        onApplyToAll={handleApplyToAll}
        onClearAll={handleClearAll}
        onExportPdf={handleExportPdf}
      />

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <PageQueueSidebar
          pages={pages}
          activePageId={activePageId}
          onSelectPage={setActivePageId}
          onFilesAdded={handleFilesAdded}
          onOpenCamera={() => setIsCameraOpen(true)}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onMovePage={handleMovePage}
          onDeletePage={handleDeletePage}
        />

        {/* Center Viewport */}
        <main className="flex-1 flex flex-col min-w-0 min-h-[460px] lg:min-h-0 drafting-grid relative">
          {activePage ? (
            <>
              {/* Workspace Toolbar */}
              <div className="h-12 shrink-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 flex items-center justify-between gap-4 overflow-x-auto">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'preview'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    扫描效果
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('crop')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'crop'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                    透视裁切
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compare')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'compare'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    前后对比
                  </button>
                </div>

                <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 min-w-0">
                  <span className="truncate max-w-[180px] font-medium text-slate-700">
                    {activePage.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {activePage.previewWidth ?? activePage.width} ×{' '}
                    {activePage.previewHeight ?? activePage.height} px
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatBytes(activePage.fileSize)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {viewMode === 'crop' && (
                    <>
                      <button
                        type="button"
                        onClick={handleAutoDetectCorners}
                        className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        自动找边
                      </button>
                      <button
                        type="button"
                        onClick={handleResetFullFrame}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        全图范围
                      </button>
                      <span className="h-4 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
                    </>
                  )}
                  <button
                    type="button"
                    title="逆时针旋转 90°"
                    onClick={() => handleRotate('ccw')}
                    className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="顺时针旋转 90°"
                    onClick={() => handleRotate('cw')}
                    className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Active Stage */}
              <div className="flex-1 min-h-0 relative flex items-center justify-center">
                {viewMode === 'crop' ? (
                  <CropStage
                    originalUrl={activePage.originalUrl}
                    rotation={activePage.rotation}
                    corners={activePage.corners}
                    onChangeCorners={(nextCorners) =>
                      updateActivePage((p) => ({ ...p, corners: nextCorners }))
                    }
                  />
                ) : viewMode === 'compare' ? (
                  <CompareSlider
                    page={activePage}
                    scannedUrl={activePage.previewUrl ?? null}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-6 overflow-hidden">
                    {activePage.previewUrl ? (
                      <img
                        src={activePage.previewUrl}
                        alt={`${activePage.name} 扫描预览`}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain shadow-md border border-slate-300 bg-white"
                      />
                    ) : (
                      <div className="text-sm text-slate-500">正在处理扫描结果...</div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <EmptyDropzone
              onFilesAdded={handleFilesAdded}
              onOpenCamera={() => setIsCameraOpen(true)}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onLoadSample={handleLoadSample}
            />
          )}
        </main>

        <InspectorPanel
          activePage={activePage}
          pageCount={pages.length}
          activeIndex={activeIndex}
          exportSettings={exportSettings}
          exportProgress={exportProgress}
          onChangeFilter={(filter: ScanFilterMode) =>
            updateActivePage((p) => ({ ...p, filter }))
          }
          onChangeAdjustments={(adjustments: ScanAdjustments) =>
            updateActivePage((p) => ({ ...p, adjustments }))
          }
          onApplyToAll={handleApplyToAll}
          onChangeExportSettings={setExportSettings}
          onExportPdf={handleExportPdf}
          onExportZip={handleExportZip}
          onExportIndividualImages={handleExportIndividualImages}
          onExportCurrentImage={handleExportCurrentImage}
        />
      </div>

      {/* Global Drag Overlay */}
      {globalDragActive && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white border-2 border-dashed border-blue-600 rounded-xl px-10 py-8 text-center shadow-xl">
            <div className="mx-auto w-12 h-12 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold text-slate-900">松开鼠标即可批量导入文稿</p>
            <p className="mt-1 text-xs text-slate-500">支持同时拖入多张图片或 PDF 文件</p>
          </div>
        </div>
      )}

      {/* PDF Import Progress Overlay */}
      {importProgress && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center shadow-xl">
            <p className="text-sm font-semibold text-slate-900">{importProgress}</p>
            <p className="mt-1 text-xs text-slate-500">正在逐页渲染为高清扫描文档</p>
          </div>
        </div>
      )}

      {/* Subtle Action Feedback Toast */}
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <CameraScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onConfirmShots={handleCameraConfirm}
        onFallbackNativeCamera={(files) => handleFilesAdded(files)}
      />
    </div>
  );
}
