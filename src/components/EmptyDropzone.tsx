import React, { useState } from 'react';
import { Camera, FileImage, FileText, Upload } from 'lucide-react';

interface EmptyDropzoneProps {
  onFilesAdded: (files: FileList | File[]) => void;
  onOpenCamera: () => void;
  onTriggerUpload: () => void;
  onLoadSample: () => void;
}

export const EmptyDropzone: React.FC<EmptyDropzoneProps> = ({
  onFilesAdded,
  onOpenCamera,
  onTriggerUpload,
  onLoadSample,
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
    <div className="w-full h-full flex items-center justify-center p-8">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`w-full max-w-2xl rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          isDragOver
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-white'
        }`}
      >
        <div className="mx-auto w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-blue-700 mb-5">
          <Upload className="w-6 h-6" />
        </div>

        <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
          拖放图片或 PDF，立即扫描为高清文稿
        </h1>
        <p className="mt-3 text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
          支持一次拖入多张图片、PDF 文档（或按 Ctrl+V 粘贴图片），自动完成四点透视纠偏、阴影消除与黑白锐化，可导出多页 PDF 或批量下载图片。
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenCamera}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            直接拍照扫描
          </button>

          <button
            type="button"
            onClick={onTriggerUpload}
            className="px-5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileImage className="w-4 h-4" />
            选择图片或 PDF
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            加载示例文稿（2 页）
          </button>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
          <span>支持 JPG · PNG · WebP · PDF</span>
          <span aria-hidden="true">·</span>
          <span>本地浏览器安全处理</span>
          <span aria-hidden="true">·</span>
          <span>支持多页 PDF 与 ZIP 打包</span>
        </div>
      </div>
    </div>
  );
};
