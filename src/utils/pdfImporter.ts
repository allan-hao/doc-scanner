import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ExtractedPdfPage {
  name: string;
  objectUrl: string;
  width: number;
  height: number;
  fileSize: number;
}

export async function extractPdfPages(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<ExtractedPdfPage[]> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const total = pdf.numPages;
  const baseName = file.name.replace(/\.pdf$/i, '') || 'PDF文稿';
  const results: ExtractedPdfPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= total; pageNum++) {
      onProgress?.(pageNum, total);
      const page = await pdf.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });

      // Render at high print clarity (~2000px longest side) while preventing OOM on huge sheets
      const maxDim = Math.max(baseViewport.width, baseViewport.height);
      const scale = Math.min(2.4, Math.max(1.2, 2000 / Math.max(1, maxDim)));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({
        canvas,
        viewport,
      }).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('PDF 页面转换图片失败'))),
          'image/png'
        );
      });

      const objectUrl = URL.createObjectURL(blob);
      const paddedPage = String(pageNum).padStart(Math.max(2, String(total).length), '0');
      results.push({
        name: total > 1 ? `${baseName}-P${paddedPage}.png` : `${baseName}.png`,
        objectUrl,
        width: canvas.width,
        height: canvas.height,
        fileSize: blob.size,
      });

      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  return results;
}
