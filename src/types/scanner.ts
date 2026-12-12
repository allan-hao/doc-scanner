export interface Point {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

// [topLeft, topRight, bottomRight, bottomLeft]
export type Quad = [Point, Point, Point, Point];

export type ScanFilterMode = 'pencil' | 'magic' | 'bw' | 'grayscale' | 'original';

export type WorkspaceViewMode = 'crop' | 'preview' | 'compare';

export interface ScanAdjustments {
  contrast: number; // -40 to 60 (Ink / Pencil depth)
  brightness: number; // -40 to 40 (Paper whitening / background threshold)
  sharpness: number; // 0 to 100
  thresholdBias: number; // -30 to 30 (used in bw mode)
}

export interface DocumentPage {
  id: string;
  name: string;
  originalUrl: string;
  width: number;
  height: number;
  fileSize: number;
  rotation: 0 | 90 | 180 | 270;
  corners: Quad;
  filter: ScanFilterMode;
  adjustments: ScanAdjustments;
  previewUrl?: string;
  previewWidth?: number;
  previewHeight?: number;
}

export interface ExportSettings {
  filenamePrefix: string;
  pdfPageSize: 'a4' | 'fit' | 'letter';
  pdfMargin: 'none' | 'standard';
  imageFormat: 'png' | 'jpeg';
  jpegQuality: number; // 0.6 to 0.98
}

export const DEFAULT_ADJUSTMENTS: ScanAdjustments = {
  contrast: 24,
  brightness: 12,
  sharpness: 38,
  thresholdBias: 6,
};

export const FULL_QUAD: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const INSET_QUAD: Quad = [
  { x: 0.06, y: 0.06 },
  { x: 0.94, y: 0.06 },
  { x: 0.94, y: 0.94 },
  { x: 0.06, y: 0.94 },
];
