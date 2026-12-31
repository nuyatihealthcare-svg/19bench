import { M17_JOURNAL_PRESETS, type M17FigureConfig } from '../../types/module17';
import { transformColorForMode } from '../m17-charts/chartsEngine';

function escXml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (Math.abs(hi - lo) < 1e-12) return [lo];
  const stepRaw = (hi - lo) / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / mag;
  const step = norm <= 1.5 ? mag : norm <= 3 ? 2 * mag : norm <= 7 ? 5 * mag : 10 * mag;
  const start = Math.ceil(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 1e-6; v += step) {
    out.push(Number(v.toFixed(6)));
    if (out.length > 14) break;
  }
  return out.length >= 2 ? out : [lo, hi];
}

function fmtTick(v: number): string {
  if (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.01)) return v.toExponential(1);
  return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
}

/** Generate a standalone white-background publication SVG string from any M17FigureConfig. */
export function buildM17SvgString(
  config: M17FigureConfig,
  experimentId: string,
  provenanceHash: string,
  width = 760,
  height = 440
): string {
  const preset = M17_JOURNAL_PRESETS[config.preset] || M17_JOURNAL_PRESETS.Nature;
  const bg = config.canvasBg === 'transparent' ? '#FFFFFF' : config.canvasBg || '#FFFFFF';
  const font = config.fontFamilyOverride?.trim() || preset.fontFamily;
  const vis = config.series.filter((s) => s.visible && s.points.length > 0);
  const padL = 72;
  const padR = 30;
  const padT = 48;
  const padB = 74;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const fs = 11;

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${escXml(font)}">`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${bg}"/>`,
    `<text x="${width / 2}" y="22" text-anchor="middle" fill="#0F172A" font-size="14" font-weight="700">${escXml(config.title)}</text>`,
    `<text x="${width / 2}" y="37" text-anchor="middle" fill="#475569" font-size="10">${escXml(config.subtitle || experimentId)}</text>`,
  ];

  if (vis.length === 0) {
    lines.push(`<text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="#64748B" font-size="13">No visible series</text>`);
  } else {
    const allX = vis.flatMap((s) => s.points.map((p) => p.x)).filter(Number.isFinite);
    const allY = vis.flatMap((s) => s.points.map((p) => p.y)).filter(Number.isFinite);
    let xLo = config.xMin != null && Number.isFinite(config.xMin) ? config.xMin : Math.min(...allX);
    let xHi = config.xMax != null && Number.isFinite(config.xMax) ? config.xMax : Math.max(...allX);
    let yLo = config.yMin != null && Number.isFinite(config.yMin) ? config.yMin : Math.min(...allY);
    let yHi = config.yMax != null && Number.isFinite(config.yMax) ? config.yMax : Math.max(...allY);
    if (Math.abs(xHi - xLo) < 1e-6) { xLo -= 1; xHi += 1; }
    if (Math.abs(yHi - yLo) < 1e-6) { yLo -= 1; yHi += 1; }
    const yPad = (yHi - yLo) * 0.08;
    if (config.yMin == null) yLo -= yPad;
    if (config.yMax == null) yHi += yPad;

    const mapX = (v: number) => padL + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * plotW;
    const mapY = (v: number) => padT + plotH - ((v - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;

    const xTicks = niceTicks(xLo, xHi, 6);
    const yTicks = niceTicks(yLo, yHi, 5);

    if (config.showGrid) {
      for (const t of yTicks) {
        lines.push(`<line x1="${padL}" y1="${mapY(t)}" x2="${padL + plotW}" y2="${mapY(t)}" stroke="#E2E8F0" stroke-width="0.8" stroke-dasharray="3,3"/>`);
      }
      for (const t of xTicks) {
        lines.push(`<line x1="${mapX(t)}" y1="${padT}" x2="${mapX(t)}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="0.8" stroke-dasharray="3,3"/>`);
      }
    }

    lines.push(`<line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#0F172A" stroke-width="1.3"/>`);
    lines.push(`<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#0F172A" stroke-width="1.3"/>`);
    if (config.boxFrame || preset.boxFrame) {
      lines.push(`<line x1="${padL + plotW}" y1="${padT}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#0F172A" stroke-width="1.3"/>`);
      lines.push(`<line x1="${padL}" y1="${padT}" x2="${padL + plotW}" y2="${padT}" stroke="#0F172A" stroke-width="1.3"/>`);
    }

    for (const t of xTicks) {
      const px = mapX(t);
      lines.push(`<line x1="${px}" y1="${padT + plotH}" x2="${px}" y2="${padT + plotH + 5}" stroke="#0F172A" stroke-width="1"/>`);
      lines.push(`<text x="${px}" y="${padT + plotH + 16}" text-anchor="middle" fill="#0F172A" font-size="${fs - 1}">${fmtTick(t)}</text>`);
    }
    for (const t of yTicks) {
      const py = mapY(t);
      lines.push(`<line x1="${padL - 5}" y1="${py}" x2="${padL}" y2="${py}" stroke="#0F172A" stroke-width="1"/>`);
      lines.push(`<text x="${padL - 8}" y="${py + 3.5}" text-anchor="end" fill="#0F172A" font-size="${fs - 1}">${fmtTick(t)}</text>`);
    }

    lines.push(`<text x="${padL + plotW / 2}" y="${padT + plotH + 36}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="700">${escXml(config.xLabel)}</text>`);
    lines.push(`<text x="18" y="${padT + plotH / 2}" text-anchor="middle" fill="#0F172A" font-size="11.5" font-weight="700" transform="rotate(-90 18 ${padT + plotH / 2})">${escXml(config.yLabel)}</text>`);

    for (const rl of config.refLines) {
      const col = transformColorForMode(rl.color, config.colorMode);
      if (rl.axis === 'y') {
        const py = mapY(rl.value);
        lines.push(`<line x1="${padL}" y1="${py}" x2="${padL + plotW}" y2="${py}" stroke="${col}" stroke-width="1" stroke-dasharray="5,4"/>`);
        lines.push(`<text x="${padL + plotW - 4}" y="${py - 4}" text-anchor="end" fill="${col}" font-size="9" font-weight="700">${escXml(rl.label)}</text>`);
      }
    }

    for (const s of vis) {
      const col = transformColorForMode(s.color, config.colorMode);
      const pts = [...s.points].filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x);
      if (pts.length === 0) continue;
      if (config.chartType !== 'scatter') {
        const dash = s.lineStyle === 'dashed' ? ' stroke-dasharray="6,4"' : s.lineStyle === 'dotted' ? ' stroke-dasharray="2,3"' : '';
        const poly = pts.map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`).join(' ');
        lines.push(`<polyline fill="none" stroke="${col}" stroke-width="${s.strokeWidth || 2}"${dash} points="${poly}"/>`);
      }
      for (const p of pts) {
        const cx = mapX(p.x).toFixed(1);
        const cy = mapY(p.y).toFixed(1);
        lines.push(`<circle cx="${cx}" cy="${cy}" r="${s.markerSize || 4}" fill="${col}" stroke="#FFFFFF" stroke-width="0.8"/>`);
      }
    }

    if (config.showLegend) {
      vis.slice(0, 5).forEach((s, i) => {
        const col = transformColorForMode(s.color, config.colorMode);
        const ly = padT + 14 + i * 16;
        lines.push(`<line x1="${padL + 10}" y1="${ly}" x2="${padL + 26}" y2="${ly}" stroke="${col}" stroke-width="2"/>`);
        lines.push(`<circle cx="${padL + 18}" cy="${ly}" r="3" fill="${col}"/>`);
        lines.push(`<text x="${padL + 32}" y="${ly + 3.5}" fill="#0F172A" font-size="9.5" font-weight="600">${escXml(s.name)}</text>`);
      });
    }
  }

  lines.push(`<text x="${padL}" y="${height - 10}" fill="#64748B" font-size="8.5">Source: ${escXml(experimentId)} · ${config.source.toUpperCase()} · Gate: [${config.dataGate}] · ${config.preset} · ${escXml(provenanceHash)}</text>`);
  lines.push('</svg>');
  return lines.join('\n');
}

/** Rasterize an M17 figure config to a crisp PNG data URL via offscreen canvas (browser-only). */
export async function renderM17FigureToPngDataUrl(
  config: M17FigureConfig,
  experimentId: string,
  provenanceHash: string,
  scale = 2
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const W = 760;
  const H = 440;
  const svgStr = buildM17SvgString(config, experimentId, provenanceHash, W, H);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG rasterize failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
