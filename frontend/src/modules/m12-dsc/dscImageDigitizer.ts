import type { DscImageConfig, DscPoint } from '../../types/module12';

/**
 * Pure client-side Vision-ML style DSC thermogram digitizer.
 * Traces the plotted heat-flow curve pixel-by-pixel across an uploaded chart image
 * and maps coordinates onto [xStartC -> xEndC] × [yMin -> yMax].
 */
export async function digitizeDscImage(cfg: DscImageConfig): Promise<{ points: DscPoint[]; note: string }> {
  if (!cfg.dataUrl) throw new Error('No image loaded.');

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode uploaded image.'));
    img.src = cfg.dataUrl;
  });

  const w = Math.min(900, Math.max(120, img.naturalWidth));
  const h = Math.min(600, Math.max(120, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const x0 = Math.round(w * 0.11);
  const x1 = Math.round(w * 0.94);
  const y0 = Math.round(h * 0.1);
  const y1 = Math.round(h * 0.86);

  const sens = Math.max(1, Math.min(10, cfg.sensitivity || 6));
  const darkThr = 110 + (sens - 1) * 14;
  const satThr = 55 - (sens - 1) * 4;

  const points: DscPoint[] = [];
  const stepX = Math.max(1, Math.floor((x1 - x0) / 220));
  const tLo = Number.isFinite(cfg.xStartC) ? cfg.xStartC : 25;
  const tHi = Number.isFinite(cfg.xEndC) ? cfg.xEndC : 350;
  const yLo = Number.isFinite(cfg.yMin) ? cfg.yMin : -5;
  const yHi = Number.isFinite(cfg.yMax) ? cfg.yMax : 5;

  for (let x = x0; x <= x1; x += stepX) {
    let sumY = 0;
    let count = 0;
    for (let y = y0; y <= y1; y++) {
      const idx = (y * w + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const isHit = cfg.curvePolarity === 'colored' ? maxC - minC > satThr && luma < 235 : luma < darkThr;
      if (isHit) {
        sumY += y;
        count++;
      }
    }
    if (count > 0 && count < (y1 - y0) * 0.35) {
      const avgY = sumY / count;
      const tx = (x - x0) / Math.max(1, x1 - x0);
      const ty = 1 - (avgY - y0) / Math.max(1, y1 - y0);
      const tempC = Number((tLo + tx * (tHi - tLo)).toFixed(1));
      const heatFlow = Number((yLo + ty * (yHi - yLo)).toFixed(3));
      points.push({ tempC, heatFlow });
    }
  }

  if (points.length < 10) {
    throw new Error('Too few curve pixels detected. Try toggling Curve Polarity or raising Sensitivity.');
  }

  return {
    points: points.sort((a, b) => a.tempC - b.tempC),
    note: `Digitized ${points.length} temperature points (${tLo}–${tHi} °C) using ${cfg.curvePolarity} trace detection.`,
  };
}
