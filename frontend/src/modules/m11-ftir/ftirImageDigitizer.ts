import type { FtirImageConfig, FtirPoint } from '../../types/module11';

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

/**
 * Client-side Computer-Vision FTIR plot image digitizer.
 * Automatically trims outer white margins / axis labels, tracks the spectral curve
 * column-by-column (dark curve on white OR strongest-chroma colored curve), applies
 * median smoothing to reject gridlines/text artifacts, and maps pixels to (wavenumber, %T).
 */
export async function digitizeFtirImage(
  config: FtirImageConfig
): Promise<{ points: FtirPoint[]; confidenceNote: string; plotBox: { x0: number; x1: number; y0: number; y1: number } }> {
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode uploaded FTIR image.'));
    img.src = config.dataUrl;
  });

  const maxW = 900;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const w = Math.max(120, Math.round(img.naturalWidth * scale));
  const h = Math.max(80, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Sample pixel luminance & chroma
  const lumAt = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };
  const chromaAt = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    return Math.max(r, g, b) - Math.min(r, g, b);
  };

  // Detect inner plot region heuristically (exclude outer tick labels/titles)
  const padX = Math.round(w * 0.10);
  const padTop = Math.round(h * 0.10);
  const padBot = Math.round(h * 0.14);
  let x0 = padX;
  let x1 = w - Math.round(w * 0.05);
  let y0 = padTop;
  let y1 = h - padBot;

  // Refine horizontal box using vertical dark axis lines if present
  let bestLeft = x0, bestLeftScore = 0;
  for (let x = Math.round(w * 0.04); x < Math.round(w * 0.22); x++) {
    let darkCount = 0;
    for (let y = y0; y < y1; y++) if (lumAt(x, y) < 130) darkCount++;
    if (darkCount > (y1 - y0) * 0.55 && darkCount > bestLeftScore) {
      bestLeftScore = darkCount;
      bestLeft = x + 2;
    }
  }
  if (bestLeftScore > 0) x0 = bestLeft;

  let bestRight = x1, bestRightScore = 0;
  for (let x = w - 2; x > Math.round(w * 0.80); x--) {
    let darkCount = 0;
    for (let y = y0; y < y1; y++) if (lumAt(x, y) < 130) darkCount++;
    if (darkCount > (y1 - y0) * 0.55 && darkCount > bestRightScore) {
      bestRightScore = darkCount;
      bestRight = x - 2;
    }
  }
  if (bestRightScore > 0) x1 = bestRight;

  // Track curve column-by-column
  const rawSamples: Array<{ x: number; yNorm: number }> = [];
  const plotW = Math.max(10, x1 - x0);
  const plotH = Math.max(10, y1 - y0);
  const stepX = Math.max(1, Math.floor(plotW / 240));
  const sensThresh = Math.max(25, Math.min(200, 195 - config.sensitivity * 14));

  for (let x = x0; x <= x1; x += stepX) {
    const candidateYs: number[] = [];
    for (let y = y0 + 2; y <= y1 - 2; y++) {
      if (config.curvePolarity === 'colored') {
        const ch = chromaAt(x, y);
        const lum = lumAt(x, y);
        if (ch >= Math.max(28, 95 - config.sensitivity * 6) && lum < 235) {
          candidateYs.push(y);
        }
      } else {
        const lum = lumAt(x, y);
        if (lum <= sensThresh) {
          candidateYs.push(y);
        }
      }
    }
    if (candidateYs.length > 0 && candidateYs.length < plotH * 0.35) {
      const yMed = median(candidateYs);
      rawSamples.push({ x, yNorm: 1 - (yMed - y0) / plotH });
    }
  }

  if (rawSamples.length < 15) {
    return {
      points: [],
      confidenceNote:
        'Low curve contrast detected — try toggling "Curve Polarity" (Dark vs Colored), adjusting Sensitivity, or uploading a cleaner cropped spectrum image.',
      plotBox: { x0, x1, y0, y1 },
    };
  }

  // Median smooth window=3 to suppress gridlines/speckles
  const smoothed = rawSamples.map((s, i) => {
    const win = rawSamples.slice(Math.max(0, i - 1), Math.min(rawSamples.length, i + 2)).map((p) => p.yNorm);
    const ySmooth = median(win);
    const tX = (s.x - x0) / plotW;
    const wn = config.xStartWn + tX * (config.xEndWn - config.xStartWn);
    const yVal = config.yMin + ySmooth * (config.yMax - config.yMin);
    return {
      wn: Number(wn.toFixed(1)),
      y: Number(Math.max(config.yMin, Math.min(config.yMax, yVal)).toFixed(2)),
    };
  });

  // Sort high -> low wavenumber (standard FTIR 4000 -> 400)
  const points = smoothed.sort((a, b) => b.wn - a.wn);
  const coveragePct = Math.round((rawSamples.length / (plotW / stepX)) * 100);
  return {
    points,
    confidenceNote: `Digitized ${points.length} spectral points (~${Math.min(100, coveragePct)}% horizontal trace coverage) using local ${config.curvePolarity === 'colored' ? 'chroma-isolation' : 'luminance-tracking'} computer vision.`,
    plotBox: { x0, x1, y0, y1 },
  };
}
