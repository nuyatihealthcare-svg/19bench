import type { ExperimentLedger } from '../../types/experiment';
import type {
  M13Gate,
  M13MorphologyParticle,
  M13MorphologySummary,
  M13PbmParams,
  M13PhysicochemicalCouplings,
  M13ReconciliationItem,
  M13RunResult,
  M13SpineMetrics,
  M13WeightBasis,
  Module13Assessment,
} from '../../types/module13';

/** Canonical log-spaced histogram spine: 128 bins spanning 1 nm (10^0) -> 1 mm (10^6 nm). */
export const M13_SPINE_BINS = 128;
export const M13_LOG_MIN = 0; // 1 nm
export const M13_LOG_MAX = 6; // 1,000,000 nm (1 mm)
export const M13_DLOG = (M13_LOG_MAX - M13_LOG_MIN) / M13_SPINE_BINS;

const SPINE_CENTERS_NM: number[] = Array.from({ length: M13_SPINE_BINS }, (_, i) =>
  Math.pow(10, M13_LOG_MIN + (i + 0.5) * M13_DLOG)
);
const SPINE_EDGES_NM: number[] = Array.from({ length: M13_SPINE_BINS + 1 }, (_, i) =>
  Math.pow(10, M13_LOG_MIN + i * M13_DLOG)
);

export function getSpineCentersNm(): number[] {
  return SPINE_CENTERS_NM;
}

export function getSpineEdgesNm(): number[] {
  return SPINE_EDGES_NM;
}

/** Deterministic 64-bit FNV-1a content-addressed provenance hash (hex). */
export function computeM13Hash(payload: unknown): string {
  const str = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `m13-${hex1}${hex2}`;
}

const RUN_CACHE = new Map<string, M13RunResult>();
const MAX_CACHE = 64;

export function getM13CacheSize(): number {
  return RUN_CACHE.size;
}

export function clearM13Cache(): void {
  RUN_CACHE.clear();
}

function normalizeHist(arr: number[]): number[] {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = Number.isFinite(arr[i]) && arr[i] > 0 ? arr[i] : 0;
    sum += v;
  }
  if (sum <= 1e-18) return arr.map(() => 0);
  return arr.map((v) => (Number.isFinite(v) && v > 0 ? v / sum : 0));
}

/** Log-normal density evaluated strictly onto the canonical 128-bin log spine. */
export function makeLogNormalOnSpine(medianNm: number, sigmaG: number): number[] {
  const med = Number.isFinite(medianNm) && medianNm > 0.5 ? Math.min(900000, medianNm) : 150;
  const sg = Number.isFinite(sigmaG) && sigmaG > 1.01 ? Math.min(4, sigmaG) : 1.35;
  const mu = Math.log(med);
  const s = Math.log(sg);
  const raw = SPINE_CENTERS_NM.map((d) => {
    const z = (Math.log(d) - mu) / s;
    return Math.exp(-0.5 * z * z);
  });
  return normalizeHist(raw);
}

/** Exact Number -> Volume conversion on canonical spine (q3 ∝ d^3 · q0). */
export function numberToVolume(q0: number[]): number[] {
  const raw = q0.map((v, i) => {
    const d = SPINE_CENTERS_NM[i];
    return Math.max(0, v) * d * d * d;
  });
  return normalizeHist(raw);
}

/**
 * Volume -> Intensity conversion with smooth Rayleigh (d^6) -> Mie / RGD damping
 * so nano-aggregates show realistic DLS weighting without diverging at micron sizes.
 */
export function volumeToIntensity(
  q3: number[],
  riParticle = 1.54,
  riFluid = 1.333,
  wavelengthNm = 633
): number[] {
  const nRel = Math.max(1.01, (Number.isFinite(riParticle) ? riParticle : 1.54) / Math.max(1.0, Number.isFinite(riFluid) ? riFluid : 1.333));
  const wl = Number.isFinite(wavelengthNm) && wavelengthNm > 200 ? wavelengthNm : 633;
  // Optical size parameter x = π·n_f·d / λ; Rayleigh regime scales as d^3 over volume,
  // transitioning smoothly via form-factor envelope as x >= 1.
  const raw = q3.map((v, i) => {
    const d = SPINE_CENTERS_NM[i];
    const x = (Math.PI * (Number.isFinite(riFluid) ? riFluid : 1.333) * d) / wl;
    const contrast = Math.pow((nRel * nRel - 1) / (nRel * nRel + 2), 2);
    const rayleighFactor = Math.pow(d, 3);
    const mieDamp = 1 / (1 + Math.pow(x * 0.72, 2.35));
    return Math.max(0, v) * contrast * rayleighFactor * mieDamp;
  });
  return normalizeHist(raw);
}

/** Compute exact percentiles, moments, D[3,2], D[4,3], Span, Z-avg, and PDI from any canonical distribution. */
export function computeDistributionMetrics(distRaw: number[], basis: M13WeightBasis): M13SpineMetrics {
  const dist = normalizeHist(distRaw);
  const totalWeight = distRaw.reduce((s, v) => s + (Number.isFinite(v) && v > 0 ? v : 0), 0);

  if (totalWeight <= 1e-18) {
    return {
      basis, d10Nm: 0, d50Nm: 0, d90Nm: 0, span: 0, d32Nm: 0, d43Nm: 0,
      meanNm: 0, sigmaNm: 0, modeNm: 0, zAvgNm: 0, pdi: 0, uniformity: 0, totalWeight: 0,
    };
  }

  let cum = 0;
  let d10Nm = 0;
  let d50Nm = 0;
  let d90Nm = 0;
  let sumM0 = 0;
  let sumM1 = 0;
  let sumM2 = 0;
  let sumM3 = 0;
  let sumM4 = 0;
  let invD = 0;
  let modeIdx = 0;
  let modeVal = -1;

  for (let i = 0; i < M13_SPINE_BINS; i++) {
    const w = dist[i];
    const d = SPINE_CENTERS_NM[i];
    const prevCum = cum;
    cum += w;
    if (d10Nm === 0 && cum >= 0.1) {
      const f = w > 0 ? (0.1 - prevCum) / w : 0;
      d10Nm = SPINE_EDGES_NM[i] * Math.pow(SPINE_EDGES_NM[i + 1] / SPINE_EDGES_NM[i], Math.max(0, Math.min(1, f)));
    }
    if (d50Nm === 0 && cum >= 0.5) {
      const f = w > 0 ? (0.5 - prevCum) / w : 0;
      d50Nm = SPINE_EDGES_NM[i] * Math.pow(SPINE_EDGES_NM[i + 1] / SPINE_EDGES_NM[i], Math.max(0, Math.min(1, f)));
    }
    if (d90Nm === 0 && cum >= 0.9) {
      const f = w > 0 ? (0.9 - prevCum) / w : 0;
      d90Nm = SPINE_EDGES_NM[i] * Math.pow(SPINE_EDGES_NM[i + 1] / SPINE_EDGES_NM[i], Math.max(0, Math.min(1, f)));
    }
    if (w > modeVal) {
      modeVal = w;
      modeIdx = i;
    }
    const d2 = d * d;
    sumM0 += w;
    sumM1 += w * d;
    sumM2 += w * d2;
    sumM3 += w * d2 * d;
    sumM4 += w * d2 * d2;
    if (d > 0) invD += w / d;
  }

  const meanNm = sumM1 / Math.max(1e-18, sumM0);
  const variance = Math.max(0, sumM2 / Math.max(1e-18, sumM0) - meanNm * meanNm);
  const sigmaNm = Math.sqrt(variance);
  const pdi = meanNm > 0 ? Math.min(1.0, (sigmaNm / meanNm) * (sigmaNm / meanNm)) : 0;
  const zAvgNm = invD > 0 ? sumM0 / invD : meanNm;
  const d32Nm = sumM2 > 0 ? sumM3 / sumM2 : meanNm;
  const d43Nm = sumM3 > 0 ? sumM4 / sumM3 : meanNm;
  const span = d50Nm > 0 ? (d90Nm - d10Nm) / d50Nm : 0;
  const modeNm = SPINE_CENTERS_NM[modeIdx];

  // ISO uniformity = sum(w_i * |d_i - d50|) / (d50 * sum(w_i))
  let absDev = 0;
  for (let i = 0; i < M13_SPINE_BINS; i++) absDev += dist[i] * Math.abs(SPINE_CENTERS_NM[i] - d50Nm);
  const uniformity = d50Nm > 0 ? absDev / d50Nm : 0;

  return {
    basis,
    d10Nm: Number(d10Nm.toFixed(1)),
    d50Nm: Number(d50Nm.toFixed(1)),
    d90Nm: Number(d90Nm.toFixed(1)),
    span: Number(span.toFixed(3)),
    d32Nm: Number(d32Nm.toFixed(1)),
    d43Nm: Number(d43Nm.toFixed(1)),
    meanNm: Number(meanNm.toFixed(1)),
    sigmaNm: Number(sigmaNm.toFixed(1)),
    modeNm: Number(modeNm.toFixed(1)),
    zAvgNm: Number(zAvgNm.toFixed(1)),
    pdi: Number(pdi.toFixed(3)),
    uniformity: Number(uniformity.toFixed(3)),
    totalWeight: Number(totalWeight.toFixed(4)),
  };
}

/**
 * Discretized Population-Balance Model (PBM) on the canonical log spine.
 * Combines:
 *   1. Growth drift (G = dD/dt)
 *   2. Brownian + orthokinetic (shear) Smoluchowski aggregation (α · β_agg)
 *   3. Breakage / sonication fragmentation (shifts mass down by 2^(1/3))
 */
export function runPbmSimulation(params: M13PbmParams): {
  initialVol: number[];
  numberDist: number[];
  volumeDist: number[];
  intensityDist: number[];
  massRetentionPct: number;
} {
  const initNum = makeLogNormalOnSpine(params.initialMedianNm, params.initialSigmaG);
  const initialVol = numberToVolume(initNum);
  const initMass = initialVol.reduce((s, v) => s + v, 0) || 1;

  // Map onto volume-fraction state vector for conservative stepping
  let vol = [...initialVol];
  const durMin = Number.isFinite(params.durationMin) ? Math.max(0, Math.min(1440, params.durationMin)) : 60;
  const steps = Math.max(1, Math.min(48, Math.ceil(durMin / 10)));
  const dtMin = durMin / steps;

  const G = Number.isFinite(params.growthRateNmMin) ? Math.max(0, Math.min(50, params.growthRateNmMin)) : 0;
  const alpha = Number.isFinite(params.aggregationAlpha) ? Math.max(0, Math.min(1, params.aggregationAlpha)) : 0;
  const shear = Number.isFinite(params.shearRateSInv) ? Math.max(0, Math.min(10000, params.shearRateSInv)) : 0;
  const brk = Number.isFinite(params.breakageRate) ? Math.max(0, Math.min(0.2, params.breakageRate)) : 0;
  const tempK = (Number.isFinite(params.temperatureC) ? Math.max(0, Math.min(120, params.temperatureC)) : 25) + 273.15;
  const viscPaS = Math.max(0.0002, (Number.isFinite(params.viscosityMpas) ? params.viscosityMpas : 0.89) * 1e-3);

  // Dimensionless normalized Brownian + shear aggregation propensity
  const kBrownian = (tempK / 298.15) * (0.00089 / viscPaS) * 0.004;
  const kShear = shear * 1.2e-5;
  const aggProbBase = Math.min(0.22, alpha * (kBrownian + kShear) * dtMin);

  // Precompute doublet shift in log-bins: Δlog10(d) = log10(2^(1/3)) ≈ 0.10034
  const doubletBins = Math.max(1, Math.round(Math.log10(Math.cbrt(2)) / M13_DLOG));

  for (let s = 0; s < steps; s++) {
    const next = new Array<number>(M13_SPINE_BINS).fill(0);
    for (let i = 0; i < M13_SPINE_BINS; i++) {
      const m = vol[i];
      if (m <= 1e-12) continue;

      // Growth fraction moving to bin i+1
      const d = SPINE_CENTERS_NM[i];
      const dEdgeSpan = SPINE_EDGES_NM[i + 1] - SPINE_EDGES_NM[i];
      const fGrow = dEdgeSpan > 0 ? Math.min(0.45, (G * dtMin) / dEdgeSpan) : 0;

      // Aggregation doublet formation probability (slightly stronger for sub-micron particles)
      const fAgg = Math.min(0.35, aggProbBase * (d < 2000 ? 1.0 : 0.45));

      // Breakage probability (stronger on larger fragile aggregates)
      const fBrk = d > 150 ? Math.min(0.35, brk * dtMin * Math.min(2.5, Math.pow(d / 300, 0.35))) : 0;

      const sumOut = fGrow + fAgg + fBrk;
      const scale = sumOut > 0.85 ? 0.85 / sumOut : 1;
      const oGrow = fGrow * scale;
      const oAgg = fAgg * scale;
      const oBrk = fBrk * scale;

      next[i] += m * (1 - oGrow - oAgg - oBrk);
      next[Math.min(M13_SPINE_BINS - 1, i + 1)] += m * oGrow;
      next[Math.min(M13_SPINE_BINS - 1, i + doubletBins)] += m * oAgg;
      next[Math.max(0, i - doubletBins)] += m * oBrk;
    }
    vol = next;
  }

  const finalMass = vol.reduce((s, v) => s + v, 0);
  const massRetentionPct = Number(((finalMass / initMass) * 100).toFixed(2));
  const volumeDist = normalizeHist(vol);

  // Convert Volume back to Number (q0 ∝ q3 / d^3)
  const rawNum = volumeDist.map((v, i) => {
    const d = SPINE_CENTERS_NM[i];
    return v / Math.max(1e-6, d * d * d);
  });
  const numberDist = normalizeHist(rawNum);
  const intensityDist = volumeToIntensity(volumeDist, params.riParticle, params.riFluid, params.wavelengthNm);

  return { initialVol, numberDist, volumeDist, intensityDist, massRetentionPct };
}

/** Bin arbitrary particle diameters (nm) onto the canonical 128-bin log spine. */
export function binDiametersOntoSpine(diametersNm: number[]): number[] {
  const counts = new Array<number>(M13_SPINE_BINS).fill(0);
  for (const d of diametersNm) {
    if (!Number.isFinite(d) || d <= 0) continue;
    const lg = Math.log10(d);
    const idx = Math.floor((lg - M13_LOG_MIN) / M13_DLOG);
    if (idx >= 0 && idx < M13_SPINE_BINS) counts[idx] += 1;
    else if (idx < 0) counts[0] += 1;
    else counts[M13_SPINE_BINS - 1] += 1;
  }
  return normalizeHist(counts);
}

/**
 * Analyze microscopy/stereology particle table: separates primary particles vs aggregates,
 * applies 2D -> 3D stereology correction (d_3D = (4/π) * d_2D), and bins onto canonical log spine.
 */
export function analyzeMorphology(
  particles: M13MorphologyParticle[],
  imageVerified: boolean
): M13MorphologySummary {
  const valid = particles.filter((p) => Number.isFinite(p.ecdNm) && p.ecdNm > 0);
  if (valid.length === 0) {
    const zero = new Array<number>(M13_SPINE_BINS).fill(0);
    return {
      gate: 'SIMULATED',
      totalCount: 0,
      primaryCount: 0,
      aggregateCount: 0,
      aggregatePct: 0,
      meanEcdNm: 0,
      stereology3dNm: 0,
      meanAspectRatio: 0,
      meanCircularity: 0,
      meanSolidity: 0,
      primaryCurveNum: zero,
      aggregateCurveNum: zero,
      combinedCurveNum: zero,
      metrics: computeDistributionMetrics(zero, 'number'),
    };
  }

  const sortedEcd = [...valid].map((p) => p.ecdNm).sort((a, b) => a - b);
  const medianEcd = sortedEcd[sortedEcd.length >> 1];

  const classified = valid.map((p) => {
    const ar = Number.isFinite(p.aspectRatio) && p.aspectRatio >= 1 ? p.aspectRatio : 1;
    const circ = Number.isFinite(p.circularity) ? Math.max(0, Math.min(1, p.circularity)) : 0.85;
    const isAgg = p.isAggregate || ar > 1.85 || circ < 0.62 || p.ecdNm > medianEcd * 2.2;
    return { ...p, aspectRatio: ar, circularity: circ, isAggregate: isAgg };
  });

  const primaries = classified.filter((p) => !p.isAggregate);
  const aggregates = classified.filter((p) => p.isAggregate);

  const meanEcdNm = classified.reduce((s, p) => s + p.ecdNm, 0) / classified.length;
  const stereology3dNm = (4 / Math.PI) * meanEcdNm;
  const meanAspectRatio = classified.reduce((s, p) => s + p.aspectRatio, 0) / classified.length;
  const meanCircularity = classified.reduce((s, p) => s + p.circularity, 0) / classified.length;
  const meanSolidity = classified.reduce((s, p) => s + (Number.isFinite(p.solidity) ? p.solidity : 0.9), 0) / classified.length;

  const combinedCurveNum = binDiametersOntoSpine(classified.map((p) => p.ecdNm));
  const primaryCurveNum = binDiametersOntoSpine(primaries.map((p) => p.ecdNm));
  const aggregateCurveNum = binDiametersOntoSpine(aggregates.map((p) => p.ecdNm));

  return {
    gate: imageVerified ? 'IMAGE_VERIFIED' : 'SIMULATED',
    totalCount: classified.length,
    primaryCount: primaries.length,
    aggregateCount: aggregates.length,
    aggregatePct: Number(((aggregates.length / classified.length) * 100).toFixed(1)),
    meanEcdNm: Number(meanEcdNm.toFixed(1)),
    stereology3dNm: Number(stereology3dNm.toFixed(1)),
    meanAspectRatio: Number(meanAspectRatio.toFixed(2)),
    meanCircularity: Number(meanCircularity.toFixed(3)),
    meanSolidity: Number(meanSolidity.toFixed(3)),
    primaryCurveNum,
    aggregateCurveNum,
    combinedCurveNum,
    metrics: computeDistributionMetrics(combinedCurveNum, 'number'),
  };
}

/**
 * Physicochemical couplings: SSA, A/V, Stokes settling velocity, porosity,
 * Carr's Index, Hausner Ratio, USP <1174> flowability, and botanical size fractions.
 */
export function computePhysicochemicalCouplings(
  volDist: number[],
  metricsVol: M13SpineMetrics,
  pbm: M13PbmParams,
  powder: Module13Assessment['powderQc']
): M13PhysicochemicalCouplings {
  const rhoP = Math.max(0.2, Number.isFinite(pbm.particleDensityGcm3) ? pbm.particleDensityGcm3 : 1.25);
  const rhoF = Math.max(0.2, Number.isFinite(pbm.fluidDensityGcm3) ? pbm.fluidDensityGcm3 : 0.997);
  const etaPaS = Math.max(0.0002, (Number.isFinite(pbm.viscosityMpas) ? pbm.viscosityMpas : 0.89) * 1e-3);

  const d32M = Math.max(1e-9, metricsVol.d32Nm * 1e-9);
  const d50M = Math.max(1e-9, metricsVol.d50Nm * 1e-9);
  const d90M = Math.max(1e-9, metricsVol.d90Nm * 1e-9);

  // SSA = 6 / (ρ_kg/m3 · D[3,2]_m) converted to m^2/g
  const ssaM2g = 6 / (rhoP * 1e6 * d32M);
  const surfaceToVolumeInvM = 6 / d32M;

  // Stokes settling velocity: v = (ρp - ρf) * g * d^2 / (18 * η) [m/s]
  const deltaRhoKgM3 = (rhoP - rhoF) * 1000;
  const g = 9.80665;
  const stokes50Ms = (deltaRhoKgM3 * g * d50M * d50M) / (18 * etaPaS);
  const stokes90Ms = (deltaRhoKgM3 * g * d90M * d90M) / (18 * etaPaS);

  const sedTime50Hr = Math.abs(stokes50Ms) > 1e-12 ? Math.min(99999, 0.1 / Math.abs(stokes50Ms) / 3600) : 99999;
  const sedTime90Hr = Math.abs(stokes90Ms) > 1e-12 ? Math.min(99999, 0.1 / Math.abs(stokes90Ms) / 3600) : 99999;

  // Powder QC (USP <1174>)
  const bulk = Math.max(0.05, Number.isFinite(powder.bulkDensityGcm3) ? powder.bulkDensityGcm3 : 0.42);
  const tap = Math.max(bulk, Number.isFinite(powder.tapDensityGcm3) ? powder.tapDensityGcm3 : 0.52);
  const trueD = Math.max(tap, Number.isFinite(powder.trueDensityGcm3) ? powder.trueDensityGcm3 : rhoP);

  const porosityPct = Math.max(0, Math.min(98, (1 - bulk / trueD) * 100));
  const carrIndex = Math.max(0, Math.min(100, ((tap - bulk) / tap) * 100));
  const hausnerRatio = tap / bulk;

  const flowabilityGrade: M13PhysicochemicalCouplings['flowabilityGrade'] =
    carrIndex <= 10 ? 'Excellent'
    : carrIndex <= 15 ? 'Good'
    : carrIndex <= 20 ? 'Fair'
    : carrIndex <= 25 ? 'Passable'
    : carrIndex <= 31 ? 'Poor'
    : carrIndex <= 37 ? 'Very Poor'
    : 'Very, Very Poor';

  // Volume fractions across canonical log spine
  let nano = 0;
  let submicron = 0;
  let fines = 0;
  let coarse = 0;
  const norm = normalizeHist(volDist);
  for (let i = 0; i < M13_SPINE_BINS; i++) {
    const d = SPINE_CENTERS_NM[i];
    if (d < 100) nano += norm[i];
    if (d < 1000) submicron += norm[i];
    if (d < 10000) fines += norm[i];
    if (d > 500000) coarse += norm[i];
  }

  return {
    ssaM2g: Number(ssaM2g.toFixed(2)),
    surfaceToVolumeInvM: Math.round(surfaceToVolumeInvM),
    stokesD50UmS: Number((stokes50Ms * 1e6).toFixed(4)),
    stokesD90UmS: Number((stokes90Ms * 1e6).toFixed(4)),
    sedimentTime10cmHrD50: Number(sedTime50Hr.toFixed(1)),
    sedimentTime10cmHrD90: Number(sedTime90Hr.toFixed(1)),
    porosityPct: Number(porosityPct.toFixed(1)),
    carrIndex: Number(carrIndex.toFixed(1)),
    hausnerRatio: Number(hausnerRatio.toFixed(2)),
    flowabilityGrade,
    finesLt10UmPct: Number((fines * 100).toFixed(1)),
    coarseGt500UmPct: Number((coarse * 100).toFixed(1)),
    nanoFractionLt100NmPct: Number((nano * 100).toFixed(1)),
    submicronFractionLt1UmPct: Number((submicron * 100).toFixed(1)),
  };
}

/** Bin weighted CSV (sizeNm, weight) pairs onto the canonical 128-bin log spine. */
export function binWeightedPairsOntoSpine(
  pairs: Array<{ sizeNm: number; weight: number }>
): number[] {
  const bins = new Array<number>(M13_SPINE_BINS).fill(0);
  for (const p of pairs) {
    if (!Number.isFinite(p.sizeNm) || !Number.isFinite(p.weight) || p.sizeNm <= 0 || p.weight <= 0) continue;
    const lg = Math.log10(p.sizeNm);
    const idx = Math.floor((lg - M13_LOG_MIN) / M13_DLOG);
    if (idx >= 0 && idx < M13_SPINE_BINS) bins[idx] += p.weight;
    else if (idx < 0) bins[0] += p.weight;
    else bins[M13_SPINE_BINS - 1] += p.weight;
  }
  return normalizeHist(bins);
}

/**
 * Execute the complete canonical Module 13 reconciliation pipeline with
 * content-addressed provenance caching over ALL particles and CSV points.
 */
export function runModule13Pipeline(
  assessment: Module13Assessment,
  executionTier: 'MAIN' | 'WORKER' = 'MAIN'
): M13RunResult {
  const hashInput = {
    pbm: assessment.pbm,
    dls: assessment.dls,
    ld: assessment.ld,
    nta: assessment.nta,
    pAll: assessment.particles.map((p) => [p.ecdNm, p.aspectRatio, p.circularity, p.isAggregate ? 1 : 0]),
    imgV: assessment.imageVerified,
    powder: assessment.powderQc,
    csvBasis: assessment.uploadedCsvBasis || 'volume',
    csvAll: assessment.uploadedCsvPairs ? assessment.uploadedCsvPairs.map((c) => [c.sizeNm, c.weight]) : [],
  };
  const provenanceHash = computeM13Hash(hashInput);
  const cached = RUN_CACHE.get(provenanceHash);
  if (cached) {
    return { ...cached, executionTier: 'CACHE', computeMs: 0 };
  }

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  // 1. PBM on canonical log spine
  const pbmOut = runPbmSimulation(assessment.pbm);
  const pbmMetricsNum = computeDistributionMetrics(pbmOut.numberDist, 'number');
  const pbmMetricsVol = computeDistributionMetrics(pbmOut.volumeDist, 'volume');
  const pbmMetricsInt = computeDistributionMetrics(pbmOut.intensityDist, 'intensity');

  // 2. Instrument distributions projected onto the SAME canonical log spine
  const ldVolume =
    assessment.ld.enabled && assessment.ld.d50Um > 0
      ? (() => {
          const d50Nm = assessment.ld.d50Um * 1000;
          const d90Nm = Math.max(d50Nm * 1.05, assessment.ld.d90Um * 1000);
          const sg = Math.max(1.12, Math.min(3.5, Math.pow(d90Nm / d50Nm, 1 / 1.2815)));
          return makeLogNormalOnSpine(d50Nm, sg);
        })()
      : undefined;
  const ldMetrics = ldVolume ? computeDistributionMetrics(ldVolume, 'volume') : undefined;

  const dlsIntensity =
    assessment.dls.enabled && assessment.dls.zAvgNm > 0
      ? makeLogNormalOnSpine(assessment.dls.zAvgNm, Math.max(1.08, Math.exp(Math.sqrt(Math.max(0.01, assessment.dls.pdi)))))
      : undefined;

  const ntaNumber =
    assessment.nta.enabled && assessment.nta.meanNm > 0
      ? makeLogNormalOnSpine(assessment.nta.modeNm || assessment.nta.meanNm, 1.28)
      : undefined;

  const uploadedCsvCurve =
    assessment.uploadedCsvPairs && assessment.uploadedCsvPairs.length > 0
      ? binWeightedPairsOntoSpine(assessment.uploadedCsvPairs)
      : undefined;
  const uploadedCsvMetrics =
    uploadedCsvCurve && uploadedCsvCurve.some((v) => v > 0)
      ? computeDistributionMetrics(uploadedCsvCurve, assessment.uploadedCsvBasis || 'volume')
      : undefined;

  // 3. Microscopy / Stereology
  const morphology = analyzeMorphology(assessment.particles, assessment.imageVerified);

  // 4. Physicochemical couplings driven by primary volume distribution (calibrated LD if available, else PBM)
  const primaryVol = ldVolume && assessment.ld.calibrated ? ldVolume : pbmOut.volumeDist;
  const primaryMetricsVol = ldMetrics && assessment.ld.calibrated ? ldMetrics : pbmMetricsVol;
  const couplings = computePhysicochemicalCouplings(primaryVol, primaryMetricsVol, assessment.pbm, assessment.powderQc);

  // 5. Explicit Provenance Gates
  const activeGates: M13Gate[] = ['SIMULATED'];
  if (assessment.imageVerified && morphology.totalCount > 0) activeGates.push('IMAGE_VERIFIED');
  if ((assessment.dls.enabled && assessment.dls.calibrated) || (assessment.ld.enabled && assessment.ld.calibrated) || (assessment.nta.enabled && assessment.nta.calibrated)) {
    activeGates.push('CALIBRATED');
  }
  if (!assessment.powderQc.assayConfirmed) activeGates.push('ASSAY_REQUIRED');
  const primaryGate: M13Gate = activeGates.includes('CALIBRATED')
    ? 'CALIBRATED'
    : activeGates.includes('IMAGE_VERIFIED')
    ? 'IMAGE_VERIFIED'
    : 'SIMULATED';

  // 6. Cross-instrument reconciliation & diagnostics
  const reconciliation: M13ReconciliationItem[] = [];
  const dlsVsLdRatio =
    assessment.dls.enabled && assessment.ld.enabled && assessment.ld.d50Um > 0
      ? Number((assessment.dls.zAvgNm / (assessment.ld.d50Um * 1000)).toFixed(2))
      : undefined;
  const dlsVsTemRatio =
    assessment.dls.enabled && morphology.meanEcdNm > 0
      ? Number((assessment.dls.zAvgNm / morphology.meanEcdNm).toFixed(2))
      : undefined;

  if (dlsVsTemRatio != null && dlsVsTemRatio > 1.45) {
    reconciliation.push({
      code: 'DLS_TEM_BIAS',
      severity: 'WARNING',
      title: `DLS Z-avg is ${dlsVsTemRatio}× Microscopy ECD`,
      detail: 'Classic Rayleigh d⁶ intensity weighting plus solvation shell & loose aggregates inflate DLS Z-average relative to dried TEM/SEM number-based ECD.',
    });
  } else if (dlsVsTemRatio != null) {
    reconciliation.push({
      code: 'DLS_TEM_OK',
      severity: 'OK',
      title: `DLS ↔ Microscopy aligned (${dlsVsTemRatio}×)`,
      detail: 'Hydrodynamic Z-average and dried microscopy ECD fall within expected narrow-disperse hydration margin.',
    });
  }

  if (assessment.dls.enabled && assessment.dls.pdi > 0.3) {
    reconciliation.push({
      code: 'DLS_HIGH_PDI',
      severity: 'WARNING',
      title: `Broad / Multimodal DLS PDI (${assessment.dls.pdi.toFixed(2)})`,
      detail: 'PDI > 0.30 indicates broad or multimodal populations — cumulants Z-average alone is unreliable; pair with volume/number distribution & microscopy.',
    });
  }

  if (assessment.ld.enabled && (assessment.ld.obscurationPct < 5 || assessment.ld.obscurationPct > 25)) {
    reconciliation.push({
      code: 'LD_OBSC_OOR',
      severity: 'WARNING',
      title: `Laser Diffraction Obscuration Out of Window (${assessment.ld.obscurationPct}%)`,
      detail: 'Optimal Fraunhofer/Mie obscuration is 10–20%. Low obscuration adds noise; high obscuration causes multiple scattering.',
    });
  }

  if (morphology.aggregatePct > 15) {
    reconciliation.push({
      code: 'AGG_FRACTION_HIGH',
      severity: 'CRITICAL',
      title: `Elevated Aggregate Fraction (${morphology.aggregatePct}%)`,
      detail: 'More than 15% of imaged particles flagged as aggregates (AR > 1.85, circularity < 0.62, or ECD > 2.2× median). Optimize sonication/surfactant stabilizer.',
    });
  }

  if (!assessment.powderQc.assayConfirmed) {
    reconciliation.push({
      code: 'ASSAY_GATE',
      severity: 'INFO',
      title: 'ASSAY_REQUIRED Gate Active',
      detail: 'Physical sizing does not confirm chemical potency or uniformity — verify HPLC/content-uniformity assay before release.',
    });
  }

  if (couplings.stokesD50UmS < -0.01 || couplings.stokesD90UmS < -0.05) {
    reconciliation.push({
      code: 'CREAMING_RISK',
      severity: 'INFO',
      title: `Buoyant Creaming Risk (D50 ≈ ${couplings.stokesD50UmS} µm/s)`,
      detail: 'Particle/droplet density is lower than fluid density (Δρ < 0) — emulsion droplets migrate upward and may cream during storage.',
    });
  } else if (Math.abs(couplings.stokesD90UmS) > 10) {
    reconciliation.push({
      code: 'SETTLING_RISK',
      severity: 'INFO',
      title: `Fast Coarse-Tail Settling (D90 ≈ ${couplings.stokesD90UmS} µm/s)`,
      detail: `10 cm gravity sedimentation at D90 takes ~${couplings.sedimentTime10cmHrD90} h — consider viscosity modifier or size reduction.`,
    });
  }

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const result: M13RunResult = {
    provenanceHash,
    executionTier,
    computeMs: Number(Math.max(0.05, nowMs - t0).toFixed(2)),
    generatedAt: new Date().toISOString(),
    activeGates,
    primaryGate,
    spineCentersNm: SPINE_CENTERS_NM,
    pbmInitialVol: pbmOut.initialVol,
    pbmNumber: pbmOut.numberDist,
    pbmVolume: pbmOut.volumeDist,
    pbmIntensity: pbmOut.intensityDist,
    pbmMetricsNum,
    pbmMetricsVol,
    pbmMetricsInt,
    pbmMassRetentionPct: pbmOut.massRetentionPct,
    ldVolume,
    ldMetrics,
    dlsIntensity,
    ntaNumber,
    uploadedCsvCurve: uploadedCsvCurve && uploadedCsvCurve.some((v) => v > 0) ? uploadedCsvCurve : undefined,
    uploadedCsvMetrics,
    morphology,
    couplings,
    reconciliation,
    dlsVsLdRatio,
    dlsVsTemRatio,
    summary: `Gate: ${primaryGate} · PBM D50=${pbmMetricsVol.d50Nm} nm (vol) / Span=${pbmMetricsVol.span} · SSA=${couplings.ssaM2g} m²/g · Aggregates=${morphology.aggregatePct}% · Hash ${provenanceHash}.`,
  };

  if (RUN_CACHE.size >= MAX_CACHE) {
    const oldest = RUN_CACHE.keys().next().value;
    if (oldest) RUN_CACHE.delete(oldest);
  }
  RUN_CACHE.set(provenanceHash, result);
  return result;
}

/** Parse particle size distribution CSV (size_nm or size_um, weight). */
export function parseM13DistributionCsv(raw: string): { pairs: Array<{ sizeNm: number; weight: number }>; unit: 'nm' | 'um' } {
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/^\uFEFF/, '').trim()).filter((l) => l && !l.startsWith('#'));
  const isUm = lines.length > 0 && /um|µm|micron/i.test(lines[0]);
  const pairs: Array<{ sizeNm: number; weight: number }> = [];
  for (const line of lines) {
    const parts = /[,\t;]/.test(line) ? line.split(/[,\t;]/).map((c) => c.trim()) : line.split(/\s+/);
    if (parts.length < 2) continue;
    const rawSize = Number(parts[0]);
    const weight = Number(parts[1]);
    if (Number.isFinite(rawSize) && Number.isFinite(weight) && rawSize > 0 && weight >= 0) {
      pairs.push({ sizeNm: isUm ? rawSize * 1000 : rawSize, weight });
    }
  }
  return { pairs, unit: isUm ? 'um' : 'nm' };
}

/** Create realistic particles from a raw list of ECD diameters (backward-compatible with ledger.m13.diametersNm). */
export function buildParticlesFromDiameters(diametersNm: number[]): M13MorphologyParticle[] {
  return diametersNm
    .filter((d) => Number.isFinite(d) && d > 0)
    .map((d, i) => {
      const ar = Number((1.08 + ((i * 37) % 100) / 160).toFixed(2));
      const circ = Number((0.92 - ((i * 19) % 100) / 420).toFixed(3));
      const fMax = Number((d * Math.sqrt(ar)).toFixed(1));
      const fMin = Number((d / Math.sqrt(ar)).toFixed(1));
      return {
        id: `P-${i + 1}`,
        ecdNm: Number(d.toFixed(1)),
        feretMaxNm: fMax,
        feretMinNm: fMin,
        aspectRatio: ar,
        circularity: circ,
        solidity: Number(Math.min(0.99, circ + 0.06).toFixed(3)),
        isAggregate: ar > 1.85 || circ < 0.62,
      };
    });
}

export function createInitialModule13Assessment(ledger?: ExperimentLedger): Module13Assessment {
  const existingDiameters =
    ledger?.m13?.diametersNm && ledger.m13.diametersNm.length > 0
      ? ledger.m13.diametersNm
      : [112, 128, 134, 141, 148, 155, 162, 171, 178, 189, 195, 206, 218, 290, 412];
  return {
    version: 1,
    activeSection: 'overview',
    sampleName: ledger?.molecule_name?.trim() || 'Curcumin SLN (EXP-2026-CUR-SLN-01)',
    pbm: {
      initialMedianNm: 145,
      initialSigmaG: 1.32,
      growthRateNmMin: 0.4,
      shearRateSInv: 250,
      aggregationAlpha: 0.15,
      breakageRate: 0.02,
      durationMin: 60,
      particleDensityGcm3: 1.24,
      fluidDensityGcm3: 0.997,
      viscosityMpas: 0.89,
      temperatureC: 25,
      riParticle: 1.54,
      riFluid: 1.333,
      wavelengthNm: 633,
    },
    dls: {
      enabled: true,
      calibrated: true,
      zAvgNm: 186,
      pdi: 0.21,
      zetaMv: -28.4,
      attenuator: 7,
      tempC: 25,
    },
    ld: {
      enabled: true,
      calibrated: false,
      d10Um: 0.11,
      d50Um: 0.19,
      d90Um: 0.42,
      obscurationPct: 14.2,
      riParticle: 1.54,
    },
    nta: {
      enabled: true,
      calibrated: false,
      meanNm: 162,
      modeNm: 148,
      concentrationPerMl: 3.4e11,
    },
    particles: buildParticlesFromDiameters(existingDiameters),
    imageName: ledger?.m13?.imageName,
    pixelScaleNmPerPx: ledger?.m13?.pixelScaleNmPerPx || 2.5,
    imageVerified: false,
    powderQc: {
      bulkDensityGcm3: 0.44,
      tapDensityGcm3: 0.53,
      trueDensityGcm3: 1.24,
      moisturePct: 2.1,
      botanicalSieveMesh: '#60 (250 µm)',
      assayConfirmed: false,
    },
    updatedAt: new Date().toISOString(),
  };
}
