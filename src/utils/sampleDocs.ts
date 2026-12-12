import { Quad } from '../types/scanner';

export interface GeneratedSample {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  fileSize: number;
  suggestedCorners: Quad;
}

/**
 * Generates realistic skewed document photos on dark desk surfaces
 * so users can immediately test perspective crop, shadow removal, and PDF/ZIP export.
 */
export function generateSampleDocuments(): GeneratedSample[] {
  return [createContractSample(), createMeetingNotesSample()];
}

function createContractSample(): GeneratedSample {
  const w = 1200;
  const h = 1560;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark textured desk background
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#334155');
  bgGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle desk grain
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  for (let i = 0; i < 400; i++) {
    ctx.fillRect((i * 73) % w, (i * 137) % h, 2, 2);
  }

  // Draw slightly skewed white paper sheet
  const corners: Quad = [
    { x: 0.11, y: 0.08 },
    { x: 0.91, y: 0.11 },
    { x: 0.87, y: 0.92 },
    { x: 0.08, y: 0.89 },
  ];

  // Drop shadow under paper
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(corners[0].x * w + 12, corners[0].y * h + 18);
  ctx.lineTo(corners[1].x * w + 12, corners[1].y * h + 18);
  ctx.lineTo(corners[2].x * w + 12, corners[2].y * h + 18);
  ctx.lineTo(corners[3].x * w + 12, corners[3].y * h + 18);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();
  ctx.restore();

  // Create paper content on an upright offscreen canvas first, then draw rotated/skewed
  const paper = document.createElement('canvas');
  paper.width = 900;
  paper.height = 1260;
  const p = paper.getContext('2d')!;

  // Warm indoor lighting gradient across paper
  const paperGrad = p.createLinearGradient(0, 0, 900, 1260);
  paperGrad.addColorStop(0, '#f8fafc');
  paperGrad.addColorStop(0.55, '#eef2f6');
  paperGrad.addColorStop(1, '#cbd5e1');
  p.fillStyle = paperGrad;
  p.fillRect(0, 0, 900, 1260);

  // Document header
  p.fillStyle = '#0f172a';
  p.font = 'bold 36px sans-serif';
  p.fillText('设备采购与技术服务验收单', 76, 110);

  p.fillStyle = '#475569';
  p.font = '20px monospace';
  p.fillText('编号：DOC-2026-0842    日期：2026-12-05', 76, 152);

  p.strokeStyle = '#334155';
  p.lineWidth = 2;
  p.beginPath();
  p.moveTo(76, 176);
  p.lineTo(824, 176);
  p.stroke();

  // Body lines
  p.fillStyle = '#1e293b';
  p.font = '22px sans-serif';
  const lines = [
    '甲方（采购方）：星河精密仪器有限公司',
    '乙方（供货方）：远航光学科技有限公司',
    '交付地点：上海市浦东新区张江科学城研发楼 B 座',
  ];
  lines.forEach((line, idx) => {
    p.fillText(line, 76, 232 + idx * 42);
  });

  // Table
  const tableTop = 390;
  const rowH = 56;
  const cols = [76, 360, 520, 670, 824];
  const rows = [
    ['货物名称', '规格型号', '数量', '金额（元）'],
    ['高速文档扫描仪', 'FX-900 Pro', '4 台', '19,200.00'],
    ['自动送稿器组件', 'ADF-300', '4 套', '4,800.00'],
    ['光学校准标准板', 'CAL-A4', '2 块', '1,600.00'],
    ['年度现场维保服务', '12 个月', '1 项', '3,200.00'],
  ];

  p.lineWidth = 1.5;
  rows.forEach((row, rIdx) => {
    const y = tableTop + rIdx * rowH;
    if (rIdx === 0) {
      p.fillStyle = '#e2e8f0';
      p.fillRect(cols[0], y, cols[4] - cols[0], rowH);
    }
    p.strokeStyle = '#475569';
    p.strokeRect(cols[0], y, cols[4] - cols[0], rowH);
    for (let c = 1; c < 4; c++) {
      p.beginPath();
      p.moveTo(cols[c], y);
      p.lineTo(cols[c], y + rowH);
      p.stroke();
    }
    p.fillStyle = '#0f172a';
    p.font = rIdx === 0 ? 'bold 20px sans-serif' : '20px sans-serif';
    row.forEach((cell, cIdx) => {
      p.fillText(cell, cols[cIdx] + 16, y + 36);
    });
  });

  // Total & clauses
  p.fillStyle = '#0f172a';
  p.font = 'bold 24px sans-serif';
  p.fillText('合计金额（人民币）：¥ 28,800.00', 76, 730);

  p.fillStyle = '#334155';
  p.font = '20px sans-serif';
  const clauses = [
    '验收说明：',
    '1. 上述设备外包装完好，配件及说明书齐全，现场通电测试正常。',
    '2. 扫描分辨率达到 600 DPI，色彩还原与纸张纠偏均符合技术指标。',
    '3. 本验收单一式两份，双方签字盖章后即作为付款及质保依据。',
  ];
  clauses.forEach((c, idx) => {
    p.fillText(c, 76, 810 + idx * 42);
  });

  // Signature & red stamp
  p.fillStyle = '#1e293b';
  p.font = '22px sans-serif';
  p.fillText('甲方代表签字：____________', 76, 1080);
  p.fillText('乙方代表签字：____________', 490, 1080);

  // Red stamp circle
  p.save();
  p.translate(680, 1020);
  p.strokeStyle = 'rgba(220, 38, 38, 0.78)';
  p.lineWidth = 4;
  p.beginPath();
  p.arc(0, 0, 62, 0, Math.PI * 2);
  p.stroke();
  p.font = 'bold 16px sans-serif';
  p.fillStyle = 'rgba(220, 38, 38, 0.8)';
  p.textAlign = 'center';
  p.fillText('远航光学科技', 0, -14);
  p.fillText('验收专用章', 0, 22);
  p.restore();

  // Blue ink signature scribble
  p.strokeStyle = '#1d4ed8';
  p.lineWidth = 3;
  p.beginPath();
  p.moveTo(238, 1072);
  p.bezierCurveTo(260, 1042, 285, 1090, 315, 1055);
  p.bezierCurveTo(335, 1035, 355, 1082, 385, 1060);
  p.stroke();

  // Draw paper onto main desk canvas using slight tilt and simulated shadow
  drawSkewedPaper(ctx, paper, corners, w, h);

  // Diagonal phone shadow across bottom-right corner
  const shadow = ctx.createRadialGradient(w * 0.88, h * 0.82, 40, w * 0.88, h * 0.82, 540);
  shadow.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  shadow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return {
    name: '示例-设备验收单.jpg',
    dataUrl,
    width: w,
    height: h,
    fileSize: Math.round((dataUrl.length * 3) / 4),
    suggestedCorners: corners,
  };
}

function createMeetingNotesSample(): GeneratedSample {
  const w = 1200;
  const h = 1560;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, w, h);

  const corners: Quad = [
    { x: 0.09, y: 0.1 },
    { x: 0.89, y: 0.08 },
    { x: 0.92, y: 0.91 },
    { x: 0.11, y: 0.92 },
  ];

  const paper = document.createElement('canvas');
  paper.width = 900;
  paper.height = 1260;
  const p = paper.getContext('2d')!;

  // Simulated dim warm indoor lighting across exam paper
  const paperGrad = p.createLinearGradient(0, 0, 900, 1260);
  paperGrad.addColorStop(0, '#e5e7eb');
  paperGrad.addColorStop(0.55, '#d8dde3');
  paperGrad.addColorStop(1, '#bfc6cf');
  p.fillStyle = paperGrad;
  p.fillRect(0, 0, 900, 1260);

  // Printed exam header
  p.fillStyle = '#111827';
  p.font = 'bold 32px sans-serif';
  p.fillText('2026 学年第一学期数学阶段测试卷', 76, 108);

  p.fillStyle = '#374151';
  p.font = '19px sans-serif';
  p.fillText('班级：高二(3)班    姓名：________    得分：________', 76, 152);

  p.strokeStyle = '#374151';
  p.lineWidth = 2;
  p.beginPath();
  p.moveTo(76, 174);
  p.lineTo(824, 174);
  p.stroke();

  // Printed questions
  p.fillStyle = '#111827';
  p.font = 'bold 22px sans-serif';
  p.fillText('一、填空题（每题 5 分，共 15 分）', 76, 224);

  p.font = '21px sans-serif';
  p.fillText('1. 已知函数 f(x) = x² - 4x + 7，则当 x ∈ [0, 3] 时，f(x) 的最小值为 ________。', 76, 276);
  p.fillText('2. 若等差数列 {aₙ} 满足 a₂ + a₆ = 18，则 a₄ = ________。', 76, 338);
  p.fillText('3. 在 △ABC 中，若 AB = 5，AC = 8，∠A = 60°，则 BC = ________。', 76, 400);

  p.font = 'bold 22px sans-serif';
  p.fillText('二、解答题（写出必要的推导与计算过程）', 76, 476);

  p.font = '21px sans-serif';
  p.fillText('4. 已知椭圆 C: x²/a² + y²/b² = 1 (a > b > 0) 的离心率为 1/2，', 76, 526);
  p.fillText('   且右焦点到左顶点的距离为 3，求椭圆 C 的标准方程。', 76, 562);

  // Simulated light 2B/HB pencil handwriting (low contrast gray strokes!)
  p.fillStyle = '#737982';
  p.font = 'italic 24px serif';
  p.fillText('李明', 392, 150);
  p.fillText('3', 735, 273);
  p.fillText('9', 540, 335);
  p.fillText('7', 666, 397);

  const pencilSteps = [
    '解：由题意知，椭圆离心率 e = c / a = 1/2，即 a = 2c。',
    '又右焦点 (c, 0) 到左顶点 (-a, 0) 的距离为：',
    '    a + c = 3  ⇒  2c + c = 3  ⇒  c = 1，a = 2。',
    '由 b² = a² - c² 得：',
    '    b² = 4 - 1 = 3。',
    '因此，椭圆 C 的标准方程为：x²/4 + y²/3 = 1。',
  ];
  p.font = 'italic 22px sans-serif';
  pencilSteps.forEach((line, idx) => {
    p.fillText(line, 96, 628 + idx * 48);
  });

  // Pencil rough sketch ellipse on bottom-right
  p.strokeStyle = '#7c828b';
  p.lineWidth = 2;
  p.beginPath();
  p.ellipse(660, 1020, 120, 72, 0, 0, Math.PI * 2);
  p.stroke();
  p.beginPath();
  p.moveTo(500, 1020);
  p.lineTo(820, 1020);
  p.moveTo(660, 920);
  p.lineTo(660, 1120);
  p.stroke();

  drawSkewedPaper(ctx, paper, corners, w, h);

  // Strong phone/hand shadow over bottom half of exam
  const shadow = ctx.createRadialGradient(w * 0.65, h * 0.72, 50, w * 0.65, h * 0.72, 620);
  shadow.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
  shadow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return {
    name: '示例-铅笔作答试卷.jpg',
    dataUrl,
    width: w,
    height: h,
    fileSize: Math.round((dataUrl.length * 3) / 4),
    suggestedCorners: corners,
  };
}

function drawSkewedPaper(
  ctx: CanvasRenderingContext2D,
  paper: HTMLCanvasElement,
  corners: Quad,
  w: number,
  h: number
): void {
  // Affine/strip mapping approximation so the generated sample matches exact corner coordinates
  const strips = 48;
  const pw = paper.width;
  const ph = paper.height;

  for (let i = 0; i < strips; i++) {
    const t0 = i / strips;
    const t1 = (i + 1) / strips;

    const lx0 = (corners[0].x + (corners[3].x - corners[0].x) * t0) * w;
    const ly0 = (corners[0].y + (corners[3].y - corners[0].y) * t0) * h;
    const rx0 = (corners[1].x + (corners[2].x - corners[1].x) * t0) * w;
    const ry0 = (corners[1].y + (corners[2].y - corners[1].y) * t0) * h;

    const lx1 = (corners[0].x + (corners[3].x - corners[0].x) * t1) * w;
    const ly1 = (corners[0].y + (corners[3].y - corners[0].y) * t1) * h;
    const rx1 = (corners[1].x + (corners[2].x - corners[1].x) * t1) * w;
    const ry1 = (corners[1].y + (corners[2].y - corners[1].y) * t1) * h;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx0, ly0);
    ctx.lineTo(rx0, ry0);
    ctx.lineTo(rx1, ry1 + 1);
    ctx.lineTo(lx1, ly1 + 1);
    ctx.closePath();
    ctx.clip();

    const angle = Math.atan2(ry0 - ly0, rx0 - lx0);
    const stripW = Math.hypot(rx0 - lx0, ry0 - ly0);
    const stripH = Math.hypot(lx1 - lx0, ly1 - ly0) + 1.5;

    ctx.translate(lx0, ly0);
    ctx.rotate(angle);
    ctx.drawImage(paper, 0, t0 * ph, pw, (t1 - t0) * ph + 1, 0, 0, stripW, stripH);
    ctx.restore();
  }
}
