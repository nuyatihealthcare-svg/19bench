import type { M13RunResult, Module13Assessment } from '../../types/module13';
import { runModule13Pipeline } from './particleEngine';

/**
 * Tiered image-QC pixel extraction offloaded to an inline Web Worker so the main thread
 * stays at 60 fps while scanning microscopy images. Automatically falls back if Workers
 * are unavailable (SSR / sandboxed iframe).
 */
export async function analyzeMicroscopyImageOffThread(
  dataUrl: string,
  pixelScaleNmPerPx: number
): Promise<{ diametersNm: number[]; workerUsed: boolean; ms: number }> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not decode microscopy image.'));
    img.src = dataUrl;
  });

  const w = Math.min(640, Math.max(120, img.naturalWidth));
  const h = Math.min(480, Math.max(120, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const scale = Number.isFinite(pixelScaleNmPerPx) && pixelScaleNmPerPx > 0 ? pixelScaleNmPerPx : 2.5;

  const extractFn = (buf: Uint8ClampedArray, width: number, height: number, nmPerPx: number): number[] => {
    // Simple Otsu-like adaptive threshold + fast 4-connected blob area -> ECD
    let lumaSum = 0;
    const n = width * height;
    const gray = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      const g = (buf[idx] * 299 + buf[idx + 1] * 587 + buf[idx + 2] * 114) / 1000;
      gray[i] = g;
      lumaSum += g;
    }
    const mean = lumaSum / Math.max(1, n);
    const thr = Math.max(40, Math.min(200, mean * 0.72));
    const visited = new Uint8Array(n);
    const diameters: number[] = [];
    const stack: number[] = [];

    for (let i = 0; i < n; i++) {
      if (visited[i] || gray[i] >= thr) continue;
      let area = 0;
      stack.push(i);
      visited[i] = 1;
      while (stack.length > 0) {
        const cur = stack.pop()!;
        area++;
        const x = cur % width;
        const y = (cur - x) / width;
        if (x > 0 && !visited[cur - 1] && gray[cur - 1] < thr) { visited[cur - 1] = 1; stack.push(cur - 1); }
        if (x < width - 1 && !visited[cur + 1] && gray[cur + 1] < thr) { visited[cur + 1] = 1; stack.push(cur + 1); }
        if (y > 0 && !visited[cur - width] && gray[cur - width] < thr) { visited[cur - width] = 1; stack.push(cur - width); }
        if (y < height - 1 && !visited[cur + width] && gray[cur + width] < thr) { visited[cur + width] = 1; stack.push(cur + width); }
      }
      if (area >= 12 && area <= n * 0.15) {
        const ecdPx = 2 * Math.sqrt(area / Math.PI);
        diameters.push(Number((ecdPx * nmPerPx).toFixed(1)));
      }
      if (diameters.length >= 200) break;
    }
    return diameters;
  };

  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    try {
      const src = `self.onmessage = (e) => {
        const { buf, width, height, nmPerPx } = e.data;
        const fn = ${extractFn.toString()};
        const diameters = fn(buf, width, height, nmPerPx);
        self.postMessage({ diameters });
      };`;
      const blob = new Blob([src], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      const diametersNm = await new Promise<number[]>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          worker.terminate();
          URL.revokeObjectURL(url);
          reject(new Error('Worker timeout'));
        }, 4000);
        worker.onmessage = (ev) => {
          window.clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(url);
          resolve(ev.data.diameters || []);
        };
        worker.onerror = (err) => {
          window.clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(url);
          reject(err);
        };
        const copy = new Uint8ClampedArray(rgba);
        worker.postMessage({ buf: copy, width: w, height: h, nmPerPx: scale }, [copy.buffer]);
      });
      const ms = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1));
      return { diametersNm, workerUsed: true, ms };
    } catch {
      // Fallback to synchronous extraction below
    }
  }

  const diametersNm = extractFn(rgba, w, h, scale);
  const ms = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1));
  return { diametersNm, workerUsed: false, ms };
}

/**
 * Convenience wrapper for sub-millisecond cached execution of Module 13 reconciliation.
 */
export function runM13Cached(assessment: Module13Assessment): M13RunResult {
  return runModule13Pipeline(assessment, 'MAIN');
}
