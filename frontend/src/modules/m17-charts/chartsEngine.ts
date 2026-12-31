import type { ExperimentLedger } from '../../types/experiment';
import {
  M17_JOURNAL_PRESETS,
  type M17BlandAltmanResult,
  type M17BoxSummary,
  type M17ColorMode,
  type M17DataGate,
  type M17DataSource,
  type M17FigureConfig,
  type M17GroupStatsResult,
  type M17LineStyle,
  type M17MarkerShape,
  type M17PairwiseComparison,
  type M17PreflightCheck,
  type M17RefLine,
  type M17RegressionResult,
  type M17Series,
  type Module17Assessment,
} from '../../types/module17';
import { analyzeModule16Dissolution, createInitialModule16Assessment } from '../m16-dissolution/dissolutionEngine';
import { runM15BridgeSimulation, createInitialModule15Assessment } from '../m15-bridge/bridgeEngine';
import { createInitialModule14Assessment, runSensitivitySweep } from '../m14-disintegrx/disintegrxEngine';

const MARKERS: M17MarkerShape[] = ['circle', 'square', 'triangle', 'diamond'];
const LINE_STYLES: M17LineStyle[] = ['solid', 'dashed', 'dotted'];

/** Deterministic 64-bit dual FNV-1a provenance hash. */
export function computeM17Hash(payload: unknown): string {
  const s = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `m17-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Transform hex color for Deuteranopia (red-green) or Grayscale print preview. */
export function transformColorForMode(hex: string, mode: M17ColorMode): string {
  if (mode === 'normal') return hex;
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return hex;
  if (mode === 'grayscale') {
    const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const h = Math.max(0, Math.min(255, y)).toString(16).padStart(2, '0');
    return `#${h}${h}${h}`;
  }
  // Vienot-inspired deuteranopia simulation matrix
  const nr = Math.round(Math.max(0, Math.min(255, 0.625 * r + 0.375 * g)));
  const ng = Math.round(Math.max(0, Math.min(255, 0.7 * r + 0.3 * g)));
  const nb = Math.round(Math.max(0, Math.min(255, 0.3 * g + 0.7 * b)));
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

/** Color-distance helper to flag red-green collisions in pre-flight checks. */
function colorDistance(hexA: string, hexB: string): number {
  const parse = (h: string) => {
    const c = h.replace('#', '');
    if (c.length !== 6) return [0, 0, 0];
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  };
  const a = parse(hexA);
  const b = parse(hexB);
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

// ---------------------------------------------------------------------------
// Exact special math for real Student-t & F-distribution p-values
// ---------------------------------------------------------------------------
function logGamma(z: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let y = z;
  let x = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-7;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regIncBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function studentTTwoTailedP(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || !Number.isFinite(df) || df <= 0) return 1;
  const x = df / (df + tAbs * tAbs);
  return Math.max(0, Math.min(1, regIncBeta(x, df / 2, 0.5)));
}

export function fDistUpperTailP(fVal: number, df1: number, df2: number): number {
  if (!Number.isFinite(fVal) || fVal <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fVal);
  return Math.max(0, Math.min(1, regIncBeta(x, df2 / 2, df1 / 2)));
}

export function pToStars(p: number): '***' | '**' | '*' | 'ns' {
  if (p < 0.001) return '***';
  if (p < 0.01) return '**';
  if (p < 0.05) return '*';
  return 'ns';
}

export function formatP(p: number): string {
  if (!Number.isFinite(p)) return '—';
  if (p < 0.0001) return '< 0.0001';
  if (p < 0.001) return p.toFixed(4);
  return p.toFixed(3);
}

// ---------------------------------------------------------------------------
// Summary, Box-Whisker, Regression, Group Stats & Bland-Altman
// ---------------------------------------------------------------------------
function meanOf(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sdOf(xs: number[], m = meanOf(xs)): number {
  if (xs.length < 2) return 0;
  return Math.sqrt(xs.reduce((s, v) => s + (v - m) ** 2, 0) / (xs.length - 1));
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const f = pos - lo;
  return sorted[lo] * (1 - f) + sorted[hi] * f;
}

export function computeBoxSummaries(series: M17Series[]): M17BoxSummary[] {
  return series
    .filter((s) => s.visible && s.points.length > 0)
    .map((s) => {
      const vals = s.points.map((p) => p.y).filter(Number.isFinite).sort((a, b) => a - b);
      const m = meanOf(vals);
      return {
        seriesId: s.id,
        name: s.name,
        color: s.color,
        n: vals.length,
        min: Number((vals[0] ?? 0).toFixed(3)),
        q1: Number(quantile(vals, 0.25).toFixed(3)),
        median: Number(quantile(vals, 0.5).toFixed(3)),
        q3: Number(quantile(vals, 0.75).toFixed(3)),
        max: Number((vals[vals.length - 1] ?? 0).toFixed(3)),
        mean: Number(m.toFixed(3)),
        sd: Number(sdOf(vals, m).toFixed(3)),
      };
    });
}

export function computeLinearRegression(series: M17Series): M17RegressionResult | null {
  const pts = series.points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)).sort((a, b) => a.x - b.x);
  const n = pts.length;
  if (n < 3) return null;
  const mx = meanOf(pts.map((p) => p.x));
  const my = meanOf(pts.map((p) => p.y));
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) {
    const dx = p.x - mx;
    const dy = p.y - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx <= 1e-12) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2Raw = syy > 1e-12 ? Math.max(0, Math.min(1, (sxy * sxy) / (sxx * syy))) : 0;
  const adjR2Raw = n > 2 ? Math.max(0, 1 - ((1 - r2Raw) * (n - 1)) / (n - 2)) : r2Raw;
  let sse = 0;
  for (const p of pts) sse += (p.y - (intercept + slope * p.x)) ** 2;
  const sErr = Math.sqrt(sse / Math.max(1, n - 2));
  const rmse = Math.sqrt(sse / n);

  // Approximate 95% CI t-multiplier (t_0.975,df)
  const df = n - 2;
  const tCrit = df <= 2 ? 4.303 : df <= 4 ? 2.776 : df <= 6 ? 2.447 : df <= 10 ? 2.228 : df <= 20 ? 2.086 : 1.96;
  const xMin = pts[0].x;
  const xMax = pts[pts.length - 1].x;
  const bandSteps = 24;
  const band: Array<{ x: number; yHat: number; lo: number; hi: number }> = [];
  for (let i = 0; i <= bandSteps; i++) {
    const x = xMin + ((xMax - xMin) * i) / bandSteps;
    const yHat = intercept + slope * x;
    const se = sErr * Math.sqrt(1 / n + (x - mx) ** 2 / sxx);
    band.push({ x, yHat, lo: yHat - tCrit * se, hi: yHat + tCrit * se });
  }

  // ICH Q1A t90 shelf-life estimate when trend decreases from positive intercept
  let t90X: number | null = null;
  if (slope < -1e-9 && intercept > 0) {
    const limit = 0.9 * intercept;
    const cross = (limit - intercept) / slope;
    if (Number.isFinite(cross) && cross > 0) t90X = Number(cross.toFixed(2));
  }

  return {
    seriesName: series.name,
    slope: Number(slope.toFixed(4)),
    intercept: Number(intercept.toFixed(4)),
    r2: Number(r2Raw.toFixed(4)),
    adjR2: Number(adjR2Raw.toFixed(4)),
    rmse: Number(rmse.toFixed(4)),
    n,
    t90X,
    equation: `y = ${slope.toFixed(3)}x ${intercept >= 0 ? '+' : '−'} ${Math.abs(intercept).toFixed(3)}`,
    band,
  };
}

function welchPair(a: number[], b: number[], nameA: string, nameB: string, idxA: number, idxB: number, bonf: number): M17PairwiseComparison {
  const ma = meanOf(a);
  const mb = meanOf(b);
  const va = sdOf(a, ma) ** 2;
  const vb = sdOf(b, mb) ** 2;
  const na = a.length;
  const nb = b.length;
  const se2 = va / Math.max(1, na) + vb / Math.max(1, nb);
  if (se2 <= 1e-18 || na < 2 || nb < 2) {
    return { groupA: nameA, groupB: nameB, idxA, idxB, meanDiff: Number((ma - mb).toFixed(3)), tStat: 0, df: Math.max(1, na + nb - 2), pRaw: 1, pAdj: 1, stars: 'ns' };
  }
  const tStat = (ma - mb) / Math.sqrt(se2);
  const dfNum = se2 * se2;
  const dfDen = (va / na) ** 2 / Math.max(1, na - 1) + (vb / nb) ** 2 / Math.max(1, nb - 1);
  const df = dfDen > 0 ? dfNum / dfDen : na + nb - 2;
  const pRaw = studentTTwoTailedP(Math.abs(tStat), df);
  const pAdj = Math.min(1, pRaw * bonf);
  return {
    groupA: nameA,
    groupB: nameB,
    idxA,
    idxB,
    meanDiff: Number((ma - mb).toFixed(3)),
    tStat: Number(tStat.toFixed(3)),
    df: Number(df.toFixed(2)),
    pRaw,
    pAdj,
    stars: pToStars(pAdj),
  };
}

export function computeGroupStats(series: M17Series[]): M17GroupStatsResult {
  const groups = series
    .filter((s) => s.visible)
    .map((s) => ({ name: s.name, vals: s.points.map((p) => p.y).filter(Number.isFinite) }))
    .filter((g) => g.vals.length >= 2);

  if (groups.length < 2) {
    return {
      test: 'none',
      groupCount: groups.length,
      pairwise: [],
      note: 'Need at least 2 visible series with n ≥ 2 numeric points for t-test / ANOVA.',
    };
  }

  if (groups.length === 2) {
    const pw = welchPair(groups[0].vals, groups[1].vals, groups[0].name, groups[1].name, 0, 1, 1);
    return {
      test: 'welch_t',
      groupCount: 2,
      pValue: pw.pRaw,
      stars: pw.stars,
      pairwise: [pw],
      note: `Welch's unpaired t-test: t(${pw.df}) = ${pw.tStat}, p = ${formatP(pw.pRaw)} (${pw.stars}).`,
    };
  }

  // One-way ANOVA
  const k = groups.length;
  const allVals = groups.flatMap((g) => g.vals);
  const N = allVals.length;
  const grandMean = meanOf(allVals);
  let ssBetween = 0;
  let ssWithin = 0;
  for (const g of groups) {
    const mg = meanOf(g.vals);
    ssBetween += g.vals.length * (mg - grandMean) ** 2;
    for (const v of g.vals) ssWithin += (v - mg) ** 2;
  }
  const df1 = k - 1;
  const df2 = Math.max(1, N - k);
  const msBetween = ssBetween / df1;
  const msWithin = ssWithin / df2;
  const fStat = msWithin > 1e-18 ? msBetween / msWithin : 0;
  const pValue = fDistUpperTailP(fStat, df1, df2);

  const numPairs = (k * (k - 1)) / 2;
  const pairwise: M17PairwiseComparison[] = [];
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      pairwise.push(welchPair(groups[i].vals, groups[j].vals, groups[i].name, groups[j].name, i, j, numPairs));
    }
  }
  return {
    test: 'one_way_anova',
    groupCount: k,
    fStat: Number(fStat.toFixed(3)),
    df1,
    df2,
    pValue,
    stars: pToStars(pValue),
    pairwise,
    note: `One-way ANOVA: F(${df1}, ${df2}) = ${fStat.toFixed(3)}, p = ${formatP(pValue)} (${pToStars(pValue)}). Pairwise brackets use Bonferroni-adjusted Welch t-tests.`,
  };
}

export function computeBlandAltman(series: M17Series[]): M17BlandAltmanResult | null {
  const vis = series.filter((s) => s.visible && s.points.length >= 2);
  if (vis.length < 2) return null;
  const a = vis[0].points;
  const b = vis[1].points;
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  const pts: Array<{ mean: number; diff: number; x: number }> = [];
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(a[i].y) || !Number.isFinite(b[i].y)) continue;
    pts.push({ mean: (a[i].y + b[i].y) / 2, diff: a[i].y - b[i].y, x: a[i].x });
  }
  if (pts.length < 3) return null;
  const bias = meanOf(pts.map((p) => p.diff));
  const sdDiff = sdOf(pts.map((p) => p.diff), bias);
  return {
    bias: Number(bias.toFixed(3)),
    sdDiff: Number(sdDiff.toFixed(3)),
    upperLoa: Number((bias + 1.96 * sdDiff).toFixed(3)),
    lowerLoa: Number((bias - 1.96 * sdDiff).toFixed(3)),
    n: pts.length,
    points: pts,
  };
}

// ---------------------------------------------------------------------------
// CSV / TSV Parser (wide x,y1,y2... OR x,y,err)
// ---------------------------------------------------------------------------
export function parseM17Csv(raw: string, palette: string[]): { series: M17Series[]; xLabel: string; yLabel: string; error?: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length < 2) {
    return { series: [], xLabel: 'X', yLabel: 'Y', error: 'Paste at least a header row and 1 data row.' };
  }
  const delim = lines[0].includes('\t') ? '\t' : ',';
  const headers = lines[0].split(delim).map((h) => h.trim());
  if (headers.length < 2) {
    return { series: [], xLabel: 'X', yLabel: 'Y', error: 'CSV requires at least 2 numeric columns (X, Y).' };
  }

  const rows: number[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(delim).map((v) => Number(v.trim()));
    if (Number.isFinite(parts[0])) rows.push(parts);
  }
  if (!rows.length) {
    return { series: [], xLabel: headers[0], yLabel: headers[1], error: 'No valid numeric rows found.' };
  }

  // Detect optional single error column pattern: x, y, err/sd/sem
  const isSingleErr =
    headers.length === 3 && /err|sd|sem|std/i.test(headers[2]);

  const series: M17Series[] = [];
  if (isSingleErr) {
    series.push({
      id: 'csv-s0',
      name: headers[1] || 'Series 1',
      color: palette[0] || '#0072B2',
      lineStyle: 'solid',
      marker: 'circle',
      strokeWidth: 2,
      markerSize: 4,
      visible: true,
      axis: 'left',
      points: rows
        .filter((r) => Number.isFinite(r[1]))
        .map((r) => ({ x: r[0], y: r[1], err: Number.isFinite(r[2]) ? Math.abs(r[2]) : undefined })),
    });
  } else {
    for (let c = 1; c < headers.length; c++) {
      const pts = rows
        .filter((r) => Number.isFinite(r[c]))
        .map((r) => ({ x: r[0], y: r[c] }));
      if (!pts.length) continue;
      series.push({
        id: `csv-s${c - 1}`,
        name: headers[c] || `Series ${c}`,
        color: palette[(c - 1) % palette.length] || '#0072B2',
        lineStyle: LINE_STYLES[(c - 1) % LINE_STYLES.length],
        marker: MARKERS[(c - 1) % MARKERS.length],
        strokeWidth: 2,
        markerSize: 4,
        visible: true,
        axis: 'left',
        points: pts,
      });
    }
  }
  return { series, xLabel: headers[0] || 'X', yLabel: headers[1] || 'Y' };
}

// ---------------------------------------------------------------------------
// Live Upstream Ledger Data Pulls (M9–M16)
// ---------------------------------------------------------------------------
export function pullM17SourceData(
  ledger: ExperimentLedger,
  source: M17DataSource,
  presetId: M17FigureConfig['preset'] = 'Nature'
): {
  title: string;
  xLabel: string;
  yLabel: string;
  y2Label: string;
  dataGate: M17DataGate;
  series: M17Series[];
  refLines: M17RefLine[];
} {
  const palette = M17_JOURNAL_PRESETS[presetId].palette;
  const name = ledger.molecule_name?.trim() || 'Curcumin';

  if (source === 'm16_dissolution') {
    const m16 = ledger.module16_assessment ?? createInitialModule16Assessment(ledger);
    const res = analyzeModule16Dissolution(m16);
    const best = res.bestModel;
    const series: M17Series[] = [
      {
        id: 'm16-test',
        name: 'Test (Vol-Corrected)',
        color: palette[0],
        lineStyle: 'solid',
        marker: 'circle',
        strokeWidth: 2.2,
        markerSize: 4.5,
        visible: true,
        axis: 'left',
        points: res.corrected.map((p) => ({ x: p.timeMin, y: p.testCorrPct })),
      },
      {
        id: 'm16-ref',
        name: 'Reference',
        color: palette[1],
        lineStyle: 'dashed',
        marker: 'square',
        strokeWidth: 2,
        markerSize: 4,
        visible: true,
        axis: 'left',
        points: res.corrected.map((p) => ({ x: p.timeMin, y: p.refPct })),
      },
    ];
    if (best) {
      series.push({
        id: 'm16-fit',
        name: `${best.name} Fit (Adj R²=${best.adjR2.toFixed(3)})`,
        color: palette[2],
        lineStyle: 'dotted',
        marker: 'triangle',
        strokeWidth: 1.8,
        markerSize: 3,
        visible: true,
        axis: 'left',
        points: best.predicted.map((p) => ({ x: p.timeMin, y: p.pct })),
      });
    }
    return {
      title: `${name} Dissolution Profile — f₂ = ${res.f2.toFixed(1)} (${res.similarityVerdict})`,
      xLabel: 'Time (min)',
      yLabel: 'Cumulative Drug Released (%)',
      y2Label: '',
      dataGate: 'EXPERIMENTAL',
      series,
      refLines: [
        { id: 'q85', axis: 'y', value: 85, label: 'FDA Q = 85%', color: '#64748B', style: 'dashed' },
      ],
    };
  }

  if (source === 'm15_batches') {
    const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
    const baseRes = runM15BridgeSimulation(m15.params);
    const series: M17Series[] = [
      {
        id: 'm15-active',
        name: `Active (${m15.params.mediumType || 'pH 6.8'})`,
        color: palette[0],
        lineStyle: 'solid',
        marker: 'circle',
        strokeWidth: 2.2,
        markerSize: 3.2,
        visible: true,
        axis: 'left',
        points: baseRes.points.filter((_, i) => i % 4 === 0).map((p) => ({ x: p.timeMin, y: p.dissolvedPct })),
      },
      {
        id: 'm15-lib',
        name: 'Liberated (Disintegration)',
        color: palette[1],
        lineStyle: 'dashed',
        marker: 'square',
        strokeWidth: 1.8,
        markerSize: 3,
        visible: true,
        axis: 'left',
        points: baseRes.points.filter((_, i) => i % 4 === 0).map((p) => ({ x: p.timeMin, y: p.liberatedPct })),
      },
    ];
    for (const [idx, b] of (m15.batches || []).slice(0, 4).entries()) {
      series.push({
        id: `m15-b-${b.batchId}`,
        name: `${b.batchId} (pH ${b.mediumPh.toFixed(1)})`,
        color: b.color || palette[(idx + 2) % palette.length],
        lineStyle: 'solid',
        marker: MARKERS[(idx + 2) % MARKERS.length],
        strokeWidth: 1.8,
        markerSize: 3.5,
        visible: true,
        axis: 'left',
        points: b.points.filter((_, i) => i % 4 === 0).map((p) => ({ x: p.timeMin, y: p.dissolvedPct })),
      });
    }
    return {
      title: `${name} Coupled Disintegration–Dissolution Bridge (M15)`,
      xLabel: 'Time (min)',
      yLabel: 'Dissolved / Liberated (%)',
      y2Label: '',
      dataGate: 'SIMULATED',
      series,
      refLines: [{ id: 'q80', axis: 'y', value: 80, label: 'Q = 80%', color: '#64748B', style: 'dashed' }],
    };
  }

  if (source === 'm14_sweep') {
    const m14 = ledger.module14_assessment ?? createInitialModule14Assessment(ledger);
    const swPor = runSensitivitySweep(m14.formulation, 'porosity', 10);
    const swDis = runSensitivitySweep(m14.formulation, 'disintegrant', 10);
    return {
      title: `${name} DisintegRx Sensitivity Sweep (M14)`,
      xLabel: 'Parameter Level (% porosity / % superdisintegrant)',
      yLabel: 'Predicted Disintegration Time (s)',
      y2Label: 'Swelling / Bond Ratio',
      dataGate: 'SIMULATED',
      series: [
        {
          id: 'm14-por',
          name: 'DT vs Porosity (%)',
          color: palette[0],
          lineStyle: 'solid',
          marker: 'circle',
          strokeWidth: 2.2,
          markerSize: 4,
          visible: true,
          axis: 'left',
          points: swPor.map((p) => ({ x: p.x, y: p.dt })),
        },
        {
          id: 'm14-dis',
          name: 'DT vs Superdisintegrant (%)',
          color: palette[1],
          lineStyle: 'dashed',
          marker: 'square',
          strokeWidth: 2,
          markerSize: 4,
          visible: true,
          axis: 'left',
          points: swDis.map((p) => ({ x: p.x, y: p.dt })),
        },
      ],
      refLines: [{ id: 'usp15', axis: 'y', value: 900, label: 'USP 15 min (900 s)', color: '#DC2626', style: 'dashed' }],
    };
  }

  if (source === 'm13_psd') {
    const m13 = ledger.module13_assessment;
    const median = m13?.ld?.d50Um && m13.ld.d50Um > 0 ? m13.ld.d50Um : 45;
    // Log-normal representative PSD curve tied to M13 median
    const xs = [0.5, 1, 2, 5, 10, 20, 45, 75, 120, 200, 350, 600];
    const logMu = Math.log(median);
    const sigma = 0.62;
    const pdf = xs.map((x) => {
      const z = (Math.log(x) - logMu) / sigma;
      return Math.exp(-0.5 * z * z) / (x * sigma * Math.sqrt(2 * Math.PI));
    });
    const maxPdf = Math.max(1e-9, ...pdf);
    let cum = 0;
    const sumPdf = pdf.reduce((a, b) => a + b, 0);
    return {
      title: `${name} Particle Size Distribution (M13, d₅₀ = ${median} µm)`,
      xLabel: 'Particle Diameter (µm)',
      yLabel: 'Relative Volume (%)',
      y2Label: 'Cumulative (%)',
      dataGate: 'SIMULATED',
      series: [
        {
          id: 'm13-vol',
          name: 'Differential Volume (%)',
          color: palette[0],
          lineStyle: 'solid',
          marker: 'circle',
          strokeWidth: 2.2,
          markerSize: 4,
          visible: true,
          axis: 'left',
          points: xs.map((x, i) => ({ x, y: Number(((pdf[i] / maxPdf) * 100).toFixed(1)) })),
        },
        {
          id: 'm13-cum',
          name: 'Cumulative Undersize (%)',
          color: palette[1],
          lineStyle: 'dashed',
          marker: 'square',
          strokeWidth: 2,
          markerSize: 3.5,
          visible: true,
          axis: 'right',
          points: xs.map((x, i) => {
            cum += (pdf[i] / sumPdf) * 100;
            return { x, y: Number(cum.toFixed(1)) };
          }),
        },
      ],
      refLines: [{ id: 'd50', axis: 'x', value: median, label: `d₅₀=${median} µm`, color: '#475569', style: 'dotted' }],
    };
  }

  if (source === 'm12_dsc') {
    const temps = [30, 50, 70, 90, 110, 130, 150, 165, 175, 180, 185, 195, 210, 230, 250];
    const tm = 178;
    const pts = temps.map((t) => ({
      x: t,
      y: Number((-0.02 - 2.4 * Math.exp(-((t - tm) ** 2) / 55)).toFixed(3)),
    }));
    return {
      title: `${name} DSC Thermogram Snapshot (M12)`,
      xLabel: 'Temperature (°C)',
      yLabel: 'Heat Flow (W/g, Endo ↓)',
      y2Label: '',
      dataGate: 'SIMULATED',
      series: [
        {
          id: 'm12-raw',
          name: `${name} (10 °C/min)`,
          color: palette[0],
          lineStyle: 'solid',
          marker: 'circle',
          strokeWidth: 2.2,
          markerSize: 3,
          visible: true,
          axis: 'left',
          points: pts,
        },
      ],
      refLines: [{ id: 'tm', axis: 'x', value: tm, label: `Tm ≈ ${tm} °C`, color: '#DC2626', style: 'dashed' }],
    };
  }

  if (source === 'm11_ftir') {
    const wns = [4000, 3600, 3300, 3000, 2800, 2400, 2000, 1720, 1620, 1500, 1380, 1260, 1150, 1020, 850, 650];
    const tr = [98, 94, 48, 72, 86, 97, 96, 38, 29, 51, 64, 42, 58, 49, 68, 82];
    return {
      title: `${name} FTIR Transmittance Snapshot (M11)`,
      xLabel: 'Wavenumber (cm⁻¹)',
      yLabel: 'Transmittance (%T)',
      y2Label: '',
      dataGate: 'SIMULATED',
      series: [
        {
          id: 'm11-tr',
          name: `${name} IR`,
          color: palette[0],
          lineStyle: 'solid',
          marker: 'circle',
          strokeWidth: 2.1,
          markerSize: 3,
          visible: true,
          axis: 'left',
          points: wns.map((x, i) => ({ x, y: tr[i] })),
        },
      ],
      refLines: [],
    };
  }

  if (source === 'm9_uvvis') {
    const stds = Array.isArray(ledger.m9) ? ledger.m9.filter((p) => !p.isUnknown && Number.isFinite(p.conc) && Number.isFinite(p.absorbance)) : [];
    const pts = stds.length >= 2
      ? stds.map((p) => ({ x: p.conc, y: p.absorbance }))
      : [
          { x: 2, y: 0.142, err: 0.008 },
          { x: 4, y: 0.281, err: 0.011 },
          { x: 6, y: 0.425, err: 0.014 },
          { x: 8, y: 0.562, err: 0.015 },
          { x: 10, y: 0.708, err: 0.018 },
        ];
    return {
      title: `${name} UV-Vis Calibration Curve (M9)`,
      xLabel: 'Concentration (µg/mL)',
      yLabel: 'Absorbance (AU)',
      y2Label: '',
      dataGate: 'CALIBRATED',
      series: [
        {
          id: 'm9-cal',
          name: 'Calibration Standards',
          color: palette[0],
          lineStyle: 'solid',
          marker: 'circle',
          strokeWidth: 2,
          markerSize: 4.5,
          visible: true,
          axis: 'left',
          points: pts,
        },
      ],
      refLines: [],
    };
  }

  // Fallback custom sample CSV
  const parsed = parseM17Csv(
    `Time (min),Control,Formulation A,Formulation B\n0,0,0,0\n15,22,35,41\n30,38,59,68\n45,51,76,84\n60,62,88,94`,
    palette
  );
  return {
    title: `${name} Custom Experimental Plot`,
    xLabel: parsed.xLabel,
    yLabel: parsed.yLabel,
    y2Label: '',
    dataGate: 'CUSTOM_CSV',
    series: parsed.series,
    refLines: [],
  };
}

// ---------------------------------------------------------------------------
// Journal Pre-Flight Checker
// ---------------------------------------------------------------------------
export function runM17Preflight(cfg: M17FigureConfig): M17PreflightCheck[] {
  const checks: M17PreflightCheck[] = [];
  const vis = cfg.series.filter((s) => s.visible && s.points.length > 0);

  checks.push({
    id: 'dpi',
    label: 'Export Resolution (DPI)',
    status: cfg.dpi >= 300 ? 'pass' : 'warn',
    detail: cfg.dpi >= 300 ? `${cfg.dpi} DPI meets Nature/ACS/Elsevier line-art standards.` : `${cfg.dpi} DPI is screen-only; raise to 300 or 600 DPI before submission.`,
    fixable: cfg.dpi < 300,
  });

  checks.push({
    id: 'font',
    label: 'Typography Readability (≥ 7 pt)',
    status: cfg.fontSizePt >= 7 && cfg.fontSizePt <= 14 ? 'pass' : 'warn',
    detail: cfg.fontSizePt >= 7 ? `${cfg.fontSizePt} pt font remains legible at ${cfg.colWidth} column width.` : `${cfg.fontSizePt} pt may be unreadable in print; set ≥ 8 pt.`,
    fixable: cfg.fontSizePt < 7 || cfg.fontSizePt > 14,
  });

  const hasUnits = (lbl: string) => /\(.*\)|\[.*\]|%/.test(lbl);
  const unitOk = hasUnits(cfg.xLabel) && hasUnits(cfg.yLabel);
  checks.push({
    id: 'units',
    label: 'Axis Labels Include Units',
    status: unitOk ? 'pass' : 'warn',
    detail: unitOk ? `X ("${cfg.xLabel}") and Y ("${cfg.yLabel}") contain explicit units.` : 'Add units in parentheses, e.g., "Time (min)" or "Release (%)".',
    fixable: false,
  });

  // Colorblind safety check across visible series
  let cbWarn = false;
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const ca = transformColorForMode(vis[i].color, 'deuteranopia');
      const cb = transformColorForMode(vis[j].color, 'deuteranopia');
      if (colorDistance(ca, cb) < 38) cbWarn = true;
    }
  }
  checks.push({
    id: 'colorblind',
    label: 'Colorblind (Deuteranopia) Contrast',
    status: cbWarn ? 'warn' : 'pass',
    detail: cbWarn ? 'Two series appear close under red-green colorblindness — apply Okabe-Ito Nature palette.' : 'All visible series remain distinguishable under deuteranopia.',
    fixable: cbWarn,
  });

  checks.push({
    id: 'series_count',
    label: 'Plotted Data Presence',
    status: vis.length >= 1 ? 'pass' : 'fail',
    detail: vis.length >= 1 ? `${vis.length} active series (${vis.reduce((s, x) => s + x.points.length, 0)} total points).` : 'Enable or import at least one data series.',
    fixable: false,
  });

  checks.push({
    id: 'provenance',
    label: 'Audit Footnote & Data Gate Tag',
    status: cfg.showAuditFootnote ? 'pass' : 'warn',
    detail: cfg.showAuditFootnote ? `Shows Experiment_ID provenance & [${cfg.dataGate}] gate.` : 'Enable Audit Footnote for reviewer/QA reproducibility.',
    fixable: !cfg.showAuditFootnote,
  });

  return checks;
}

// ---------------------------------------------------------------------------
// Reviewer-Ready Auto Figure Caption Generator
// ---------------------------------------------------------------------------
export function generateM17Caption(
  cfg: M17FigureConfig,
  experimentId: string,
  reg: M17RegressionResult | null,
  stats: M17GroupStatsResult,
  ba: M17BlandAltmanResult | null
): string {
  const vis = cfg.series.filter((s) => s.visible && s.points.length > 0);
  const totalPts = vis.reduce((s, x) => s + x.points.length, 0);
  const parts: string[] = [];
  parts.push(`Figure. ${cfg.title}.`);
  parts.push(
    `Data represent ${vis.length} series (${totalPts} total observations) plotted as ${cfg.chartType.replace(/_/g, ' ')} with ${cfg.yLabel} versus ${cfg.xLabel}` +
      `${cfg.showErrorBars ? ' (error bars indicate ± SD where supplied)' : ''}.`
  );
  if (cfg.showTrendline && reg) {
    parts.push(`Linear regression of ${reg.seriesName}: ${reg.equation} (R² = ${reg.r2.toFixed(4)}, Adj R² = ${reg.adjR2.toFixed(4)}, RMSE = ${reg.rmse.toFixed(4)}, n = ${reg.n}${reg.t90X != null ? `, estimated t₉₀ = ${reg.t90X}` : ''}).`);
  }
  if (cfg.showSignificance && stats.test !== 'none') {
    parts.push(stats.note);
  }
  if (cfg.chartType === 'bland_altman' && ba) {
    parts.push(`Bland–Altman analysis (n = ${ba.n}): mean bias = ${ba.bias}, 95% limits of agreement [${ba.lowerLoa}, ${ba.upperLoa}].`);
  }
  parts.push(`Generated in 19Bench (${experimentId}; source: ${cfg.source.toUpperCase()}; gate: ${cfg.dataGate}; preset: ${cfg.preset}, ${cfg.dpi} DPI).`);
  return parts.join(' ');
}

export function createInitialModule17Assessment(ledger: ExperimentLedger): Module17Assessment {
  const pulled = pullM17SourceData(ledger, 'm16_dissolution', 'Nature');
  const activeFigure: M17FigureConfig = {
    title: pulled.title,
    subtitle: `Experiment ${ledger.experiment_id}`,
    xLabel: pulled.xLabel,
    yLabel: pulled.yLabel,
    y2Label: pulled.y2Label,
    chartType: 'line_symbol',
    preset: 'Nature',
    source: 'm16_dissolution',
    dataGate: pulled.dataGate,
    colorMode: 'normal',
    colWidth: 'double',
    dpi: 300,
    fontSizePt: 9,
    logX: false,
    logY: false,
    showGrid: false,
    showLegend: true,
    showErrorBars: true,
    showTrendline: false,
    showCiBand: true,
    showSignificance: false,
    showDataLabels: false,
    showAuditFootnote: true,
    boxFrame: false,
    series: pulled.series,
    refLines: pulled.refLines,
    customCsv: `Time (min),Control,Batch A,Batch B\n0,0,0,0\n15,24,38,44\n30,41,62,71\n45,55,79,86\n60,67,89,95`,
  };
  return {
    version: 1,
    activeTab: 'studio',
    activeFigure,
    savedFigures: [],
    composerLayout: '2x2',
    composerSlots: [null, null, null, null],
    composerTitle: `${ledger.molecule_name?.trim() || 'Curcumin'} — Composite Publication Figure`,
    updatedAt: new Date().toISOString(),
  };
}
