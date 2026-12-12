import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { DocumentPage, ExportSettings } from '../types/scanner';
import { loadImage, renderScannedPage } from './scanner';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('无法生成图片文件'));
      },
      mimeType,
      quality
    );
  });
}

function padIndex(index: number, total: number): string {
  const digits = Math.max(2, String(total).length);
  return String(index + 1).padStart(digits, '0');
}

export async function exportPagesToPdf(
  pages: DocumentPage[],
  settings: ExportSettings,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (pages.length === 0) return;

  let pdf: jsPDF | null = null;
  const marginMm = settings.pdfMargin === 'standard' ? 10 : 0;

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const page = pages[i];
    const img = await loadImage(page.originalUrl);
    const { canvas, width, height } = renderScannedPage(img, page, 2200);
    const imgData = canvas.toDataURL('image/jpeg', 0.92);

    if (settings.pdfPageSize === 'fit') {
      // Convert pixels to mm at 150 DPI
      const pxToMm = 25.4 / 150;
      const pageW = Math.max(40, width * pxToMm + marginMm * 2);
      const pageH = Math.max(40, height * pxToMm + marginMm * 2);
      const orientation = pageW > pageH ? 'landscape' : 'portrait';

      if (!pdf) {
        pdf = new jsPDF({ orientation, unit: 'mm', format: [pageW, pageH] });
      } else {
        pdf.addPage([pageW, pageH], orientation);
      }

      pdf.addImage(imgData, 'JPEG', marginMm, marginMm, pageW - marginMm * 2, pageH - marginMm * 2);
    } else {
      const format = settings.pdfPageSize === 'letter' ? 'letter' : 'a4';
      const orientation = width > height * 1.1 ? 'landscape' : 'portrait';

      if (!pdf) {
        pdf = new jsPDF({ orientation, unit: 'mm', format });
      } else {
        pdf.addPage(format, orientation);
      }

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const availW = pageW - marginMm * 2;
      const availH = pageH - marginMm * 2;

      const scale = Math.min(availW / width, availH / height);
      const drawW = width * scale;
      const drawH = height * scale;
      const offsetX = marginMm + (availW - drawW) / 2;
      const offsetY = marginMm + (availH - drawH) / 2;

      pdf.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH);
    }
  }

  if (pdf) {
    const safeName = (settings.filenamePrefix.trim() || '扫描文稿') + '.pdf';
    pdf.save(safeName);
  }
}

export async function exportPagesToZip(
  pages: DocumentPage[],
  settings: ExportSettings,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (pages.length === 0) return;

  const zip = new JSZip();
  const ext = settings.imageFormat === 'png' ? 'png' : 'jpg';
  const mimeType = settings.imageFormat === 'png' ? 'image/png' : 'image/jpeg';
  const prefix = settings.filenamePrefix.trim() || '扫描文稿';

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const page = pages[i];
    const img = await loadImage(page.originalUrl);
    const { canvas } = renderScannedPage(img, page, 2200);
    const blob = await canvasToBlob(canvas, mimeType, settings.jpegQuality);
    const fileName = `${prefix}-${padIndex(i, pages.length)}.${ext}`;
    zip.file(fileName, blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `${prefix}.zip`);
}

export async function exportPagesIndividually(
  pages: DocumentPage[],
  settings: ExportSettings,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (pages.length === 0) return;

  const ext = settings.imageFormat === 'png' ? 'png' : 'jpg';
  const mimeType = settings.imageFormat === 'png' ? 'image/png' : 'image/jpeg';
  const prefix = settings.filenamePrefix.trim() || '扫描文稿';

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    const page = pages[i];
    const img = await loadImage(page.originalUrl);
    const { canvas } = renderScannedPage(img, page, 2200);
    const blob = await canvasToBlob(canvas, mimeType, settings.jpegQuality);
    const fileName = `${prefix}-${padIndex(i, pages.length)}.${ext}`;
    triggerDownload(blob, fileName);

    if (i < pages.length - 1) {
      await new Promise((r) => setTimeout(r, 180));
    }
  }
}

export async function exportSinglePageImage(
  page: DocumentPage,
  index: number,
  total: number,
  settings: ExportSettings
): Promise<void> {
  const ext = settings.imageFormat === 'png' ? 'png' : 'jpg';
  const mimeType = settings.imageFormat === 'png' ? 'image/png' : 'image/jpeg';
  const prefix = settings.filenamePrefix.trim() || '扫描文稿';

  const img = await loadImage(page.originalUrl);
  const { canvas } = renderScannedPage(img, page, 2200);
  const blob = await canvasToBlob(canvas, mimeType, settings.jpegQuality);
  triggerDownload(blob, `${prefix}-${padIndex(index, total)}.${ext}`);
}
