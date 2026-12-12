import React from 'react';

interface TopBarProps {
  hasPages: boolean;
  pageCount: number;
  isExporting: boolean;
  onOpenCamera: () => void;
  onTriggerUpload: () => void;
  onLoadSample: () => void;
  onApplyToAll: () => void;
  onClearAll: () => void;
  onExportPdf: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  hasPages,
  pageCount,
  isExporting,
  onOpenCamera,
  onTriggerUpload,
  onLoadSample,
  onApplyToAll,
  onClearAll,
  onExportPdf,
}) => {
  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8">
      <a
        href="#top"
        onClick={(e) => e.preventDefault()}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
      >
        墨迹扫描
      </a>

      <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
        <button
          type="button"
          onClick={onOpenCamera}
          className="text-blue-700 hover:text-blue-800 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          拍照扫描
        </button>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          上传文件
        </button>
        <button
          type="button"
          onClick={onLoadSample}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          加载示例
        </button>
        <button
          type="button"
          onClick={onApplyToAll}
          disabled={!hasPages || pageCount < 2}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
        >
          滤镜应用全部
        </button>
        <button
          type="button"
          onClick={onClearAll}
          disabled={!hasPages}
          className="hover:text-red-600 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
        >
          清空队列
        </button>
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onExportPdf}
          disabled={!hasPages || isExporting}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 active:bg-blue-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {isExporting ? '正在生成...' : hasPages ? `导出 PDF (${pageCount})` : '导出 PDF'}
        </button>
      </div>
    </header>
  );
};
