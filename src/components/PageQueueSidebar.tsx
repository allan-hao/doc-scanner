import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Camera, Plus, Trash2, Upload } from 'lucide-react';
import { DocumentPage, ScanFilterMode } from '../types/scanner';

interface PageQueueSidebarProps {
  pages: DocumentPage[];
  activePageId: string | null;
  onSelectPage: (id: string) => void;
  onFilesAdded: (files: FileList | File[]) => void;
  onOpenCamera: () => void;
  onTriggerUpload: () => void;
  onMovePage: (id: string, direction: 'up' | 'down') => void;
  onDeletePage: (id: string) => void;
}

const FILTER_LABELS: Record<ScanFilterMode, string> = {
  pencil: '作业扫描',
  magic: '高清文档',
  bw: '黑白扫描',
  grayscale: '灰度打印',
  original: '原图色彩',
};

export const PageQueueSidebar: React.FC<PageQueueSidebarProps> = ({
  pages,
  activePageId,
  onSelectPage,
  onFilesAdded,
  onOpenCamera,
  onTriggerUpload,
  onMovePage,
  onDeletePage,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(e.dataTransfer.files);
    }
  };

  return (
    <aside className="w-full lg:w-[276px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col max-h-[260px] lg:max-h-none">
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">文稿队列</h2>
          <span className="text-xs text-slate-500 tabular-nums">共 {pages.length} 页</span>
        </div>

        <button
          type="button"
          onClick={onTriggerUpload}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`w-full rounded-lg border border-dashed px-3 py-3 text-left transition-colors cursor-pointer flex items-center gap-3 ${
            isDragOver
              ? 'border-blue-600 bg-blue-50/70 text-blue-800'
              : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/70 text-slate-700'
          }`}
        >
          <span className="w-8 h-8 rounded-md bg-white border border-slate-200 flex items-center justify-center shrink-0 text-blue-700">
            {isDragOver ? <Upload className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-900 truncate">
              拖放或点击添加文件
            </span>
            <span className="block text-[11px] text-slate-500 truncate mt-0.5">
              支持 JPG / PNG / WebP / PDF
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCamera}
          className="mt-2 w-full rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-2 text-xs font-semibold text-blue-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Camera className="w-3.5 h-3.5" />
          直接拍照扫描（支持连拍）
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {pages.length === 0 ? (
          <div className="py-10 px-3 text-center">
            <p className="text-xs text-slate-500 leading-relaxed">
              队列暂无文稿。拖放图片到任意区域即可开始扫描。
            </p>
          </div>
        ) : (
          pages.map((page, index) => {
            const isActive = page.id === activePageId;
            const thumbSrc = page.previewUrl || page.originalUrl;
            const dimText =
              page.previewWidth && page.previewHeight
                ? `${page.previewWidth}×${page.previewHeight}`
                : `${page.width}×${page.height}`;

            return (
              <div
                key={page.id}
                onClick={() => onSelectPage(page.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPage(page.id);
                  }
                }}
                className={`group rounded-lg border p-2.5 transition-colors cursor-pointer flex items-center gap-3 ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="w-12 h-16 rounded border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={thumbSrc}
                    alt={page.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-xs font-medium text-slate-900 truncate">
                      {page.name}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                    <span className="tabular-nums font-mono">{dimText}</span>
                    <span aria-hidden="true">·</span>
                    <span>{FILTER_LABELS[page.filter]}</span>
                  </div>

                  <div className="mt-2 flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      title="上移"
                      disabled={index === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(page.id, 'up');
                      }}
                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="下移"
                      disabled={index === pages.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMovePage(page.id, 'down');
                      }}
                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="删除此页"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePage(page.id);
                      }}
                      className="ml-auto p-1 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
