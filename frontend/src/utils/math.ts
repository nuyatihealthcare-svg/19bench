export interface LinearFitResult {
  n: number;
  slope: number;
  intercept: number;
  r2: number;
  adjR2: number;
  seY: number;
  lod: number;
  loq: number;
  predictions: number[];
  residuals: number[];
  zResiduals: number[];
}

export function fitLinearOLS(xs: number[], ys: number[], p = 1): LinearFitResult {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) {
    return {
      n,
      slope: 0,
      intercept: 0,
      r2: 0,
      adjR2: 0,
      seY: 0,
      lod: 0,
      loq: 0,
      predictions: ys.slice(),
      residuals: ys.map(() => 0),
      zResiduals: ys.map(() => 0),
    };
  }
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = meanY - slope * meanX;
  const predictions = xs.map((x) => slope * x + intercept);
  const residuals = ys.map((y, i) => y - predictions[i]);
  const ssRes = residuals.reduce((a, r) => a + r * r, 0);
  const r2 = syy === 0 ? 1 : 1 - ssRes / syy;
  const adjR2 = n > p + 1 ? 1 - ((1 - r2) * (n - 1)) / (n - p - 1) : r2;
  const seY = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;
  const lod = slope !== 0 ? (3.3 * seY) / Math.abs(slope) : 0;
  const loq = slope !== 0 ? (10.0 * seY) / Math.abs(slope) : 0;
  const zResiduals = seY > 0 ? residuals.map((r) => r / seY) : residuals.map(() => 0);

  return { n, slope, intercept, r2, adjR2, seY, lod, loq, predictions, residuals, zResiduals };
}

export function convertSolubility(
  rawConc: number,
  unit: 'mg/mL' | 'ug/mL' | 'mM',
  mw: number
): { mgMl: number; ugMl: number; mM: number } {
  const safeMw = mw > 0 ? mw : 1;
  let mgMl = rawConc;
  if (unit === 'ug/mL') mgMl = rawConc / 1000;
  if (unit === 'mM') mgMl = (rawConc * safeMw) / 1000;
  return {
    mgMl,
    ugMl: mgMl * 1000,
    mM: (mgMl * 1000) / safeMw,
  };
}

export function calcParticleStats(diameters: number[]) {
  if (diameters.length === 0) {
    return { count: 0, mean: 0, sd: 0, d10: 0, d50: 0, d90: 0, span: 0, pdi: 0 };
  }
  const sorted = [...diameters].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const variance = sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  const sd = Math.sqrt(variance);
  const percentile = (p: number) => {
    const idx = (p / 100) * (n - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };
  const d10 = percentile(10);
  const d50 = percentile(50);
  const d90 = percentile(90);
  const span = d50 > 0 ? (d90 - d10) / d50 : 0;
  const pdi = mean > 0 ? (sd / mean) ** 2 : 0;
  return { count: n, mean, sd, d10, d50, d90, span, pdi };
}

export function calcDissolutionKinetics(
  timepoints: { timeMin: number; testAbsOrPct: number; refPct: number }[],
  mediumVolumeMl: number,
  sampleVolumeMl: number
) {
  // Volume-replacement correction: C_corr(t) = C_t + (V_s / V_m) * sum_{i < t} C_i
  let cumulativeSampled = 0;
  const corrected = timepoints.map((tp) => {
    const rawPct = tp.testAbsOrPct;
    const corrPct = Math.min(100, rawPct + (sampleVolumeMl / Math.max(1, mediumVolumeMl)) * cumulativeSampled);
    cumulativeSampled += rawPct;
    return {
      timeMin: tp.timeMin,
      rawPct,
      corrPct,
      refPct: tp.refPct,
    };
  });

  // f1 & f2 similarity
  const validPairs = corrected.filter((p) => p.timeMin > 0);
  const n = validPairs.length;
  let sumAbsDiff = 0;
  let sumRef = 0;
  let sumSqDiff = 0;
  for (const p of validPairs) {
    sumAbsDiff += Math.abs(p.refPct - p.corrPct);
    sumRef += p.refPct;
    sumSqDiff += (p.refPct - p.corrPct) ** 2;
  }
  const f1 = sumRef > 0 ? (sumAbsDiff / sumRef) * 100 : 0;
  const f2 = n > 0 ? 50 * Math.log10(Math.pow(1 + sumSqDiff / n, -0.5) * 100) : 100;

  // Kinetic models on t > 0 and 0 < Q < 100
  const pts = corrected.filter((p) => p.timeMin > 0 && p.corrPct > 0 && p.corrPct < 99.9);

  // Zero-order: Q = k0 * t + c
  const zeroFit = fitLinearOLS(
    pts.map((p) => p.timeMin),
    pts.map((p) => p.corrPct)
  );

  // First-order: ln(100 - Q) = ln(100) - k1 * t
  const firstFit = fitLinearOLS(
    pts.map((p) => p.timeMin),
    pts.map((p) => Math.log(Math.max(0.01, 100 - p.corrPct)))
  );

  // Higuchi: Q = kH * sqrt(t)
  const higuchiFit = fitLinearOLS(
    pts.map((p) => Math.sqrt(p.timeMin)),
    pts.map((p) => p.corrPct)
  );

  // Korsmeyer-Peppas: ln(Q) = ln(k) + n * ln(t) (typically Q <= 60%)
  const kpPts = pts.filter((p) => p.corrPct <= 65);
  const kpSource = kpPts.length >= 2 ? kpPts : pts;
  const kpFit = fitLinearOLS(
    kpSource.map((p) => Math.log(p.timeMin)),
    kpSource.map((p) => Math.log(p.corrPct))
  );

  // Hixson-Crowell: 100^(1/3) - (100 - Q)^(1/3) = kHC * t
  const hcFit = fitLinearOLS(
    pts.map((p) => p.timeMin),
    pts.map((p) => Math.cbrt(100) - Math.cbrt(Math.max(0, 100 - p.corrPct)))
  );

  // Weibull: ln(-ln(1 - Q/100)) = beta * ln(t) - ln(alpha)
  const weibullFit = fitLinearOLS(
    pts.map((p) => Math.log(p.timeMin)),
    pts.map((p) => Math.log(-Math.log(Math.max(0.001, 1 - p.corrPct / 100))))
  );

  return {
    corrected,
    f1,
    f2,
    models: [
      { name: 'Zero-order', r2: zeroFit.r2, paramLabel: `k0 = ${zeroFit.slope.toFixed(4)} %/min` },
      { name: 'First-order', r2: firstFit.r2, paramLabel: `k1 = ${(-firstFit.slope).toFixed(4)} min⁻¹` },
      { name: 'Higuchi', r2: higuchiFit.r2, paramLabel: `kH = ${higuchiFit.slope.toFixed(4)} %/min⁰·⁵` },
      { name: 'Korsmeyer-Peppas', r2: kpFit.r2, paramLabel: `n = ${kpFit.slope.toFixed(3)}` },
      { name: 'Hixson-Crowell', r2: hcFit.r2, paramLabel: `kHC = ${hcFit.slope.toFixed(4)}` },
      { name: 'Weibull', r2: weibullFit.r2, paramLabel: `β = ${weibullFit.slope.toFixed(3)}` },
    ],
  };
}

export function detectPeaks(points: { x: number; y: number }[], minProminence = 5, mode: 'minima' | 'maxima' = 'minima') {
  const peaks: { x: number; y: number; prominence: number }[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1].y;
    const curr = points[i].y;
    const next = points[i + 1].y;
    if (mode === 'minima' && curr < prev && curr < next) {
      const prom = Math.max(prev - curr, next - curr);
      if (prom >= minProminence) peaks.push({ x: points[i].x, y: curr, prominence: prom });
    } else if (mode === 'maxima' && curr > prev && curr > next) {
      const prom = Math.max(curr - prev, curr - next);
      if (prom >= minProminence) peaks.push({ x: points[i].x, y: curr, prominence: prom });
    }
  }
  return peaks;
}
