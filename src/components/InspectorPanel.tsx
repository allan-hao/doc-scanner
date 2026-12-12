import React from 'react';
import { Archive, Download, FileDown, Images, RotateCcw } from 'lucide-react';
import {
  DEFAULT_ADJUSTMENTS,
  DocumentPage,
  ExportSettings,
  ScanAdjustments,
  ScanFilterMode,
} from '../types/scanner';

interface InspectorPanelProps {
  activePage: DocumentPage | null;
  pageCount: number;
  activeIndex: number;
  exportSettings: ExportSettings;
  exportProgress: string | null;
  onChangeFilter: (filter: ScanFilterMode) => void;
  onChangeAdjustments: (next: ScanAdjustments) => void;
  onApplyToAll: () => void;
  onChangeExportSettings: (next: ExportSettings) => void;
  onExportPdf: () => void;
  onExportZip: () => void;
  onExportIndividualImages: () => void;
  onExportCurrentImage: () => void;
}

const FILTER_OPTIONS: { id: ScanFilterMode; label: string; desc: string }[] = [
  { id: 'pencil', label: '作业扫描', desc: '保留铅笔字，自动去灰，题面清楚不变' },
  { id: 'magic', label: '高清文档', desc: '去阴影提亮，保留印章笔迹色彩' },
  { id: 'bw', label: '黑白扫描', desc: '自适应二值化，适合纯文本打印' },
  { id: 'grayscale', label: '灰度打印', desc: '均匀灰阶底色，省墨清晰' },
  { id: 'original', label: '原图色彩', desc: '仅透视拉直与基础曝光微调' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activePage,
  pageCount,
  activeIndex,
  exportSettings,
  exportProgress,
  onChangeFilter,
  onChangeAdjustments,
  onApplyToAll,
  onChangeExportSettings,
  onExportPdf,
  onExportZip,
  onExportIndividualImages,
  onExportCurrentImage,
}) => {
  const isBusy = exportProgress !== null;

  return (
    <aside className="w-full lg:w-[316px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col overflow-y-auto">
      {/* Scan Enhancement Section */}
      <div className="p-5 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">扫描模式与画质</h2>
          {activePage && (
            <button
              type="button"
              onClick={() => onChangeAdjustments({ ...DEFAULT_ADJUSTMENTS })}
              className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              重置参数
            </button>
          )}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={!activePage}
            onClick={() => onChangeFilter('pencil')}
            className={`w-full px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              activePage?.filter === 'pencil'
                ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
            }`}
          >
            <span className="block text-sm font-semibold">作业扫描（推荐）</span>
            <span className="block text-xs mt-0.5 opacity-70">保留铅笔字，自动去灰，题面清楚不变</span>
          </button>
          <details className="text-xs text-slate-500">
            <summary className="cursor-pointer py-1 select-none hover:text-slate-900">
              更多模式（黑白 / 灰度 / 原图 / 高清）
            </summary>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {FILTER_OPTIONS.filter((opt) => opt.id !== 'pencil').map((opt) => {
                const selected = activePage?.filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!activePage}
                    onClick={() => onChangeFilter(opt.id)}
                    className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      selected
                        ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-semibold whitespace-nowrap">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </details>
        </div>

        {/* Sliders */}
        <div className="mt-5 space-y-4">
          <SliderRow
            label="铅笔 / 墨迹加深"
            value={activePage?.adjustments.contrast ?? DEFAULT_ADJUSTMENTS.contrast}
            min={-30}
            max={60}
            disabled={!activePage}
            onChange={(val) =>
              activePage &&
              onChangeAdjustments({ ...activePage.adjustments, contrast: val })
            }
          />
          {activePage?.filter !== 'pencil' && (
            <SliderRow
              label="底色漂白去阴影"
              value={activePage?.adjustments.brightness ?? DEFAULT_ADJUSTMENTS.brightness}
              min={-35}
              max={40}
              disabled={!activePage}
              onChange={(val) =>
                activePage &&
                onChangeAdjustments({ ...activePage.adjustments, brightness: val })
              }
            />
          )}
          {activePage?.filter === 'bw' ? (
            <SliderRow
              label="浅色笔迹保留"
              value={activePage.adjustments.thresholdBias}
              min={-25}
              max={25}
              disabled={!activePage}
              onChange={(val) =>
                onChangeAdjustments({ ...activePage.adjustments, thresholdBias: val })
              }
            />
          ) : (
            <SliderRow
              label="文字边缘锐化"
              value={activePage?.adjustments.sharpness ?? DEFAULT_ADJUSTMENTS.sharpness}
              min={0}
              max={100}
              disabled={!activePage}
              onChange={(val) =>
                activePage &&
                onChangeAdjustments({ ...activePage.adjustments, sharpness: val })
              }
            />
          )}
        </div>

        {pageCount > 1 && activePage && (
          <button
            type="button"
            onClick={onApplyToAll}
            className="mt-4 w-full py-2 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            将当前模式与参数应用至全部 {pageCount} 页
          </button>
        )}
      </div>

      {/* Export Section */}
      <div className="p-5 space-y-5 flex-1">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">导出与下载</h2>

          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            输出文件名前缀
          </label>
          <input
            type="text"
            value={exportSettings.filenamePrefix}
            onChange={(e) =>
              onChangeExportSettings({
                ...exportSettings,
                filenamePrefix: e.target.value,
              })
            }
            placeholder="扫描文稿"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-blue-700"
          />
        </div>

        {/* PDF Export */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">PDF 文档导出</span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {pageCount} 页合并
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] text-slate-500 mb-1">纸张尺寸</span>
              <select
                value={exportSettings.pdfPageSize}
                onChange={(e) =>
                  onChangeExportSettings({
                    ...exportSettings,
                    pdfPageSize: e.target.value as ExportSettings['pdfPageSize'],
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-700"
              >
                <option value="a4">A4 标准</option>
                <option value="fit">自适应原图</option>
                <option value="letter">Letter</option>
              </select>
            </div>
            <div>
              <span className="block text-[11px] text-slate-500 mb-1">页边距</span>
              <select
                value={exportSettings.pdfMargin}
                onChange={(e) =>
                  onChangeExportSettings({
                    ...exportSettings,
                    pdfMargin: e.target.value as ExportSettings['pdfMargin'],
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-700"
              >
                <option value="standard">标准白边</option>
                <option value="none">无边距铺满</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={pageCount === 0 || isBusy}
            onClick={onExportPdf}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            {exportProgress ?? `下载 PDF 文档 (${pageCount} 页)`}
          </button>
        </div>

        {/* Multi-Image Export */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">多图片文件下载</span>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
              {(['png', 'jpeg'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    onChangeExportSettings({ ...exportSettings, imageFormat: fmt })
                  }
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer uppercase ${
                    exportSettings.imageFormat === fmt
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={pageCount === 0 || isBusy}
              onClick={onExportZip}
              className="w-full py-2 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Archive className="w-4 h-4 text-slate-700" />
              打包下载全部图片 (.zip)
            </button>

            <button
              type="button"
              disabled={pageCount === 0 || isBusy}
              onClick={onExportIndividualImages}
              className="w-full py-2 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Images className="w-4 h-4 text-slate-600" />
              逐张下载全部图片 ({pageCount} 个文件)
            </button>

            {activePage && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onExportCurrentImage}
                className="w-full py-2 px-4 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                仅下载当前第 {activeIndex + 1} 页
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}) => (
  <div>
    <div className="flex items-center justify-between mb-1">
      <span className="text-xs font-medium text-slate-700">{label}</span>
      <span className="font-mono text-xs text-slate-500 tabular-nums">
        {value > 0 && min < 0 ? `+${value}` : value}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-blue-700 h-1.5 bg-slate-200 rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
    />
  </div>
);
