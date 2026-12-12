import { DocumentPage, Point, Quad, ScanAdjustments, ScanFilterMode } from '../types/scanner';

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imageCache.delete(src);
      reject(err);
    };
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

export function clearImageCache(src: string): void {
  imageCache.delete(src);
}

export function rotateQuadCW(quad: Quad): Quad {
  const rot = (p: Point): Point => ({
    x: clamp01(1 - p.y),
    y: clamp01(p.x),
  });
  return [rot(quad[3]), rot(quad[0]), rot(quad[1]), rot(quad[2])];
}

export function rotateQuadCCW(quad: Quad): Quad {
  const rot = (p: Point): Point => ({
    x: clamp01(p.y),
    y: clamp01(1 - p.x),
  });
  return [rot(quad[1]), rot(quad[2]), rot(quad[3]), rot(quad[0])];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function getRotatedDimensions(
  width: number,
  height: number,
  rotation: 0 | 90 | 180 | 270
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

export function getRotatedCanvas(
  img: HTMLImageElement,
  rotation: 0 | 90 | 180 | 270,
  maxDim?: number
): HTMLCanvasElement {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const rotDims = getRotatedDimensions(naturalW, naturalH, rotation);

  let scale = 1;
  if (maxDim && Math.max(rotDims.width, rotDims.height) > maxDim) {
    scale = maxDim / Math.max(rotDims.width, rotDims.height);
  }

  const outW = Math.max(1, Math.round(rotDims.width * scale));
  const outH = Math.max(1, Math.round(rotDims.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotation * Math.PI) / 180);

  const drawW = rotation === 90 || rotation === 270 ? outH : outW;
  const drawH = rotation === 90 || rotation === 270 ? outW : outH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  return canvas;
}

/**
 * Heuristic automatic document corner detector on a compact analysis canvas.
 */
export function detectDocumentCornersFromCanvas(analysisCanvas: HTMLCanvasElement): Quad {
  const w = analysisCanvas.width;
  const h = analysisCanvas.height;
  const ctx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || w < 20 || h < 20) {
    return [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  const n = w * h;
  const lum = new Float32Array(n);
  const sat = new Float32Array(n);

  let borderLumSum = 0;
  let borderCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      lum[idx] = l;
      sat[idx] = maxC > 0 ? (maxC - minC) / maxC : 0;

      if (x < 4 || x >= w - 4 || y < 4 || y >= h - 4) {
        borderLumSum += l;
        borderCount++;
      }
    }
  }

  const borderAvg = borderCount > 0 ? borderLumSum / borderCount : 128;

  let centerLumSum = 0;
  let centerCount = 0;
  for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++) {
    for (let x = Math.floor(w * 0.25); x < Math.floor(w * 0.75); x++) {
      centerLumSum += lum[y * w + x];
      centerCount++;
    }
  }
  const centerAvg = centerCount > 0 ? centerLumSum / centerCount : 128;

  if (centerAvg - borderAvg > 28) {
    const threshold = borderAvg + (centerAvg - borderAvg) * 0.45;
    const mask = new Uint8Array(n);

    for (let i = 0; i < n; i++) {
      if (lum[i] > threshold && sat[i] < 0.45) {
        mask[i] = 1;
      }
    }

    const clean = new Uint8Array(n);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (!mask[idx]) continue;
        const neighbors =
          mask[idx - 1] +
          mask[idx + 1] +
          mask[idx - w] +
          mask[idx + w] +
          mask[idx - w - 1] +
          mask[idx - w + 1] +
          mask[idx + w - 1] +
          mask[idx + w + 1];
        if (neighbors >= 5) clean[idx] = 1;
      }
    }

    // Collect edge points from the middle 90% of scanlines, then fit each edge
    // with a robust least-squares line and intersect them to obtain corners.
    const topPts: Point[] = [];
    const bottomPts: Point[] = [];
    const leftPts: Point[] = [];
    const rightPts: Point[] = [];
    const xFrom = Math.max(1, Math.floor(w * 0.06));
    const xTo = Math.min(w - 2, Math.ceil(w * 0.94));
    const yFrom = Math.max(1, Math.floor(h * 0.06));
    const yTo = Math.min(h - 2, Math.ceil(h * 0.94));

    for (let x = xFrom; x <= xTo; x++) {
      for (let y = 0; y < h; y++) {
        if (clean[y * w + x]) {
          topPts.push({ x, y });
          break;
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        if (clean[y * w + x]) {
          bottomPts.push({ x, y });
          break;
        }
      }
    }
    for (let y = yFrom; y <= yTo; y++) {
      for (let x = 0; x < w; x++) {
        if (clean[y * w + x]) {
          leftPts.push({ x, y });
          break;
        }
      }
      for (let x = w - 1; x >= 0; x--) {
        if (clean[y * w + x]) {
          rightPts.push({ x, y });
          break;
        }
      }
    }

    const fallback: Quad = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    if (
      topPts.length < 10 ||
      bottomPts.length < 10 ||
      leftPts.length < 10 ||
      rightPts.length < 10
    ) {
      return fallback;
    }

    type EdgeLine = { a: number; b: number };
    // RANSAC: sample pairs of points, keep the line with the largest inlier set,
    // then refine with least squares. Robust to corners and skewed scanlines,
    // which otherwise drag a plain least-squares fit off the true edge.
    const fitEdgeLine = (pts: Point[], vertical: boolean): EdgeLine | null => {
      const tol = Math.max(2.5, Math.min(w, h) * 0.035);
      const cnt = pts.length;
      if (cnt < 4) return null;
      let bestA = 0;
      let bestB = 0;
      let bestInliers = 0;
      const iterations = Math.min(40, cnt * 2);
      for (let iter = 0; iter < iterations; iter++) {
        const i1 = (Math.random() * cnt) | 0;
        let i2 = (Math.random() * cnt) | 0;
        if (i2 === i1) i2 = (i2 + 1) % cnt;
        const p1 = pts[i1];
        const p2 = pts[i2];
        const x1 = vertical ? p1.y : p1.x;
        const y1 = vertical ? p1.x : p1.y;
        const x2 = vertical ? p2.y : p2.x;
        const y2 = vertical ? p2.x : p2.y;
        if (Math.abs(x2 - x1) < 2) continue;
        const a = (y2 - y1) / (x2 - x1);
        const b = y1 - a * x1;
        let inliers = 0;
        for (const p of pts) {
          const px = vertical ? p.y : p.x;
          const py = vertical ? p.x : p.y;
          if (Math.abs(py - (a * px + b)) <= tol) inliers++;
        }
        if (inliers > bestInliers) {
          bestInliers = inliers;
          bestA = a;
          bestB = b;
        }
      }
      if (bestInliers < Math.max(6, cnt * 0.2)) return null;
      const inlierPts: Point[] = [];
      let sx = 0;
      let sy = 0;
      for (const p of pts) {
        const px = vertical ? p.y : p.x;
        const py = vertical ? p.x : p.y;
        if (Math.abs(py - (bestA * px + bestB)) <= tol) {
          inlierPts.push(p);
          sx += px;
          sy += py;
        }
      }
      const n = inlierPts.length;
      if (n < 4) return { a: bestA, b: bestB };
      const mx = sx / n;
      const my = sy / n;
      let num = 0;
      let den = 0;
      for (const p of inlierPts) {
        const px = vertical ? p.y : p.x;
        const py = vertical ? p.x : p.y;
        num += (px - mx) * (py - my);
        den += (px - mx) * (px - mx);
      }
      if (den < 1e-6) return { a: bestA, b: bestB };
      const a = num / den;
      return { a, b: my - a * mx };
    };

    const top = fitEdgeLine(topPts, false);
    const bottom = fitEdgeLine(bottomPts, false);
    const left = fitEdgeLine(leftPts, true);
    const right = fitEdgeLine(rightPts, true);
    if (!top || !bottom || !left || !right) return fallback;

    const intersect = (v: EdgeLine, hz: EdgeLine): Point => {
      const denom = 1 - v.a * hz.a;
      if (Math.abs(denom) < 1e-5) return { x: w / 2, y: h / 2 };
      const x = (v.a * hz.b + v.b) / denom;
      return { x, y: hz.a * x + hz.b };
    };

    const quad: Quad = [
      intersect(left, top),
      intersect(right, top),
      intersect(right, bottom),
      intersect(left, bottom),
    ].map((p) => ({ x: clamp01(p.x / w), y: clamp01(p.y / h) })) as Quad;

    let count = 0;
    for (let i = 0; i < n; i++) if (clean[i]) count++;
    const area = polygonArea(quad);
    if (count > n * 0.12 && area > 0.18 && area < 0.96) {
      return quad;
    }
  }

  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
}

export function detectDocumentCorners(
  img: HTMLImageElement,
  rotation: 0 | 90 | 180 | 270
): Quad {
  const analysisCanvas = getRotatedCanvas(img, rotation, 260);
  return detectDocumentCornersFromCanvas(analysisCanvas);
}

function polygonArea(pts: Point[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

function computeHomography(dst: Point[], src: Point[]): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const dx = dst[i].x;
    const dy = dst[i].y;
    const sx = src[i].x;
    const sy = src[i].y;

    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);

    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }

    if (maxRow !== col) {
      [A[col], A[maxRow]] = [A[maxRow], A[col]];
      [b[col], b[maxRow]] = [b[maxRow], b[col]];
    }

    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-10) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  const h = new Array<number>(9).fill(0);
  h[8] = 1;
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * h[j];
    }
    h[i] = Math.abs(A[i][i]) > 1e-10 ? sum / A[i][i] : 0;
  }

  return h;
}

function estimateOutputSize(
  quad: Quad,
  srcW: number,
  srcH: number,
  maxDim: number
): { outW: number; outH: number } {
  const tl = { x: quad[0].x * srcW, y: quad[0].y * srcH };
  const tr = { x: quad[1].x * srcW, y: quad[1].y * srcH };
  const br = { x: quad[2].x * srcW, y: quad[2].y * srcH };
  const bl = { x: quad[3].x * srcW, y: quad[3].y * srcH };

  const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

  const widthTop = dist(tl, tr);
  const widthBottom = dist(bl, br);
  const heightLeft = dist(tl, bl);
  const heightRight = dist(tr, br);

  let outW = Math.max(120, Math.round((widthTop + widthBottom) / 2));
  let outH = Math.max(120, Math.round((heightLeft + heightRight) / 2));

  if (Math.max(outW, outH) > maxDim) {
    const ratio = maxDim / Math.max(outW, outH);
    outW = Math.max(120, Math.round(outW * ratio));
    outH = Math.max(120, Math.round(outH * ratio));
  }

  return { outW, outH };
}

/**
 * Estimates smooth local paper-white illumination B(x,y) ignoring dark ink/pencil/diagrams.
 * Finer grid + compact 3x3 morphological closing tracks folds/hand shadows without smudging text.
 */
function estimatePaperBackground(lum: Float32Array, w: number, h: number): Float32Array {
  const gw = Math.max(20, Math.min(96, Math.round(w / 16)));
  const gh = Math.max(20, Math.min(96, Math.round(h / 16)));
  const blockW = w / gw;
  const blockH = h / gh;

  let grid = new Float32Array(gw * gh);
  const samples = new Float32Array(64);

  for (let by = 0; by < gh; by++) {
    const y0 = Math.floor(by * blockH);
    const y1 = Math.min(h - 1, Math.floor((by + 1) * blockH));
    const yStep = Math.max(1, Math.floor((y1 - y0 + 1) / 6));

    for (let bx = 0; bx < gw; bx++) {
      const x0 = Math.floor(bx * blockW);
      const x1 = Math.min(w - 1, Math.floor((bx + 1) * blockW));
      const xStep = Math.max(1, Math.floor((x1 - x0 + 1) / 6));

      let count = 0;
      for (let y = y0; y <= y1 && count < 64; y += yStep) {
        const rowOff = y * w;
        for (let x = x0; x <= x1 && count < 64; x += xStep) {
          samples[count++] = lum[rowOff + x];
        }
      }

      if (count === 0) {
        grid[by * gw + bx] = 240;
      } else {
        const sub = samples.subarray(0, count);
        sub.sort();
        const pIdx = Math.min(count - 1, Math.floor(count * 0.88));
        grid[by * gw + bx] = Math.max(45, sub[pIdx]);
      }
    }
  }

  // 3x3 morphological dilation bridges solid black diagrams/lines while preserving local shadow contours
  const dilated = new Float32Array(gw * gh);
  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw; bx++) {
      let maxVal = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = Math.max(0, Math.min(gh - 1, by + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(gw - 1, bx + dx));
          const v = grid[ny * gw + nx];
          if (v > maxVal) maxVal = v;
        }
      }
      dilated[by * gw + bx] = maxVal;
    }
  }
  grid = dilated;

  // 2 passes of 3x3 smooth filter
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(gw * gh);
    for (let by = 0; by < gh; by++) {
      for (let bx = 0; bx < gw; bx++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = Math.max(0, Math.min(gh - 1, by + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const nx = Math.max(0, Math.min(gw - 1, bx + dx));
            sum += grid[ny * gw + nx];
            cnt++;
          }
        }
        next[by * gw + bx] = sum / cnt;
      }
    }
    grid = next;
  }

  const bg = new Float32Array(w * h);
  const scaleX = gw / w;
  const scaleY = gh / h;

  for (let y = 0; y < h; y++) {
    const gy = Math.max(0, Math.min(gh - 1.0001, (y + 0.5) * scaleY - 0.5));
    const y0 = gy | 0;
    const y1 = Math.min(gh - 1, y0 + 1);
    const fy = gy - y0;
    const fy1 = 1 - fy;
    const row0 = y0 * gw;
    const row1 = y1 * gw;
    const outRow = y * w;

    for (let x = 0; x < w; x++) {
      const gx = Math.max(0, Math.min(gw - 1.0001, (x + 0.5) * scaleX - 0.5));
      const x0 = gx | 0;
      const x1 = Math.min(gw - 1, x0 + 1);
      const fx = gx - x0;

      const top = grid[row0 + x0] * (1 - fx) + grid[row0 + x1] * fx;
      const bot = grid[row1 + x0] * (1 - fx) + grid[row1 + x1] * fx;
      bg[outRow + x] = top * fy1 + bot * fy;
    }
  }

  return bg;
}

/**
 * Smooth noise-gated ink curve: suppresses <5% paper texture/JPEG grain to pure white
 * while lifting 12%–60% pencil strokes cleanly without gray smudging.
 */
function boostInkDensity(d: number, inkGamma: number): number {
  if (d <= 0.015) return 0;
  // Soft toe suppresses paper noise near whitePoint instead of blowing it up with fractional power
  const toe = d < 0.08 ? (d / 0.08) * (d / 0.08) * 0.08 : d;
  return Math.pow(toe, inkGamma);
}

function applyUnsharpMask(data: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (amount <= 0) return;
  const strength = (amount / 100) * 1.35;
  const copy = new Uint8ClampedArray(data);

  // 3x3 weighted Gaussian blur (center 4, edge 2, corner 1) gives a much
  // stronger, more natural high-pass than the old 4-neighbour cross.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      if (copy[idx] > 250 && copy[idx + 1] > 250 && copy[idx + 2] > 250) continue;

      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const blur =
          (center * 4 +
            (copy[idx - 4 + c] + copy[idx + 4 + c] + copy[idx - w * 4 + c] + copy[idx + w * 4 + c]) * 2 +
            (copy[idx - w * 4 - 4 + c] +
              copy[idx - w * 4 + 4 + c] +
              copy[idx + w * 4 - 4 + c] +
              copy[idx + w * 4 + 4 + c])) /
          16;
        data[idx + c] = clamp255(center + (center - blur) * strength);
      }
    }
  }
}

function applyDocumentFilter(
  imageData: ImageData,
  filter: ScanFilterMode,
  adjustments: ScanAdjustments
): void {
  const { width: w, height: h, data } = imageData;
  const n = w * h;

  if (filter === 'original') {
    const contrastFactor =
      (259 * (adjustments.contrast * 1.3 + 255)) /
      (255 * (259 - adjustments.contrast * 1.3));
    const brightOffset = adjustments.brightness * 1.6;
    if (adjustments.contrast !== 0 || adjustments.brightness !== 0) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clamp255(contrastFactor * (data[i] - 128) + 128 + brightOffset);
        data[i + 1] = clamp255(contrastFactor * (data[i + 1] - 128) + 128 + brightOffset);
        data[i + 2] = clamp255(contrastFactor * (data[i + 2] - 128) + 128 + brightOffset);
      }
    }
    if (adjustments.sharpness > 0) {
      applyUnsharpMask(data, w, h, adjustments.sharpness * 0.6);
    }
    return;
  }

  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    lum[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
  }

  const paperBg = estimatePaperBackground(lum, w, h);

  const whitePoint = Math.max(0.72, Math.min(0.96, 0.89 - adjustments.brightness * 0.0024));
  const blackPoint = 0.10;
  const range = Math.max(0.25, whitePoint - blackPoint);
  const inkGamma = Math.max(0.36, Math.min(1.25, 0.78 - adjustments.contrast * 0.0065));

  // 'pencil' — 作业扫描：压平纸张底色，但保留所有深浅笔迹（含浅铅笔），不做二值化/阈值切断
  if (filter === 'pencil') {
    const whiteTarget = Math.max(0.84, Math.min(1.06, 0.98 - adjustments.brightness * 0.0022));
    const strokeGamma = Math.max(0.7, Math.min(1.6, 1 + adjustments.contrast * 0.006));
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const bg = Math.max(45, paperBg[i]);
      const ratio = clamp01(lum[i] / bg / whiteTarget);
      const out = clamp255(255 * Math.pow(ratio, strokeGamma));
      data[p] = out;
      data[p + 1] = out;
      data[p + 2] = out;
    }
    if (adjustments.sharpness > 0) {
      applyUnsharpMask(data, w, h, adjustments.sharpness * 0.8);
    }
    return;
  }

  if (filter === 'bw') {
    const bwWhite = Math.max(
      0.70,
      Math.min(0.95, whitePoint - adjustments.thresholdBias * 0.0025)
    );
    const bwBlack = Math.min(bwWhite - 0.15, 0.44 + adjustments.thresholdBias * 0.003);
    const bwRange = Math.max(0.15, bwWhite - bwBlack);
    const bwGamma = Math.max(0.34, inkGamma * 0.75);

    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const bg = Math.max(45, paperBg[i]);
      const norm = lum[i] / bg;

      let out: number;
      if (norm >= bwWhite) {
        out = 255;
      } else if (norm <= bwBlack) {
        out = 0;
      } else {
        const inkDensity = (bwWhite - norm) / bwRange;
        const boosted = boostInkDensity(inkDensity, bwGamma);
        out = clamp255((1 - boosted) * 255);
      }

      data[p] = out;
      data[p + 1] = out;
      data[p + 2] = out;
    }

    if (adjustments.sharpness > 0) {
      applyUnsharpMask(data, w, h, adjustments.sharpness * 0.85);
    }
    return;
  }

  if (filter === 'grayscale') {
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const bg = Math.max(45, paperBg[i]);
      const norm = lum[i] / bg;

      let out: number;
      if (norm >= whitePoint) {
        out = 255;
      } else if (norm <= blackPoint) {
        out = 0;
      } else {
        const inkDensity = (whitePoint - norm) / range;
        const boosted = boostInkDensity(inkDensity, inkGamma);
        out = clamp255((1 - boosted) * 255);
      }

      data[p] = out;
      data[p + 1] = out;
      data[p + 2] = out;
    }

    if (adjustments.sharpness > 0) {
      applyUnsharpMask(data, w, h, adjustments.sharpness);
    }
    return;
  }

  // 'magic' — Color Document Scan
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const bg = Math.max(45, paperBg[i]);

    const normLum = lum[i] / bg;
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    const effectiveNorm = sat > 0.16 ? Math.min(normLum, (minC / bg) * 0.7 + normLum * 0.3) : normLum;

    if (effectiveNorm >= whitePoint) {
      data[p] = 255;
      data[p + 1] = 255;
      data[p + 2] = 255;
    } else {
      const inkDensity = clamp01((whitePoint - effectiveNorm) / range);
      const boostedDensity = boostInkDensity(inkDensity, inkGamma);
      const targetLum = (1 - boostedDensity) * 255;

      if (sat < 0.14 || lum[i] < 8) {
        const val = clamp255(targetLum);
        data[p] = val;
        data[p + 1] = val;
        data[p + 2] = val;
      } else {
        const ratio = targetLum / Math.max(1, lum[i]);
        const nr = clamp255(r * ratio);
        const ng = clamp255(g * ratio);
        const nb = clamp255(b * ratio);
        const avg = (nr + ng + nb) / 3;
        data[p] = clamp255(avg + (nr - avg) * 1.18);
        data[p + 1] = clamp255(avg + (ng - avg) * 1.18);
        data[p + 2] = clamp255(avg + (nb - avg) * 1.18);
      }
    }
  }

  if (adjustments.sharpness > 0) {
    applyUnsharpMask(data, w, h, adjustments.sharpness * 1.3);
  }
}

export function renderScannedPage(
  img: HTMLImageElement,
  page: Pick<DocumentPage, 'corners' | 'rotation' | 'filter' | 'adjustments'>,
  maxOutputDim = 2000
): { canvas: HTMLCanvasElement; width: number; height: number } {
  // 从更高分辨率的源图采样，透视变换才有足够细节，避免输出发虚
  const srcCanvas = getRotatedCanvas(img, page.rotation, Math.max(maxOutputDim, 3600));
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });

  const { outW, outH } = estimateOutputSize(page.corners, srcW, srcH, maxOutputDim);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

  if (!srcCtx || !outCtx) {
    return { canvas: outCanvas, width: outW, height: outH };
  }

  const isFullFrame =
    Math.abs(page.corners[0].x) < 0.002 &&
    Math.abs(page.corners[0].y) < 0.002 &&
    Math.abs(page.corners[1].x - 1) < 0.002 &&
    Math.abs(page.corners[1].y) < 0.002 &&
    Math.abs(page.corners[2].x - 1) < 0.002 &&
    Math.abs(page.corners[2].y - 1) < 0.002 &&
    Math.abs(page.corners[3].x) < 0.002 &&
    Math.abs(page.corners[3].y - 1) < 0.002;

  let dstImg: ImageData;

  if (isFullFrame) {
    // Fast crisp browser resampling when no perspective crop is needed (e.g. PDF pages or tightly framed sheets)
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
    dstImg = outCtx.getImageData(0, 0, outW, outH);
  } else {
    const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
    dstImg = outCtx.createImageData(outW, outH);
    const dstData = dstImg.data;

    const srcPts: Point[] = page.corners.map((p) => ({
      x: p.x * (srcW - 1),
      y: p.y * (srcH - 1),
    }));

    const dstPts: Point[] = [
      { x: 0, y: 0 },
      { x: outW - 1, y: 0 },
      { x: outW - 1, y: outH - 1 },
      { x: 0, y: outH - 1 },
    ];

    const H = computeHomography(dstPts, srcPts);
    const h0 = H[0],
      h1 = H[1],
      h2 = H[2],
      h3 = H[3],
      h4 = H[4],
      h5 = H[5],
      h6 = H[6],
      h7 = H[7];

    const maxX = srcW - 1;
    const maxY = srcH - 1;

    for (let y = 0; y < outH; y++) {
      const h1y_h2 = h1 * y + h2;
      const h4y_h5 = h4 * y + h5;
      const h7y_1 = h7 * y + 1;
      let dstIdx = y * outW * 4;

      for (let x = 0; x < outW; x++) {
        const denom = h6 * x + h7y_1;
        const sx = (h0 * x + h1y_h2) / denom;
        const sy = (h3 * x + h4y_h5) / denom;

        if (sx >= 0 && sx <= maxX && sy >= 0 && sy <= maxY) {
          const x0 = sx | 0;
          const y0 = sy | 0;
          const fx = sx - x0;
          const fy = sy - y0;

          // Catmull-Rom 双三次插值：保留文字边缘，远好于双线性的 4 点混合
          const fx2 = fx * fx;
          const fx3 = fx2 * fx;
          const wx0 = -0.5 * fx + fx2 - 0.5 * fx3;
          const wx1 = 1 - 2.5 * fx2 + 1.5 * fx3;
          const wx2 = 0.5 * fx + 2 * fx2 - 1.5 * fx3;
          const wx3 = -0.5 * fx2 + 0.5 * fx3;
          const fy2 = fy * fy;
          const fy3 = fy2 * fy;
          const wy0 = -0.5 * fy + fy2 - 0.5 * fy3;
          const wy1 = 1 - 2.5 * fy2 + 1.5 * fy3;
          const wy2 = 0.5 * fy + 2 * fy2 - 1.5 * fy3;
          const wy3 = -0.5 * fy2 + 0.5 * fy3;

          const xa = x0 > 0 ? x0 - 1 : 0;
          const xb = x0;
          const xc = x0 + 1 < srcW ? x0 + 1 : maxX;
          const xd = x0 + 2 < srcW ? x0 + 2 : maxX;
          const ya = y0 > 0 ? y0 - 1 : 0;
          const yb = y0;
          const yc = y0 + 1 < srcH ? y0 + 1 : maxY;
          const yd = y0 + 2 < srcH ? y0 + 2 : maxY;

          const r0 = ya * srcW;
          const r1 = yb * srcW;
          const r2 = yc * srcW;
          const r3 = yd * srcW;

          for (let c = 0; c < 3; c++) {
            const row0 =
              srcData[(r0 + xa) * 4 + c] * wx0 +
              srcData[(r0 + xb) * 4 + c] * wx1 +
              srcData[(r0 + xc) * 4 + c] * wx2 +
              srcData[(r0 + xd) * 4 + c] * wx3;
            const row1 =
              srcData[(r1 + xa) * 4 + c] * wx0 +
              srcData[(r1 + xb) * 4 + c] * wx1 +
              srcData[(r1 + xc) * 4 + c] * wx2 +
              srcData[(r1 + xd) * 4 + c] * wx3;
            const row2 =
              srcData[(r2 + xa) * 4 + c] * wx0 +
              srcData[(r2 + xb) * 4 + c] * wx1 +
              srcData[(r2 + xc) * 4 + c] * wx2 +
              srcData[(r2 + xd) * 4 + c] * wx3;
            const row3 =
              srcData[(r3 + xa) * 4 + c] * wx0 +
              srcData[(r3 + xb) * 4 + c] * wx1 +
              srcData[(r3 + xc) * 4 + c] * wx2 +
              srcData[(r3 + xd) * 4 + c] * wx3;

            dstData[dstIdx + c] = row0 * wy0 + row1 * wy1 + row2 * wy2 + row3 * wy3;
          }
          dstData[dstIdx + 3] = 255;
        } else {
          dstData[dstIdx] = 255;
          dstData[dstIdx + 1] = 255;
          dstData[dstIdx + 2] = 255;
          dstData[dstIdx + 3] = 255;
        }
        dstIdx += 4;
      }
    }
  }

  applyDocumentFilter(dstImg, page.filter, page.adjustments);
  outCtx.putImageData(dstImg, 0, 0);

  return { canvas: outCanvas, width: outW, height: outH };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
