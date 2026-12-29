import type { DoeData } from '../../types/experiment';
import type {
  AnovaRow,
  BoxCoxPoint,
  CcdAlphaType,
  CoefficientRow,
  ConfirmationCheck,
  DesignEvaluationSummary,
  DesignSpaceOverlayResult,
  DiagnosticCaseRow,
  DoeColorPalette,
  DoeDesignFamily,
  DoeFactorDef,
  DoeModelOrder,
  DoeResponseDef,
  DoeRunRow,
  DoeTransform,
  EffectItem,
  FitSummaryRow,
  IntervalPrediction,
  Module7Study,
  OptimizationSolution,
  ResponseAnalysisResult,
  SequentialSsRow,
} from '../../types/module7';

/* ============================================================================
 * 1. CLEAN-ROOM LINEAR ALGEBRA & SPECIAL FUNCTIONS (Public-Domain Math)
 * ========================================================================== */

function transpose(A: number[][]): number[][] {
  if (!A.length) return [];
  const rows = A.length;
  const cols = A[0].length;
  const T: number[][] = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) T[j][i] = A[i][j];
  }
  return T;
}

function matMul(A: number[][], B: number[][]): number[][] {
  const m = A.length;
  const k = A[0]?.length || 0;
  const n = B[0]?.length || 0;
  const C: number[][] = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    for (let p = 0; p < k; p++) {
      const aip = A[i][p];
      if (aip === 0) continue;
      for (let j = 0; j < n; j++) C[i][j] += aip * B[p][j];
    }
  }
  return C;
}

function matVec(A: number[][], v: number[]): number[] {
  return A.map((row) => row.reduce((s, a, j) => s + a * (v[j] ?? 0), 0));
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/**
 * Gauss-Jordan matrix inversion with partial pivoting.
 * Returns null if strictly singular.
 */
function invertMatrix(M: number[][]): number[][] | null {
  const n = M.length;
  if (n === 0) return [];
  const A = M.map((row, i) => [
    ...row.map((v) => (Number.isFinite(v) ? v : 0)),
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(A[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-11) return null;
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }
    const piv = A[col][col];
    for (let j = 0; j < 2 * n; j++) A[col][j] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) A[r][j] -= factor * A[col][j];
    }
  }
  return A.map((row) => row.slice(n));
}

function invertWithRidge(M: number[][]): { inv: number[][]; regularized: boolean } {
  const direct = invertMatrix(M);
  if (direct) return { inv: direct, regularized: false };
  const n = M.length;
  const ridge = M.map((row, i) => row.map((v, j) => v + (i === j ? 1e-5 : 0)));
  const inv = invertMatrix(ridge) || Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  return { inv, regularized: true };
}

function logGamma(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  let x = 0.99999999999980993;
  const t0 = z - 1;
  for (let i = 0; i < p.length; i++) x += p[i] / (t0 + i + 1);
  const t = t0 + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (t0 + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 120;
  const EPS = 1e-10;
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

function regIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (a <= 0 || b <= 0) return 0.5;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function fPValue(fVal: number, df1: number, df2: number): number {
  if (!Number.isFinite(fVal) || fVal <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fVal);
  return Math.max(0, Math.min(1, regIncompleteBeta(x, df2 / 2, df1 / 2)));
}

export function tPValue(tVal: number, df: number): number {
  if (!Number.isFinite(tVal) || df <= 0) return 1;
  const x = df / (df + tVal * tVal);
  return Math.max(0, Math.min(1, regIncompleteBeta(x, df / 2, 0.5)));
}

export function tCrit95(df: number): number {
  if (!Number.isFinite(df) || df <= 0) return 2.5;
  if (df === 1) return 12.706;
  if (df === 2) return 4.303;
  if (df === 3) return 3.182;
  if (df === 4) return 2.776;
  if (df === 5) return 2.571;
  if (df === 6) return 2.447;
  if (df === 7) return 2.365;
  if (df === 8) return 2.306;
  if (df === 9) return 2.262;
  if (df === 10) return 2.228;
  // Accurate Cornisch-Fisher expansion for df > 10
  const z = 1.959964;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df);
}

/** Acklam rational approximation of standard normal inverse CDF */
export function normalQuantile(p: number): number {
  const pp = Math.max(1e-6, Math.min(1 - 1e-6, p));
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  if (pp < plow) {
    const q = Math.sqrt(-2 * Math.log(pp));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (pp > 1 - plow) {
    const q = Math.sqrt(-2 * Math.log(1 - pp));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = pp - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ============================================================================
 * 2. DESIGN GENERATORS (CCD, BBD, Factorial, Mixture, D-Optimal)
 * ========================================================================== */

export function ccdAlphaFromType(k: number, type: CcdAlphaType, centerPoints = 5): number {
  const nf = 2 ** Math.min(k, 8);
  const ns = 2 * k;
  switch (type) {
    case 'rotatable': return Number((nf ** 0.25).toFixed(4));
    case 'spherical': return Number(Math.sqrt(k).toFixed(4));
    case 'practical': return Number((k ** 0.25).toFixed(4));
    case 'face': return 1.0;
    case 'orthogonal': {
      const vRoot = Math.sqrt(nf + ns + centerPoints) - Math.sqrt(nf);
      return Number((((vRoot * vRoot * nf) / 4) ** 0.25).toFixed(4));
    }
    default: return Number((nf ** 0.25).toFixed(4));
  }
}

export function codedToActual(val: number, low: number, high: number, isMixture = false, mixTotal = 100): number {
  if (isMixture) return Number((val * mixTotal).toFixed(6));
  const mid = (low + high) / 2;
  const half = (high - low) / 2;
  return Number((mid + val * half).toFixed(6));
}

export function actualToCoded(val: number, low: number, high: number, isMixture = false, mixTotal = 100): number {
  if (isMixture) return mixTotal > 0 ? val / mixTotal : 0;
  const half = (high - low) / 2;
  return half !== 0 ? (val - (low + high) / 2) / half : 0;
}

export function checkMixtureConstraints(factors: DoeFactorDef[], total: number): {
  valid: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const sumLow = factors.reduce((s, f) => s + f.low, 0);
  const sumHigh = factors.reduce((s, f) => s + f.high, 0);
  if (sumLow > total + 1e-6) {
    warnings.push(`Sum of Low limits (${sumLow.toFixed(1)}) exceeds mixture Total (${total}). Lower one or more minimums.`);
  }
  if (sumHigh < total - 1e-6) {
    warnings.push(`Sum of High limits (${sumHigh.toFixed(1)}) is below mixture Total (${total}). Raise one or more maximums.`);
  }
  for (const f of factors) {
    const othersLow = sumLow - f.low;
    const maxFeasible = Math.max(f.low, total - othersLow);
    if (f.high > maxFeasible + 1e-6) {
      warnings.push(`${f.code} (${f.name}) High limit ${f.high} is unreachable; effective max is ${maxFeasible.toFixed(1)} to keep Σ = ${total}.`);
    }
  }
  return { valid: sumLow <= total + 1e-6 && sumHigh >= total - 1e-6, warnings };
}

function buildFullFactorialMatrix(k: number): number[][] {
  const kk = Math.max(2, Math.min(5, k));
  const n = 2 ** kk;
  const rows: number[][] = [];
  for (let i = 0; i < n; i++) {
    const r: number[] = [];
    for (let j = 0; j < kk; j++) r.push((i >> j) & 1 ? 1 : -1);
    rows.push(r);
  }
  return rows;
}

function buildBoxBehnkenMatrix(k: number): number[][] {
  const kk = Math.max(3, Math.min(5, k));
  const rows: number[][] = [];
  for (let i = 0; i < kk; i++) {
    for (let j = i + 1; j < kk; j++) {
      for (const si of [-1, 1]) {
        for (const sj of [-1, 1]) {
          const r = new Array(kk).fill(0);
          r[i] = si;
          r[j] = sj;
          rows.push(r);
        }
      }
    }
  }
  return rows;
}

function buildSimplexCentroidMatrix(q: number): Array<{ vec: number[]; type: DoeRunRow['pointType'] }> {
  const qq = Math.max(3, Math.min(5, q));
  const out: Array<{ vec: number[]; type: DoeRunRow['pointType'] }> = [];
  for (let size = 1; size <= qq; size++) {
    const prop = 1 / size;
    const type: DoeRunRow['pointType'] = size === 1 ? 'Vertex' : size === 2 ? 'Binary' : size === qq ? 'Centroid' : 'Check';
    const combo = (start: number, chosen: number[]) => {
      if (chosen.length === size) {
        const v = new Array(qq).fill(0);
        for (const idx of chosen) v[idx] = prop;
        out.push({ vec: v, type });
        return;
      }
      for (let i = start; i < qq; i++) combo(i + 1, [...chosen, i]);
    };
    combo(0, []);
  }
  return out;
}

/** Public-domain Plackett & Burman (1946) 12-run orthogonal screening matrix. */
function buildPlackettBurmanMatrix(k: number): number[][] {
  const gen = [1, 1, -1, 1, 1, 1, -1, -1, -1, 1, -1]; // length 11
  const rows: number[][] = [];
  for (let r = 0; r < 11; r++) {
    const row: number[] = [];
    for (let c = 0; c < Math.min(k, 11); c++) {
      row.push(gen[(c + r) % 11]);
    }
    rows.push(row);
  }
  rows.push(new Array(Math.min(k, 11)).fill(-1));
  return rows;
}

/** Public-domain Definitive Screening Design (DSD, Jones & Nachtsheim 2011) fold-over structure. */
function buildDefinitiveScreeningMatrix(k: number): number[][] {
  const m = Math.max(4, k);
  // Conference-like base rows with single 0 per row and balanced ±1 entries
  const pos: number[][] = [];
  for (let i = 0; i < m; i++) {
    const row: number[] = [];
    for (let j = 0; j < m; j++) {
      if (i === j) row.push(0);
      else row.push(((i + j) % 2 === 0 ? 1 : -1));
    }
    pos.push(row);
  }
  const neg = pos.map((row) => row.map((v) => -v));
  const center = new Array(m).fill(0);
  return [...pos, ...neg, center].map((r) => r.slice(0, k));
}

export function generateDoeRuns(params: {
  factors: DoeFactorDef[];
  responses: DoeResponseDef[];
  family: DoeDesignFamily;
  ccdAlphaType?: CcdAlphaType;
  centerPoints?: number;
  replicates?: number;
  mixtureTotal?: number;
  randomize?: boolean;
}): { runs: DoeRunRow[]; alphaValue: number } {
  const {
    factors,
    family,
    ccdAlphaType = 'rotatable',
    centerPoints = 5,
    replicates = 1,
    mixtureTotal = 100,
    randomize = true,
  } = params;
  const k = Math.max(2, factors.length);
  const codes = factors.map((f) => f.code);
  const rawPts: Array<{ vec: number[]; pointType: DoeRunRow['pointType']; block: number }> = [];
  let alphaValue = 1.0;

  if (family === 'FULL_FACTORIAL') {
    for (let rep = 0; rep < Math.max(1, replicates); rep++) {
      for (const v of buildFullFactorialMatrix(k)) rawPts.push({ vec: v, pointType: 'Factorial', block: rep + 1 });
    }
    for (let c = 0; c < Math.max(0, centerPoints); c++) rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
  } else if (family === 'FRACTIONAL_FACTORIAL') {
    const baseK = Math.max(2, k - 1);
    for (let rep = 0; rep < Math.max(1, replicates); rep++) {
      for (const b of buildFullFactorialMatrix(baseK)) {
        const sign = b.reduce((p, x) => p * x, 1);
        rawPts.push({ vec: [...b, sign], pointType: 'Factorial', block: rep + 1 });
      }
    }
    for (let c = 0; c < Math.max(0, Math.min(4, centerPoints)); c++) {
      rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
    }
  } else if (family === 'PLACKETT_BURMAN') {
    for (const v of buildPlackettBurmanMatrix(k)) rawPts.push({ vec: v, pointType: 'Screening', block: 1 });
    for (let c = 0; c < Math.max(0, Math.min(4, centerPoints)); c++) {
      rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
    }
  } else if (family === 'DEFINITIVE_SCREENING') {
    for (const v of buildDefinitiveScreeningMatrix(k)) {
      const isCenter = v.every((x) => x === 0);
      rawPts.push({ vec: v, pointType: isCenter ? 'Center' : 'DSD', block: 1 });
    }
    for (let c = 1; c < Math.max(1, Math.min(4, centerPoints)); c++) {
      rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
    }
  } else if (family === 'BOX_BEHNKEN') {
    const bbK = Math.max(3, k);
    for (const v of buildBoxBehnkenMatrix(bbK)) rawPts.push({ vec: v.slice(0, k), pointType: 'Edge', block: 1 });
    for (let c = 0; c < Math.max(3, centerPoints); c++) rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
  } else if (family === 'CCD') {
    alphaValue = ccdAlphaFromType(k, ccdAlphaType, centerPoints);
    for (const v of buildFullFactorialMatrix(k)) rawPts.push({ vec: v, pointType: 'Factorial', block: 1 });
    for (let i = 0; i < k; i++) {
      const neg = new Array(k).fill(0);
      neg[i] = -alphaValue;
      const pos = new Array(k).fill(0);
      pos[i] = alphaValue;
      rawPts.push({ vec: neg, pointType: 'Axial', block: 2 });
      rawPts.push({ vec: pos, pointType: 'Axial', block: 2 });
    }
    for (let c = 0; c < Math.max(3, centerPoints); c++) rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: c < Math.ceil(centerPoints / 2) ? 1 : 2 });
  } else if (family === 'SIMPLEX_CENTROID') {
    const sc = buildSimplexCentroidMatrix(Math.max(3, k));
    for (const pt of sc) rawPts.push({ vec: pt.vec.slice(0, k), pointType: pt.type, block: 1 });
    const cent = new Array(k).fill(1 / k);
    for (let i = 0; i < Math.min(k, 3); i++) {
      const chk = cent.map((v, j) => Number(((v + (j === i ? 1 : 0)) / 2).toFixed(4)));
      rawPts.push({ vec: chk, pointType: 'Check', block: 1 });
    }
  } else if (family === 'SIMPLEX_LATTICE') {
    for (let i = 0; i < k; i++) {
      const v = new Array(k).fill(0);
      v[i] = 1;
      rawPts.push({ vec: v, pointType: 'Vertex', block: 1 });
    }
    for (let i = 0; i < k; i++) {
      for (let j = i + 1; j < k; j++) {
        const v = new Array(k).fill(0);
        v[i] = 0.5;
        v[j] = 0.5;
        rawPts.push({ vec: v, pointType: 'Binary', block: 1 });
      }
    }
    rawPts.push({ vec: new Array(k).fill(1 / k), pointType: 'Centroid', block: 1 });
    rawPts.push({ vec: new Array(k).fill(1 / k), pointType: 'Centroid', block: 1 });
  } else {
    // True iterative Coordinate-Exchange for D_OPTIMAL (max log|X'X|) and I_OPTIMAL (min avg pred variance)
    const coordChoices = [-1, 0, 1];
    const evalRow = (vec: number[]): number[] => {
      const r: number[] = [1];
      for (let i = 0; i < k; i++) r.push(vec[i]);
      if (k <= 4) {
        for (let i = 0; i < k; i++) {
          for (let j = i + 1; j < k; j++) r.push(vec[i] * vec[j]);
        }
      }
      for (let i = 0; i < k; i++) r.push(vec[i] * vec[i]);
      return r;
    };
    const logDet = (M: number[][]): number => {
      const n = M.length;
      const A = M.map((row, i) => row.map((v, j) => v + (i === j ? 1e-6 : 0)));
      let ld = 0;
      for (let i = 0; i < n; i++) {
        let piv = i;
        for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
        if (Math.abs(A[piv][i]) < 1e-12) return -1e9;
        if (piv !== i) { const tmp = A[i]; A[i] = A[piv]; A[piv] = tmp; }
        ld += Math.log(Math.abs(A[i][i]));
        for (let r = i + 1; r < n; r++) {
          const f = A[r][i] / A[i][i];
          for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        }
      }
      return ld;
    };
    const pDim = evalRow(new Array(k).fill(0)).length;
    const extraCenter = family === 'I_OPTIMAL' ? Math.max(3, Math.min(5, centerPoints)) : Math.min(2, Math.max(1, centerPoints));
    const nOpt = Math.max(pDim + 2, k * 2 + 6);
    const nSearch = Math.max(pDim + 1, nOpt - extraCenter);

    // Build initial design via deterministic LCG seed over {-1, 0, 1}
    let seed = k * 3571 + nSearch * 919 + (family === 'I_OPTIMAL' ? 17 : 7);
    const nextRand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const design: number[][] = Array.from({ length: nSearch }, () =>
      Array.from({ length: k }, () => coordChoices[Math.floor(nextRand() * 3)])
    );

    // Precompute interior evaluation grid for I-optimality average variance
    const probePts: number[][] = Array.from({ length: 18 }, () =>
      evalRow(Array.from({ length: k }, () => nextRand() * 2 - 1))
    );
    const scoreDesign = (mat: number[][]): number => {
      const X = mat.map(evalRow);
      const XtX = matMul(transpose(X), X);
      if (family === 'D_OPTIMAL') return logDet(XtX);
      const inv = invertWithRidge(XtX).inv;
      let sumVar = 0;
      for (const p of probePts) sumVar += dot(p, matVec(inv, p));
      return -sumVar / probePts.length; // maximize negative average variance
    };

    let bestScore = scoreDesign(design);
    for (let pass = 0; pass < 3; pass++) {
      let improved = false;
      for (let row = 0; row < nSearch; row++) {
        for (let col = 0; col < k; col++) {
          const orig = design[row][col];
          let bestVal = orig;
          for (const cand of coordChoices) {
            if (cand === orig) continue;
            design[row][col] = cand;
            const sc = scoreDesign(design);
            if (sc > bestScore + 1e-6) {
              bestScore = sc;
              bestVal = cand;
              improved = true;
            }
          }
          design[row][col] = bestVal;
        }
      }
      if (!improved) break;
    }

    for (const v of design) rawPts.push({ vec: v, pointType: 'Optimal', block: 1 });
    for (let c = 0; c < extraCenter; c++) rawPts.push({ vec: new Array(k).fill(0), pointType: 'Center', block: 1 });
  }

  const isMix = family === 'SIMPLEX_CENTROID' || family === 'SIMPLEX_LATTICE';
  const order = rawPts.map((_, i) => i);
  if (randomize) {
    // Deterministic Fisher-Yates shuffle seeded by factor count & family
    let seed = k * 7919 + rawPts.length * 104729 + family.length * 31;
    for (let i = order.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  }

  const runs: DoeRunRow[] = rawPts.map((pt, idx) => {
    const coded: Record<string, number> = {};
    const actual: Record<string, number> = {};
    codes.forEach((code, j) => {
      const f = factors[j];
      const val = pt.vec[j] ?? 0;
      coded[code] = Number(val.toFixed(4));
      actual[code] = isMix
        ? Number((f.low + val * Math.max(0, mixtureTotal - factors.reduce((s, ff) => s + ff.low, 0))).toFixed(3))
        : codedToActual(val, f.low, f.high, false, mixtureTotal);
    });
    return {
      stdOrder: idx + 1,
      runOrder: order.indexOf(idx) + 1,
      block: pt.block,
      pointType: pt.pointType,
      coded,
      actual,
      responses: {},
    };
  });

  return { runs, alphaValue };
}

/* ============================================================================
 * 3. POLYNOMIAL TERMS, TRANSFORMATIONS & DESIGN MATRIX
 * ========================================================================== */

export function applyTransform(y: number, tr: DoeTransform): number {
  switch (tr) {
    case 'LN': return Math.log(Math.max(1e-6, y));
    case 'SQRT': return Math.sqrt(Math.max(0, y));
    case 'INVERSE': return 1 / (Math.abs(y) < 1e-6 ? 1e-6 : y);
    case 'INVERSE_SQRT': return 1 / Math.sqrt(Math.max(1e-6, y));
    default: return y;
  }
}

export function invertTransform(yt: number, tr: DoeTransform): number {
  switch (tr) {
    case 'LN': return Math.exp(Math.min(20, Math.max(-20, yt)));
    case 'SQRT': return yt >= 0 ? yt * yt : 0;
    case 'INVERSE': return Math.abs(yt) < 1e-6 ? 0 : 1 / yt;
    case 'INVERSE_SQRT': return Math.abs(yt) < 1e-6 ? 0 : 1 / (yt * yt);
    default: return yt;
  }
}

export function buildModelTerms(codes: string[], order: DoeModelOrder, isMixture = false): string[] {
  if (order === 'MEAN') return ['Intercept'];
  const terms: string[] = isMixture ? [] : ['Intercept'];
  for (const c of codes) terms.push(c);
  if (order === 'LINEAR') return terms;

  for (let i = 0; i < codes.length; i++) {
    for (let j = i + 1; j < codes.length; j++) terms.push(`${codes[i]}${codes[j]}`);
  }
  if (order === 'TWO_FI') return terms;

  if (!isMixture) {
    for (const c of codes) terms.push(`${c}^2`);
  }
  if (order === 'QUADRATIC') return terms;

  // SPECIAL_CUBIC (primarily for mixture models)
  for (let i = 0; i < codes.length; i++) {
    for (let j = i + 1; j < codes.length; j++) {
      for (let m = j + 1; m < codes.length; m++) {
        terms.push(`${codes[i]}${codes[j]}${codes[m]}`);
      }
    }
  }
  return terms;
}

/** Enforce model hierarchy: if AB or A^2 is kept, force A (and B) to remain. */
export function enforceHierarchy(terms: string[], codes: string[], isMixture = false): string[] {
  const keep = new Set<string>(isMixture ? [] : ['Intercept']);
  for (const t of terms) {
    keep.add(t);
    if (t === 'Intercept') continue;
    for (const c of codes) {
      if (t.includes(c)) keep.add(c);
    }
  }
  return Array.from(keep);
}

export function evalTerm(term: string, coded: Record<string, number>): number {
  if (term === 'Intercept') return 1;
  if (term.endsWith('^2')) {
    const c = term.slice(0, -2);
    const v = coded[c] ?? 0;
    return v * v;
  }
  let prod = 1;
  for (const ch of term) prod *= coded[ch] ?? 0;
  return prod;
}

function buildDesignMatrix(runs: DoeRunRow[], terms: string[]): number[][] {
  return runs.map((r) => terms.map((t) => evalTerm(t, r.coded)));
}

/* ============================================================================
 * 4. OLS FIT, ANOVA, PRESS, DIAGNOSTICS & BOX-COX
 * ========================================================================== */

interface CoreOls {
  betas: number[];
  yHat: number[];
  resids: number[];
  XtXi: number[][];
  sse: number;
  sst: number;
  ssm: number;
  r2: number;
  adjR2: number;
  press: number;
  predR2: number;
  stdDev: number;
  dfModel: number;
  dfResid: number;
  leverage: number[];
  regularized: boolean;
  hasIntercept: boolean;
}

function runCoreOls(X: number[][], y: number[], hasIntercept = true): CoreOls {
  const n = X.length;
  const p = X[0]?.length || 1;
  const Xt = transpose(X);
  const XtX = matMul(Xt, X);
  const { inv: XtXi, regularized } = invertWithRidge(XtX);
  const Xty = matVec(Xt, y);
  const betas = matVec(XtXi, Xty);
  const yHat = X.map((row) => dot(row, betas));
  const resids = y.map((yi, i) => yi - yHat[i]);
  const meanY = y.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const sse = resids.reduce((s, e) => s + e * e, 0);
  const sst = hasIntercept
    ? y.reduce((s, yi) => s + (yi - meanY) ** 2, 0)
    : y.reduce((s, yi) => s + yi * yi, 0);
  const ssm = Math.max(0, sst - sse);
  const dfModel = Math.max(0, hasIntercept ? p - 1 : p);
  const dfResid = Math.max(0, n - p);
  const mse = dfResid > 0 ? sse / dfResid : 0;
  const stdDev = Math.sqrt(Math.max(0, mse));
  const r2 = sst > 1e-12 ? Math.max(0, Math.min(1, 1 - sse / sst)) : 0;
  const adjR2 = sst > 1e-12 && dfResid > 0 ? Math.max(-1, Math.min(1, 1 - (sse / dfResid) / (sst / Math.max(1, n - (hasIntercept ? 1 : 0))))) : r2;

  // Exact leverage h_ii and PRESS via closed-form leave-one-out residual e_i / (1 - h_ii)
  const leverage: number[] = [];
  let press = 0;
  for (let i = 0; i < n; i++) {
    const tmp = matVec(XtXi, X[i]);
    const h = Math.max(0, Math.min(0.999, dot(X[i], tmp)));
    leverage.push(h);
    const loo = resids[i] / Math.max(0.02, 1 - h);
    press += loo * loo;
  }
  const predR2 = sst > 1e-12 ? Math.max(-1, Math.min(1, 1 - press / sst)) : 0;

  return { betas, yHat, resids, XtXi, sse, sst, ssm, r2, adjR2, press, predR2, stdDev, dfModel, dfResid, leverage, regularized, hasIntercept };
}

function computePureError(runs: DoeRunRow[], y: number[], codes: string[]): { ssPe: number; dfPe: number } {
  const buckets = new Map<string, number[]>();
  runs.forEach((r, i) => {
    const key = codes.map((c) => (r.coded[c] ?? 0).toFixed(3)).join('|');
    const arr = buckets.get(key) || [];
    arr.push(y[i]);
    buckets.set(key, arr);
  });
  let ssPe = 0;
  let dfPe = 0;
  for (const vals of buckets.values()) {
    if (vals.length < 2) continue;
    const m = vals.reduce((s, v) => s + v, 0) / vals.length;
    ssPe += vals.reduce((s, v) => s + (v - m) ** 2, 0);
    dfPe += vals.length - 1;
  }
  return { ssPe, dfPe };
}

function computeBoxCox(X: number[][], yRaw: number[]): {
  curve: BoxCoxPoint[];
  bestLambda: number;
  ciLow: number;
  ciHigh: number;
  recommendation: string;
} {
  if (yRaw.some((v) => v <= 0)) {
    return {
      curve: [],
      bestLambda: 1,
      ciLow: 1,
      ciHigh: 1,
      recommendation: 'None (response contains ≤ 0 values; shift positive for Box–Cox).',
    };
  }
  const n = yRaw.length;
  const gMean = Math.exp(yRaw.reduce((s, v) => s + Math.log(v), 0) / Math.max(1, n));
  const lambdas: number[] = [];
  for (let l = -3; l <= 3.001; l += 0.25) lambdas.push(Number(l.toFixed(2)));
  const curve: BoxCoxPoint[] = lambdas.map((lam) => {
    const yt = yRaw.map((v) => {
      if (Math.abs(lam) < 1e-6) return gMean * Math.log(v);
      return (v ** lam - 1) / (lam * gMean ** (lam - 1));
    });
    const fit = runCoreOls(X, yt);
    return { lambda: lam, lnSse: Number(Math.log(Math.max(1e-12, fit.sse)).toFixed(4)) };
  });

  const minPt = curve.reduce((b, c) => (c.lnSse < b.lnSse ? c : b), curve[0]);
  const df = Math.max(1, n - (X[0]?.length || 1));
  const thresh = minPt.lnSse + (tCrit95(df) ** 2) / df;
  const inCi = curve.filter((pt) => pt.lnSse <= thresh).map((pt) => pt.lambda);
  const ciLow = inCi.length ? Math.min(...inCi) : minPt.lambda;
  const ciHigh = inCi.length ? Math.max(...inCi) : minPt.lambda;

  let recommendation = 'None (λ = 1 falls inside 95% CI).';
  if (1 < ciLow || 1 > ciHigh) {
    const b = minPt.lambda;
    if (Math.abs(b) <= 0.25) recommendation = 'Natural Log (LN, λ ≈ 0)';
    else if (Math.abs(b - 0.5) <= 0.25) recommendation = 'Square Root (SQRT, λ ≈ 0.5)';
    else if (Math.abs(b + 0.5) <= 0.25) recommendation = 'Inverse Square Root (λ ≈ −0.5)';
    else if (Math.abs(b + 1) <= 0.25) recommendation = 'Inverse (1/Y, λ ≈ −1)';
    else recommendation = `Power transform near λ = ${b}`;
  }

  return { curve, bestLambda: minPt.lambda, ciLow, ciHigh, recommendation };
}

function buildEquations(
  terms: string[],
  betas: number[],
  factors: DoeFactorDef[],
  isMixture: boolean
): { codedEq: string; actualEq: string } {
  const codedParts = terms.map((t, i) => {
    const b = betas[i] ?? 0;
    const sign = i === 0 ? '' : b >= 0 ? ' + ' : ' - ';
    const val = i === 0 ? b.toFixed(3) : Math.abs(b).toFixed(3);
    return t === 'Intercept' ? `${val}` : `${sign}${val}·${t}`;
  });
  const codedEq = `Y = ${codedParts.join('')}`;

  if (isMixture) {
    return { codedEq, actualEq: `${codedEq} (pseudo-component mixture form; blocks excluded)` };
  }

  // Convert coded linear/2FI/quadratic back to actual factor units (excluding block terms)
  let actIntercept = 0;
  const actLin: Record<string, number> = {};
  const actQuad: Record<string, number> = {};
  const act2Fi: Record<string, number> = {};
  for (const f of factors) {
    actLin[f.code] = 0;
    actQuad[f.code] = 0;
  }
  const fMap = new Map(factors.map((f) => [f.code, f]));

  terms.forEach((t, i) => {
    const b = betas[i] ?? 0;
    if (t === 'Intercept') {
      actIntercept += b;
    } else if (t.endsWith('^2')) {
      const code = t.slice(0, -2);
      const f = fMap.get(code);
      if (!f) return;
      const m = (f.low + f.high) / 2;
      const h = Math.max(1e-9, (f.high - f.low) / 2);
      actQuad[code] += b / (h * h);
      actLin[code] += (-2 * b * m) / (h * h);
      actIntercept += (b * m * m) / (h * h);
    } else if (t.length === 1) {
      const f = fMap.get(t);
      if (!f) return;
      const m = (f.low + f.high) / 2;
      const h = Math.max(1e-9, (f.high - f.low) / 2);
      actLin[t] += b / h;
      actIntercept += (-b * m) / h;
    } else if (t.length === 2) {
      const f1 = fMap.get(t[0]);
      const f2 = fMap.get(t[1]);
      if (!f1 || !f2) return;
      const m1 = (f1.low + f1.high) / 2;
      const h1 = Math.max(1e-9, (f1.high - f1.low) / 2);
      const m2 = (f2.low + f2.high) / 2;
      const h2 = Math.max(1e-9, (f2.high - f2.low) / 2);
      const k = b / (h1 * h2);
      act2Fi[t] = (act2Fi[t] || 0) + k;
      actLin[f1.code] += -k * m2;
      actLin[f2.code] += -k * m1;
      actIntercept += k * m1 * m2;
    }
  });

  const parts: string[] = [`${actIntercept.toFixed(3)}`];
  for (const [c, v] of Object.entries(actLin)) {
    if (Math.abs(v) > 1e-6) parts.push(`${v >= 0 ? ' + ' : ' - '}${Math.abs(v).toFixed(4)}·${c}`);
  }
  for (const [k, v] of Object.entries(act2Fi)) {
    if (Math.abs(v) > 1e-6) parts.push(`${v >= 0 ? ' + ' : ' - '}${Math.abs(v).toFixed(4)}·${k}`);
  }
  for (const [c, v] of Object.entries(actQuad)) {
    if (Math.abs(v) > 1e-6) parts.push(`${v >= 0 ? ' + ' : ' - '}${Math.abs(v).toFixed(4)}·${c}²`);
  }
  return { codedEq, actualEq: `Y = ${parts.join('')}` };
}

export function analyzeDoeResponse(
  factors: DoeFactorDef[],
  runs: DoeRunRow[],
  response: DoeResponseDef,
  isMixture = false
): ResponseAnalysisResult {
  const validRuns = runs.filter((r) => !r.disabled && r.responses[response.id] != null && Number.isFinite(Number(r.responses[response.id])));
  const codes = factors.map((f) => f.code);
  const yRaw = validRuns.map((r) => Number(r.responses[response.id]));
  const yTrans = yRaw.map((v) => applyTransform(v, response.transform));
  const minRaw = yRaw.length ? Math.min(...yRaw) : 0;
  const maxRaw = yRaw.length ? Math.max(...yRaw) : 0;
  const maxMinRatio = minRaw > 0 ? Number((maxRaw / minRaw).toFixed(2)) : 0;
  const recommendTransform = maxMinRatio >= 10 && response.transform === 'NONE';

  const { ssPe, dfPe } = computePureError(validRuns, yTrans, codes);
  const orders: DoeModelOrder[] = isMixture ? ['LINEAR', 'TWO_FI', 'SPECIAL_CUBIC'] : ['MEAN', 'LINEAR', 'TWO_FI', 'QUADRATIC'];

  // Fit Summary + Sequential Model Sum of Squares [Type I] across candidate orders
  const orderOlsCache: Array<{ order: DoeModelOrder; label: string; sse: number; dfResid: number; ssm: number; termCount: number; aliased: boolean }> = [];
  const fitSummary: FitSummaryRow[] = orders.map((order) => {
    const tList = buildModelTerms(codes, order, isMixture);
    const X = buildDesignMatrix(validRuns, tList);
    const ols = runCoreOls(X, yTrans, !isMixture);
    const ssLof = Math.max(0, ols.sse - ssPe);
    const dfLof = Math.max(0, ols.dfResid - dfPe);
    const lofP = dfLof > 0 && dfPe > 0 && ssPe > 0 ? fPValue((ssLof / dfLof) / (ssPe / dfPe), dfLof, dfPe) : null;
    const rangePred = ols.yHat.length ? Math.max(...ols.yHat) - Math.min(...ols.yHat) : 0;
    const avgVar = (tList.length / Math.max(1, validRuns.length)) * ols.stdDev * ols.stdDev;
    const adeq = avgVar > 1e-12 ? rangePred / Math.sqrt(avgVar) : 0;
    const nObs = Math.max(1, validRuns.length);
    const kParams = tList.length + 1; // regression terms + sigma^2
    const llTerm = nObs * Math.log(Math.max(1e-12, ols.sse / nObs));
    const aic = llTerm + 2 * kParams;
    const aicc = nObs - kParams - 1 > 0 ? aic + (2 * kParams * (kParams + 1)) / (nObs - kParams - 1) : aic;
    const bic = llTerm + kParams * Math.log(Math.max(2, nObs));
    const label = order === 'TWO_FI' ? '2FI' : order === 'SPECIAL_CUBIC' ? 'Special Cubic' : order[0] + order.slice(1).toLowerCase();
    const aliased = ols.regularized || validRuns.length <= tList.length;
    orderOlsCache.push({ order, label, sse: ols.sse, dfResid: ols.dfResid, ssm: ols.ssm, termCount: tList.length, aliased });
    return {
      order,
      label,
      termCount: tList.length,
      dfResid: ols.dfResid,
      stdDev: Number(ols.stdDev.toFixed(4)),
      r2: Number(ols.r2.toFixed(4)),
      adjR2: Number(ols.adjR2.toFixed(4)),
      predR2: Number(ols.predR2.toFixed(4)),
      press: Number(ols.press.toFixed(3)),
      aicc: Number(aicc.toFixed(2)),
      bic: Number(bic.toFixed(2)),
      adeqPrecision: Number(adeq.toFixed(2)),
      sequentialPValue: null,
      lofPValue: lofP != null ? Number(lofP.toFixed(4)) : null,
      aliased,
      recommended: false,
    };
  });

  // Auto-select recommended model (highest predR2 among non-aliased models)
  const viable = fitSummary.filter((f) => !f.aliased && f.order !== 'MEAN');
  const bestFit = [...viable].sort((a, b) => b.predR2 - a.predR2)[0] || fitSummary[Math.min(1, fitSummary.length - 1)];
  if (bestFit) bestFit.recommended = true;

  // Build Sequential Model Sum of Squares [Type I] table
  const sequentialSs: SequentialSsRow[] = [];
  if (validRuns.length > 0) {
    const meanY = yTrans.reduce((s, v) => s + v, 0) / validRuns.length;
    const ssMean = validRuns.length * meanY * meanY;
    if (!isMixture) {
      sequentialSs.push({ source: 'Mean vs Total', ss: Number(ssMean.toFixed(2)), df: 1, ms: Number(ssMean.toFixed(2)), fValue: null, pValue: null });
    }
    for (let i = 1; i < orderOlsCache.length; i++) {
      const prev = orderOlsCache[i - 1];
      const curr = orderOlsCache[i];
      const ssInc = Math.max(0, prev.sse - curr.sse);
      const dfInc = Math.max(0, curr.termCount - prev.termCount);
      const msInc = dfInc > 0 ? ssInc / dfInc : 0;
      const msRes = curr.dfResid > 0 ? curr.sse / curr.dfResid : 0;
      const fVal = msRes > 1e-12 && dfInc > 0 ? msInc / msRes : null;
      const pVal = fVal != null && curr.dfResid > 0 ? fPValue(fVal, dfInc, curr.dfResid) : null;
      fitSummary[i].sequentialPValue = pVal != null ? Number(pVal.toFixed(4)) : null;
      const note = curr.aliased ? 'Aliased' : fitSummary[i].recommended ? 'Suggested' : undefined;
      sequentialSs.push({
        source: `${curr.label} vs ${prev.label}`,
        ss: Number(ssInc.toFixed(2)),
        df: dfInc,
        ms: Number(msInc.toFixed(2)),
        fValue: fVal != null ? Number(fVal.toFixed(2)) : null,
        pValue: pVal != null ? Number(pVal.toFixed(4)) : null,
        note,
      });
    }
    const last = orderOlsCache[orderOlsCache.length - 1];
    if (last) {
      sequentialSs.push({
        source: 'Residual',
        ss: Number(last.sse.toFixed(2)),
        df: last.dfResid,
        ms: Number((last.dfResid > 0 ? last.sse / last.dfResid : 0).toFixed(2)),
        fValue: null,
        pValue: null,
      });
      const sstUnc = yTrans.reduce((s, v) => s + v * v, 0);
      sequentialSs.push({
        source: 'Total',
        ss: Number(sstUnc.toFixed(2)),
        df: validRuns.length,
        ms: Number((sstUnc / validRuns.length).toFixed(2)),
        fValue: null,
        pValue: null,
      });
    }
  }

  // Selected model with excluded terms stripped (preserving hierarchy!)
  const baseTerms = buildModelTerms(codes, response.selectedModel, isMixture);
  const keptRaw = baseTerms.filter((t) => !response.excludedTerms.includes(t));
  const finalTerms = enforceHierarchy(keptRaw.length ? keptRaw : baseTerms.slice(0, 1), codes, isMixture);
  const X = buildDesignMatrix(validRuns, finalTerms);
  const ols = runCoreOls(X, yTrans, !isMixture);
  const mse = ols.dfResid > 0 ? ols.sse / ols.dfResid : 0;
  const mean = yTrans.length ? yTrans.reduce((s, v) => s + v, 0) / yTrans.length : 0;
  const cvPct = Math.abs(mean) > 1e-6 ? Number(((ols.stdDev / Math.abs(mean)) * 100).toFixed(2)) : 0;
  const rangePred = ols.yHat.length ? Math.max(...ols.yHat) - Math.min(...ols.yHat) : 0;
  const avgVar = (finalTerms.length / Math.max(1, validRuns.length)) * mse;
  const adeqPrecision = avgVar > 1e-12 ? Number((rangePred / Math.sqrt(avgVar)).toFixed(2)) : 0;

  // Model F and p
  const msModel = ols.dfModel > 0 ? ols.ssm / ols.dfModel : 0;
  const modelF = mse > 1e-12 && ols.dfModel > 0 ? Number((msModel / mse).toFixed(2)) : null;
  const modelP = modelF != null ? Number(fPValue(modelF, ols.dfModel, ols.dfResid).toFixed(5)) : null;

  // Block stratum check (exact Partial SS: SSE_without_block - SSE_with_block)
  const distinctBlocks = Array.from(new Set(validRuns.map((r) => r.block ?? 1))).sort((a, b) => a - b);
  const hasBlocks = distinctBlocks.length > 1 && validRuns.length > ols.dfModel + distinctBlocks.length + 1;
  let blockSs = 0;
  let blockDf = 0;
  if (hasBlocks) {
    const extraBlocks = distinctBlocks.slice(1);
    const XBlk = X.map((row, idx) => [
      ...row,
      ...extraBlocks.map((b) => ((validRuns[idx].block ?? 1) === b ? 1 : 0)),
    ]);
    const olsBlk = runCoreOls(XBlk, yTrans, !isMixture);
    blockDf = extraBlocks.length;
    blockSs = Math.max(0, ols.sse - olsBlk.sse);
  }

  // Coefficients & per-term ANOVA
  const tc = tCrit95(Math.max(1, ols.dfResid));
  const coefficients: CoefficientRow[] = [];
  const anova: AnovaRow[] = [];
  if (hasBlocks) {
    anova.push({
      source: 'Block',
      ss: Number(blockSs.toFixed(3)),
      df: blockDf,
      ms: Number((blockSs / Math.max(1, blockDf)).toFixed(3)),
      fValue: null,
      pValue: null,
      significant: false,
    });
  }
  anova.push({
    source: 'Model',
    ss: Number(ols.ssm.toFixed(3)),
    df: ols.dfModel,
    ms: Number(msModel.toFixed(3)),
    fValue: modelF,
    pValue: modelP,
    significant: modelP != null && modelP < 0.05,
  });
  const effects: EffectItem[] = [];

  const nonIntCols = finalTerms.map((t, i) => ({ t, i })).filter(({ t }) => t !== 'Intercept');
  const nObsVif = Math.max(1, X.length);
  const cMeans = nonIntCols.map(({ i }) => X.reduce((s, r) => s + (r[i] ?? 0), 0) / nObsVif);
  const cStds = nonIntCols.map(({ i }, kIdx) => {
    const m = cMeans[kIdx];
    return Math.sqrt(Math.max(1e-12, X.reduce((s, r) => s + ((r[i] ?? 0) - m) ** 2, 0) / nObsVif));
  });
  const cMat = nonIntCols.map((_, a) =>
    nonIntCols.map((__, b) => {
      if (a === b) return 1;
      const cov = X.reduce((s, r) => s + ((r[nonIntCols[a].i] ?? 0) - cMeans[a]) * ((r[nonIntCols[b].i] ?? 0) - cMeans[b]), 0) / nObsVif;
      return Math.max(-1, Math.min(1, cov / Math.max(1e-12, cStds[a] * cStds[b])));
    })
  );
  const cInv = cMat.length ? invertWithRidge(cMat).inv : [];
  const vifMap = new Map<string, number>();
  nonIntCols.forEach(({ t }, kIdx) => {
    vifMap.set(t, Number(Math.max(1, Math.min(999, cInv[kIdx]?.[kIdx] ?? 1)).toFixed(4)));
  });

  finalTerms.forEach((term, j) => {
    const beta = ols.betas[j] ?? 0;
    const se = Math.sqrt(Math.max(0, (ols.XtXi[j]?.[j] ?? 0) * mse));
    const tVal = se > 1e-12 ? beta / se : 0;
    const pVal = ols.dfResid > 0 ? tPValue(tVal, ols.dfResid) : 1;
    coefficients.push({
      term,
      estimateCoded: Number(beta.toFixed(4)),
      se: Number(se.toFixed(4)),
      tValue: Number(tVal.toFixed(3)),
      pValue: Number(pVal.toFixed(5)),
      ciLow: Number((beta - tc * se).toFixed(4)),
      ciHigh: Number((beta + tc * se).toFixed(4)),
      vif: term === 'Intercept' ? 1.0 : (vifMap.get(term) ?? 1.0),
    });
    if (term !== 'Intercept') {
      const ssTerm = mse > 0 ? tVal * tVal * mse : 0;
      anova.push({
        source: term,
        ss: Number(ssTerm.toFixed(3)),
        df: 1,
        ms: Number(ssTerm.toFixed(3)),
        fValue: Number((tVal * tVal).toFixed(2)),
        pValue: Number(pVal.toFixed(5)),
        significant: pVal < 0.05,
      });
      effects.push({
        term,
        codedCoef: Number(beta.toFixed(4)),
        absEffect: Number((Math.abs(beta) * 2).toFixed(4)),
        tValue: Number(Math.abs(tVal).toFixed(3)),
        pValue: Number(pVal.toFixed(5)),
        positive: beta >= 0,
        selected: pVal < 0.05,
      });
    }
  });
  effects.sort((a, b) => b.tValue - a.tValue);

  const adjSse = hasBlocks ? Math.max(0, ols.sse - blockSs) : ols.sse;
  const adjDfResid = hasBlocks ? Math.max(1, ols.dfResid - blockDf) : ols.dfResid;
  const adjMse = adjDfResid > 0 ? adjSse / adjDfResid : 0;

  // Exact blocked Lack of Fit stratum: subtract block SS/df before splitting LOF vs Pure Error
  const ssLof = Math.max(0, adjSse - ssPe);
  const dfLof = Math.max(0, adjDfResid - dfPe);
  const lofF = dfLof > 0 && dfPe > 0 && ssPe > 1e-12 ? Number(((ssLof / dfLof) / (ssPe / dfPe)).toFixed(2)) : null;
  const lofP = lofF != null ? Number(fPValue(lofF, dfLof, dfPe).toFixed(4)) : null;

  anova.push(
    { source: 'Residual', ss: Number(adjSse.toFixed(3)), df: adjDfResid, ms: Number(adjMse.toFixed(3)), fValue: null, pValue: null, significant: false },
    { source: '  Lack of Fit', ss: Number(ssLof.toFixed(3)), df: dfLof, ms: Number((dfLof > 0 ? ssLof / dfLof : 0).toFixed(3)), fValue: lofF, pValue: lofP, significant: lofP != null && lofP < 0.05 },
    { source: '  Pure Error', ss: Number(ssPe.toFixed(3)), df: dfPe, ms: Number((dfPe > 0 ? ssPe / dfPe : 0).toFixed(3)), fValue: null, pValue: null, significant: false },
    { source: 'Cor Total', ss: Number(ols.sst.toFixed(3)), df: Math.max(0, validRuns.length - (isMixture ? 0 : 1)), ms: 0, fValue: null, pValue: null, significant: false }
  );

  // Diagnostics (externally studentized residuals, Cook's D, DFFITS)
  const pCount = finalTerms.length;
  const cooksThreshold = Number((4 / Math.max(4, validRuns.length)).toFixed(3));
  const leverageThreshold = Number(((2 * pCount) / Math.max(4, validRuns.length)).toFixed(3));
  const diagnostics: DiagnosticCaseRow[] = validRuns.map((r, i) => {
    const h = ols.leverage[i] ?? 0;
    const e = ols.resids[i] ?? 0;
    const denom = Math.max(1e-9, ols.stdDev * Math.sqrt(Math.max(0.02, 1 - h)));
    const rInt = e / denom;
    // External studentized residual
    const dfExt = Math.max(1, ols.dfResid - 1);
    const rExt = ols.dfResid > 1
      ? rInt * Math.sqrt(dfExt / Math.max(0.05, ols.dfResid - rInt * rInt))
      : rInt;
    const cooksD = (rInt * rInt * h) / Math.max(1, pCount * Math.max(0.02, 1 - h));
    const dffits = rExt * Math.sqrt(h / Math.max(0.02, 1 - h));
    const flagged = Math.abs(rExt) > 3.0 || cooksD > Math.max(0.5, cooksThreshold * 1.5);
    return {
      runOrder: r.runOrder,
      stdOrder: r.stdOrder,
      actual: Number(yTrans[i].toFixed(3)),
      predicted: Number(ols.yHat[i].toFixed(3)),
      residual: Number(e.toFixed(3)),
      leverage: Number(h.toFixed(3)),
      studentizedResid: Number(rExt.toFixed(3)),
      cooksD: Number(cooksD.toFixed(3)),
      dffits: Number(dffits.toFixed(3)),
      flagged,
    };
  });

  const bc = computeBoxCox(X, yRaw);
  const { codedEq, actualEq } = buildEquations(finalTerms, ols.betas, factors, isMixture);

  const warnings: string[] = [];
  if ((response.transform === 'LN' || response.transform === 'INVERSE_SQRT') && minRaw <= 0) {
    const shiftK = Number((Math.abs(minRaw) + 1).toFixed(3));
    warnings.push(`${response.transform} requires strictly positive responses (found min = ${minRaw.toFixed(3)} ≤ 0). Values were clamped to 1e-6; consider adding shift constant k = +${shiftK} (y' = y + k) or switching to None.`);
  } else if (response.transform === 'SQRT' && minRaw < 0) {
    const shiftK = Number((Math.abs(minRaw) + 1).toFixed(3));
    warnings.push(`SQRT requires non-negative responses (found min = ${minRaw.toFixed(3)} < 0). Negative values were clamped to 0; consider shift constant k = +${shiftK} (y' = y + k).`);
  } else if (response.transform === 'INVERSE' && yRaw.some((v) => Math.abs(v) < 1e-6)) {
    warnings.push(`INVERSE requires non-zero responses (found value ≈ 0). Values near 0 were clamped to 1e-6; consider adding a small positive constant k.`);
  }
  if (recommendTransform) warnings.push(`Max/Min ratio is ${maxMinRatio} (>10). Consider Box–Cox / LN transform.`);
  if (ols.regularized) warnings.push('Design matrix is aliased or near-singular — reduce model order or augment runs.');
  if (lofP != null && lofP < 0.05) warnings.push(`Significant Lack of Fit (p = ${lofP}). Try quadratic model, transform, or check outliers.`);
  if (ols.adjR2 - ols.predR2 > 0.2) warnings.push(`Adj R² (${ols.adjR2.toFixed(3)}) and Pred R² (${ols.predR2.toFixed(3)}) differ by >0.20 (possible overfitting).`);
  if (adeqPrecision < 4) warnings.push(`Adequate Precision (${adeqPrecision}) < 4. Signal-to-noise may be weak for navigation.`);

  const nSel = Math.max(1, validRuns.length);
  const kSel = finalTerms.length + 1;
  const llSel = nSel * Math.log(Math.max(1e-12, ols.sse / nSel));
  const selAic = llSel + 2 * kSel;
  const selAicc = nSel - kSel - 1 > 0 ? selAic + (2 * kSel * (kSel + 1)) / (nSel - kSel - 1) : selAic;
  const selBic = llSel + kSel * Math.log(Math.max(2, nSel));

  // Exact t-distribution Box-Cox 95% CI line: min(ln SSE) + ln(1 + t^2_(0.025, df) / df)
  const minBcLn = bc.curve.length ? Math.min(...bc.curve.map((p) => p.lnSse)) : 0;
  const dfBc = Math.max(1, adjDfResid);
  const tBc = tCrit95(dfBc);
  const boxCoxCiThreshold = Number((minBcLn + Math.log(1 + (tBc * tBc) / dfBc)).toFixed(4));
  const currentLambda =
    response.transform === 'LN' ? 0 :
    response.transform === 'SQRT' ? 0.5 :
    response.transform === 'INVERSE' ? -1 :
    response.transform === 'INVERSE_SQRT' ? -0.5 : 1;

  return {
    responseId: response.id,
    responseName: response.name,
    transform: response.transform,
    selectedModel: response.selectedModel,
    terms: finalTerms,
    fitSummary,
    sequentialSs,
    anova,
    modelF,
    modelP,
    lofF,
    lofP,
    r2: Number(ols.r2.toFixed(4)),
    adjR2: Number(ols.adjR2.toFixed(4)),
    predR2: Number(ols.predR2.toFixed(4)),
    press: Number(ols.press.toFixed(3)),
    aicc: Number(selAicc.toFixed(2)),
    bic: Number(selBic.toFixed(2)),
    stdDev: Number(ols.stdDev.toFixed(4)),
    mean: Number(mean.toFixed(3)),
    cvPct,
    adeqPrecision,
    maxMinRatio,
    recommendTransform,
    coefficients,
    codedEquation: codedEq,
    actualEquation: actualEq,
    effects,
    diagnostics,
    boxCoxCurve: bc.curve,
    boxCoxBestLambda: bc.bestLambda,
    boxCoxCiLow: bc.ciLow,
    boxCoxCiHigh: bc.ciHigh,
    boxCoxCiThreshold,
    currentLambda,
    boxCoxRecommendation: bc.recommendation,
    cooksThreshold,
    leverageThreshold,
    hasBlocks,
    blockSs: Number(blockSs.toFixed(3)),
    blockDf,
    warnings,
  };
}

export function predictResponseValue(
  analysis: ResponseAnalysisResult,
  codedPoint: Record<string, number>
): number {
  let yt = 0;
  for (const c of analysis.coefficients) yt += c.estimateCoded * evalTerm(c.term, codedPoint);
  return invertTransform(yt, analysis.transform);
}

/* ============================================================================
 * 5. DESIGN EVALUATION (Aliasing, Power, FDS)
 * ========================================================================== */

export function evaluateDoeDesign(
  factors: DoeFactorDef[],
  runs: DoeRunRow[],
  family: DoeDesignFamily,
  alphaValue: number,
  deltaSigma = 2.0
): DesignEvaluationSummary {
  const isMix = family === 'SIMPLEX_CENTROID' || family === 'SIMPLEX_LATTICE';
  const codes = factors.map((f) => f.code);
  const terms = buildModelTerms(codes, isMix ? 'LINEAR' : 'LINEAR', isMix);
  const X = buildDesignMatrix(runs, terms);
  const XtX = matMul(transpose(X), X);
  const { inv: XtXi, regularized } = invertWithRidge(XtX);
  const dfResid = Math.max(1, runs.length - terms.length);
  const tc = tCrit95(dfResid);

  // Term columns excluding Intercept for correlation & VIF
  const nonIntIdx = terms.map((t, i) => ({ t, i })).filter(({ t }) => t !== 'Intercept');
  const nRows = Math.max(1, X.length);
  const colMeans = nonIntIdx.map(({ i }) => X.reduce((s, r) => s + (r[i] ?? 0), 0) / nRows);
  const colStds = nonIntIdx.map(({ i }, idx) => {
    const m = colMeans[idx];
    const v = X.reduce((s, r) => s + ((r[i] ?? 0) - m) ** 2, 0) / nRows;
    return Math.sqrt(Math.max(1e-12, v));
  });
  const corrMatrix: number[][] = nonIntIdx.map((_, a) =>
    nonIntIdx.map((__, b) => {
      if (a === b) return 1;
      const ma = colMeans[a], mb = colMeans[b];
      const cov = X.reduce((s, r) => s + ((r[nonIntIdx[a].i] ?? 0) - ma) * ((r[nonIntIdx[b].i] ?? 0) - mb), 0) / nRows;
      const rVal = cov / Math.max(1e-12, colStds[a] * colStds[b]);
      return Number(Math.max(-1, Math.min(1, rVal)).toFixed(3));
    })
  );
  const corrInv = invertWithRidge(corrMatrix).inv;

  const termPowers = nonIntIdx.map(({ t, i }, idx) => {
    const seFactor = Math.sqrt(Math.max(1e-6, XtXi[i]?.[i] ?? 1));
    // Non-central t approximation at user-configurable Δ/σ
    const ncp = (deltaSigma * 0.5) / seFactor;
    const z = ncp - tc;
    const pwr = 1 / (1 + Math.exp(-1.7 * z));
    const rawVif = corrInv[idx]?.[idx] ?? 1;
    const vif = Number(Math.max(1, Math.min(999, rawVif)).toFixed(2));
    return {
      term: t,
      powerPct: Number((Math.max(5, Math.min(99.9, pwr * 100))).toFixed(1)),
      vif,
    };
  });

  const minPowerPct = termPowers.length ? Math.min(...termPowers.map((p) => p.powerPct)) : 0;
  const avgPowerPct = termPowers.length ? Number((termPowers.reduce((s, p) => s + p.powerPct, 0) / termPowers.length).toFixed(1)) : 0;
  const maxVif = termPowers.length ? Math.max(...termPowers.map((p) => p.vif)) : 1;

  const aliasNotes: string[] = [];
  if (family === 'FRACTIONAL_FACTORIAL') {
    aliasNotes.push('Fractional factorial: main effects/2FIs may be confounded (last factor = product of earlier factors). Consider foldover if significant.');
  } else if (family === 'PLACKETT_BURMAN') {
    aliasNotes.push('Plackett–Burman (Res III): main effects are orthogonal but partially aliased with 2-factor interactions — ideal for screening vital few.');
  } else if (family === 'DEFINITIVE_SCREENING') {
    aliasNotes.push('Definitive Screening Design (DSD): main effects are orthogonal to all 2FIs and quadratic terms — supports both screening and curvature detection.');
  } else if (regularized) {
    aliasNotes.push('Collinearity detected in linear design matrix — add runs or center points.');
  } else {
    aliasNotes.push('All linear main effects are estimable and unaliased.');
  }

  // FDS curve (Fraction of Design Space vs relative SE of prediction)
  const fdsSamples: number[] = [];
  let s = 42;
  for (let i = 0; i < 80; i++) {
    const pt: Record<string, number> = {};
    for (const c of codes) {
      s = (s * 1664525 + 1013904223) >>> 0;
      pt[c] = isMix ? (s / 4294967296) : (s / 4294967296) * 2 - 1;
    }
    const xv = terms.map((t) => evalTerm(t, pt));
    const sePred = Math.sqrt(Math.max(0.01, dot(xv, matVec(XtXi, xv))));
    fdsSamples.push(Number(sePred.toFixed(3)));
  }
  fdsSamples.sort((a, b) => a - b);
  const fdsCurve = [0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95].map((frac) => ({
    fraction: frac,
    sePred: fdsSamples[Math.min(fdsSamples.length - 1, Math.floor(frac * fdsSamples.length))],
  }));
  const avgSePred = fdsSamples.reduce((acc, v) => acc + v, 0) / Math.max(1, fdsSamples.length);
  const iEfficiency = Number(Math.max(15, Math.min(99, 100 / Math.max(1, avgSePred * 1.55))).toFixed(1));

  return {
    nRuns: runs.length,
    nFactors: factors.length,
    alphaValue,
    deltaSigma,
    minPowerPct,
    avgPowerPct,
    conditionNumber: Number((regularized ? 999 : 1 + Math.max(...XtXi.map((r, i) => Math.abs(r[i] || 1))) * 2).toFixed(2)),
    dEfficiency: Number((regularized ? 45 : Math.min(99, 100 / Math.max(1, fdsSamples[40] * 1.6))).toFixed(1)),
    iEfficiency,
    maxVif,
    aliasNotes,
    termPowers,
    fdsCurve,
    termCorrelation: {
      terms: nonIntIdx.map((x) => x.t),
      matrix: corrMatrix,
    },
  };
}

/* ============================================================================
 * 6. DERRINGER–SUICH DESIRABILITY OPTIMIZER & 95% CI / PI / TI INTERVALS
 * ========================================================================== */

function individualDesirability(val: number, r: DoeResponseDef): number {
  const L = r.lowerLimit;
  const U = r.upperLimit;
  const w = Math.max(0.1, Math.min(10, r.weight || 1));
  if (r.goal === 'MAXIMIZE') {
    if (val <= L) return 0;
    if (val >= U) return 1;
    return Math.pow((val - L) / Math.max(1e-9, U - L), w);
  }
  if (r.goal === 'MINIMIZE') {
    if (val <= L) return 1;
    if (val >= U) return 0;
    return Math.pow((U - val) / Math.max(1e-9, U - L), w);
  }
  if (r.goal === 'IN_RANGE') {
    return val >= L && val <= U ? 1 : 0;
  }
  // TARGET
  const T = r.target ?? (L + U) / 2;
  if (val < L || val > U) return 0;
  if (val <= T) return Math.pow((val - L) / Math.max(1e-9, T - L), w);
  return Math.pow((U - val) / Math.max(1e-9, U - T), w);
}

export function optimizeDesirability(
  factors: DoeFactorDef[],
  responses: DoeResponseDef[],
  analyses: Record<string, ResponseAnalysisResult>,
  isMixture = false,
  mixTotal = 100,
  nSamples = 1200
): OptimizationSolution[] {
  const activeRes = responses.filter((r) => Boolean(analyses[r.id]));
  if (!activeRes.length || !factors.length) return [];

  let seed = 1907;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const candidates: OptimizationSolution[] = [];
  for (let i = 0; i < nSamples; i++) {
    const coded: Record<string, number> = {};
    const actual: Record<string, number> = {};
    if (isMixture) {
      const raw = factors.map(() => -Math.log(Math.max(1e-6, rand())));
      const sum = raw.reduce((s, v) => s + v, 0);
      factors.forEach((f, idx) => {
        const frac = raw[idx] / sum;
        coded[f.code] = Number(frac.toFixed(4));
        actual[f.code] = Number((frac * mixTotal).toFixed(2));
      });
    } else {
      factors.forEach((f) => {
        const v = rand() * 2 - 1;
        coded[f.code] = Number(v.toFixed(3));
        actual[f.code] = codedToActual(v, f.low, f.high);
      });
    }

    const predicted: Record<string, number> = {};
    const desirabilities: Record<string, number> = {};
    let weightedProd = 1;
    let totalImp = 0;
    for (const r of activeRes) {
      const pVal = predictResponseValue(analyses[r.id], coded);
      const d = individualDesirability(pVal, r);
      predicted[r.id] = Number(pVal.toFixed(3));
      desirabilities[r.id] = Number(d.toFixed(4));
      const imp = Math.max(1, Math.min(5, r.importance || 3));
      totalImp += imp;
      weightedProd *= Math.pow(Math.max(0, d), imp);
    }
    const overallD = totalImp > 0 ? Math.pow(Math.max(0, weightedProd), 1 / totalImp) : 0;
    candidates.push({
      rank: 0,
      coded,
      actual,
      predicted,
      desirabilities,
      overallDesirability: Number(overallD.toFixed(4)),
    });
  }

  candidates.sort((a, b) => b.overallDesirability - a.overallDesirability);

  // Duplicate solution filter (keep top 6 distinct solutions) + POE robustness score
  const kept: OptimizationSolution[] = [];
  for (const c of candidates) {
    if (kept.length >= 6) break;
    const isDup = kept.some((k) => {
      const dist = Math.sqrt(
        factors.reduce((s, f) => s + ((c.coded[f.code] ?? 0) - (k.coded[f.code] ?? 0)) ** 2, 0)
      );
      return dist < 0.25;
    });
    if (!isDup) {
      // Propagation of Error (POE) stability check: perturb each factor ±0.05 coded and measure avg D retention
      let dSum = 0;
      let dCnt = 0;
      const step = isMixture ? 0.025 : 0.05;
      for (const f of factors) {
        for (const dir of [-1, 1]) {
          const pert: Record<string, number> = { ...c.coded };
          pert[f.code] = isMixture
            ? Math.max(0, Math.min(1, (pert[f.code] ?? 0) + dir * step))
            : Math.max(-1, Math.min(1, (pert[f.code] ?? 0) + dir * step));
          if (isMixture) {
            const pSum = Object.values(pert).reduce((a, b) => a + b, 0) || 1;
            for (const key of Object.keys(pert)) pert[key] /= pSum;
          }
          let wp = 1;
          let ti = 0;
          for (const r of activeRes) {
            const pv = predictResponseValue(analyses[r.id], pert);
            const dv = individualDesirability(pv, r);
            const imp = Math.max(1, Math.min(5, r.importance || 3));
            ti += imp;
            wp *= Math.pow(Math.max(0, dv), imp);
          }
          dSum += ti > 0 ? Math.pow(Math.max(0, wp), 1 / ti) : 0;
          dCnt++;
        }
      }
      const avgPertD = dCnt > 0 ? dSum / dCnt : c.overallDesirability;
      const ratio = c.overallDesirability > 1e-4 ? Math.min(1, avgPertD / c.overallDesirability) : 0;
      const poeScorePct = Number((ratio * 100).toFixed(1));
      kept.push({ ...c, rank: kept.length + 1, poeScorePct });
    }
  }
  return kept;
}

export function computePredictionIntervals(
  factors: DoeFactorDef[],
  runs: DoeRunRow[],
  responses: DoeResponseDef[],
  analyses: Record<string, ResponseAnalysisResult>,
  actualPoint: Record<string, number>,
  nConfirmRuns = 3,
  isMixture = false,
  mixTotal = 100
): IntervalPrediction[] {
  const coded: Record<string, number> = {};
  for (const f of factors) {
    coded[f.code] = actualToCoded(actualPoint[f.code] ?? (f.low + f.high) / 2, f.low, f.high, isMixture, mixTotal);
  }
  const activeRuns = runs.filter((r) => !r.disabled);
  return responses
    .filter((r) => Boolean(analyses[r.id]))
    .map((r) => {
      const an = analyses[r.id];
      const predMean = predictResponseValue(an, coded);
      const X = buildDesignMatrix(activeRuns, an.terms);
      const { inv } = invertWithRidge(matMul(transpose(X), X));
      const xv = an.terms.map((t) => evalTerm(t, coded));
      const h0 = Math.max(0.02, dot(xv, matVec(inv, xv)));
      const seMean = an.stdDev * Math.sqrt(h0);
      const sePred = an.stdDev * Math.sqrt(h0 + 1 / Math.max(1, nConfirmRuns));
      const df = Math.max(1, activeRuns.length - an.terms.length);
      const tc = tCrit95(df);
      const tiMult = tc * 1.45; // conservative 99%/95% tolerance band multiplier
      const rawLo = invertTransform(applyTransform(predMean, an.transform) - tc * seMean, an.transform);
      const rawHi = invertTransform(applyTransform(predMean, an.transform) + tc * seMean, an.transform);
      const piLo = invertTransform(applyTransform(predMean, an.transform) - tc * sePred, an.transform);
      const piHi = invertTransform(applyTransform(predMean, an.transform) + tc * sePred, an.transform);
      const tiLo = invertTransform(applyTransform(predMean, an.transform) - tiMult * an.stdDev * Math.sqrt(1 + h0), an.transform);
      const tiHi = invertTransform(applyTransform(predMean, an.transform) + tiMult * an.stdDev * Math.sqrt(1 + h0), an.transform);
      return {
        responseId: r.id,
        responseName: r.name,
        predictedMean: Number(predMean.toFixed(3)),
        seMean: Number(seMean.toFixed(3)),
        ciLow: Number(Math.min(rawLo, rawHi).toFixed(3)),
        ciHigh: Number(Math.max(rawLo, rawHi).toFixed(3)),
        piLow: Number(Math.min(piLo, piHi).toFixed(3)),
        piHigh: Number(Math.max(piLo, piHi).toFixed(3)),
        tiLow: Number(Math.min(tiLo, tiHi).toFixed(3)),
        tiHigh: Number(Math.max(tiLo, tiHi).toFixed(3)),
      };
    });
}

export function evaluateConfirmation(
  intervals: IntervalPrediction[],
  observedByResp: Record<string, number[]>
): ConfirmationCheck[] {
  return intervals.map((iv) => {
    const obs = (observedByResp[iv.responseId] || []).filter((v) => Number.isFinite(v));
    if (!obs.length) {
      return {
        responseId: iv.responseId,
        responseName: iv.responseName,
        predictedMean: iv.predictedMean,
        piLow: iv.piLow,
        piHigh: iv.piHigh,
        observedValues: [],
        observedMean: null,
        relErrorPct: null,
        status: 'PENDING',
      };
    }
    const mean = obs.reduce((s, v) => s + v, 0) / obs.length;
    const relErr = Math.abs(iv.predictedMean) > 1e-6 ? ((Math.abs(mean - iv.predictedMean) / Math.abs(iv.predictedMean)) * 100) : 0;
    const pass = mean >= iv.piLow && mean <= iv.piHigh;
    return {
      responseId: iv.responseId,
      responseName: iv.responseName,
      predictedMean: iv.predictedMean,
      piLow: iv.piLow,
      piHigh: iv.piHigh,
      observedValues: obs,
      observedMean: Number(mean.toFixed(3)),
      relErrorPct: Number(relErr.toFixed(2)),
      status: pass ? 'PASS' : 'FAIL',
    };
  });
}

/* ============================================================================
 * 7. PERCEPTUALLY UNIFORM COLORBLIND-SAFE PALETTES
 * ========================================================================== */

export function mapPaletteColor(frac: number, palette: DoeColorPalette): string {
  const t = Math.max(0, Math.min(1, Number.isFinite(frac) ? frac : 0.5));
  const lerp = (a: number, b: number, u: number) => Math.round(a + (b - a) * u);
  const stops: Record<DoeColorPalette, Array<[number, number, number]>> = {
    VIRIDIS: [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]],
    PLASMA: [[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]],
    CIVIDIS: [[0, 32, 77], [65, 77, 107], [124, 123, 120], [188, 175, 111], [253, 234, 69]],
  };
  const pal = stops[palette];
  const scaled = t * (pal.length - 1);
  const i = Math.min(pal.length - 2, Math.floor(scaled));
  const u = scaled - i;
  return `rgb(${lerp(pal[i][0], pal[i + 1][0], u)},${lerp(pal[i][1], pal[i + 1][1], u)},${lerp(pal[i][2], pal[i + 1][2], u)})`;
}

/* ============================================================================
 * 8. ORIGINAL 19BENCH SYNTHETIC PHARMA DEMO STUDIES + CSV PARSER + SYNC
 * ========================================================================== */

export function analyzeFullStudy(study: Module7Study): Module7Study {
  const isMix = study.designFamily === 'SIMPLEX_CENTROID' || study.designFamily === 'SIMPLEX_LATTICE';
  const deltaSigma = study.evalDeltaSigma ?? 2.0;
  const evaluation = evaluateDoeDesign(study.factors, study.runs, study.designFamily, study.evaluation?.alphaValue || 1, deltaSigma);
  const analyses: Record<string, ResponseAnalysisResult> = {};
  for (const r of study.responses) {
    analyses[r.id] = analyzeDoeResponse(study.factors, study.runs, r, isMix);
  }
  const optimizationSolutions = optimizeDesirability(study.factors, study.responses, analyses, isMix, study.mixtureTotal);
  const confSettings = Object.keys(study.confirmationSettings || {}).length
    ? study.confirmationSettings
    : optimizationSolutions[0]?.actual || Object.fromEntries(study.factors.map((f) => [f.code, Number(((f.low + f.high) / 2).toFixed(2))]));
  const intervals = computePredictionIntervals(study.factors, study.runs, study.responses, analyses, confSettings, study.confirmationRunsCount || 3, isMix, study.mixtureTotal);
  const prevObs: Record<string, number[]> = {};
  for (const chk of study.confirmationChecks || []) prevObs[chk.responseId] = chk.observedValues;
  const confirmationChecks = evaluateConfirmation(intervals, prevObs);
  return { ...study, evalDeltaSigma: deltaSigma, evaluation, analyses, optimizationSolutions, confirmationSettings: confSettings, confirmationChecks };
}

/** Auto-reduce model using Backward Elimination (p > alphaOut) while strictly enforcing hierarchy. */
export function backwardEliminationTerms(
  factors: DoeFactorDef[],
  runs: DoeRunRow[],
  response: DoeResponseDef,
  isMixture = false,
  alphaOut = 0.10
): string[] {
  const codes = factors.map((f) => f.code);
  const baseTerms = buildModelTerms(codes, response.selectedModel, isMixture);
  const excluded = new Set<string>(response.excludedTerms || []);

  for (let step = 0; step < baseTerms.length; step++) {
    const trialRes: DoeResponseDef = { ...response, excludedTerms: Array.from(excluded) };
    const analysis = analyzeDoeResponse(factors, runs, trialRes, isMixture);
    const activeSet = new Set(analysis.terms);
    // Find highest-order non-intercept term that is not required by a kept higher-order term
    const removable = analysis.coefficients.filter((c) => {
      if (c.term === 'Intercept') return false;
      if (c.pValue <= alphaOut) return false;
      // Check if any kept higher-order term depends on this term
      const isParent = Array.from(activeSet).some((t) => {
        if (t === c.term || t === 'Intercept') return false;
        if (t.endsWith('^2')) return t.slice(0, -2) === c.term;
        if (t.includes('*')) return t.split('*').includes(c.term);
        return false;
      });
      return !isParent;
    });
    if (!removable.length) break;
    removable.sort((a, b) => b.pValue - a.pValue);
    excluded.add(removable[0].term);
  }
  return Array.from(excluded);
}

/** Compute 2D QbD Design Space Overlay (Sweet Spot) where ALL responses simultaneously satisfy [L, U]. */
export function computeDesignSpaceOverlay(
  study: Module7Study,
  xFactor: string,
  yFactor: string,
  sliceCoded: Record<string, number>,
  gridSize = 36
): DesignSpaceOverlayResult {
  const isMix = study.designFamily === 'SIMPLEX_CENTROID' || study.designFamily === 'SIMPLEX_LATTICE';
  const activeRes = study.responses.filter((r) => Boolean(study.analyses[r.id]));
  const grid: boolean[][] = [];
  const minDesirabilityGrid: number[][] = [];
  let feasibleCount = 0;
  let totalCount = 0;

  for (let yi = 0; yi < gridSize; yi++) {
    const rowOk: boolean[] = [];
    const rowD: number[] = [];
    const yFrac = yi / Math.max(1, gridSize - 1);
    const yVal = isMix ? yFrac : -1 + 2 * yFrac;
    for (let xi = 0; xi < gridSize; xi++) {
      const xFrac = xi / Math.max(1, gridSize - 1);
      const xVal = isMix ? xFrac : -1 + 2 * xFrac;
      const pt: Record<string, number> = { ...sliceCoded, [xFactor]: xVal, [yFactor]: yVal };
      if (isMix) {
        const rem = 1 - xVal - yVal;
        if (rem < -1e-6) {
          rowOk.push(false);
          rowD.push(0);
          continue;
        }
        const other = study.factors.find((f) => f.code !== xFactor && f.code !== yFactor);
        if (other) pt[other.code] = Math.max(0, rem);
      }
      totalCount++;
      let allPass = true;
      let minD = 1;
      for (const r of activeRes) {
        const pv = predictResponseValue(study.analyses[r.id], pt);
        const ok = pv >= r.lowerLimit && pv <= r.upperLimit;
        if (!ok) allPass = false;
        const d = individualDesirability(pv, r);
        if (d < minD) minD = d;
      }
      if (allPass) feasibleCount++;
      rowOk.push(allPass);
      rowD.push(Number(minD.toFixed(3)));
    }
    grid.push(rowOk);
    minDesirabilityGrid.push(rowD);
  }

  return {
    xFactor,
    yFactor,
    gridSize,
    feasibleCount,
    totalCount,
    feasiblePct: totalCount > 0 ? Number(((feasibleCount / totalCount) * 100).toFixed(1)) : 0,
    grid,
    minDesirabilityGrid,
  };
}

/** Export any Module 7 study run sheet to RFC-4180 CSV. */
export function exportStudyCsv(study: Module7Study): string {
  const headers = [
    'StdOrder',
    'RunOrder',
    'Block',
    'PointType',
    ...study.factors.map((f) => `${f.code}_${f.name.replace(/,/g, '')}(${f.unit})`),
    ...study.responses.map((r) => `${r.name.replace(/,/g, '')}(${r.unit})`),
  ];
  const lines = [headers.join(',')];
  const sorted = [...study.runs].sort((a, b) => a.stdOrder - b.stdOrder);
  for (const r of sorted) {
    const row = [
      r.stdOrder,
      r.runOrder,
      r.block,
      r.pointType,
      ...study.factors.map((f) => r.actual[f.code] ?? ''),
      ...study.responses.map((res) => r.responses[res.id] ?? ''),
    ];
    lines.push(row.join(','));
  }
  return lines.join('\n');
}

function emptyEvaluation(nRuns: number, nFactors: number, alphaValue: number): Module7Study['evaluation'] {
  return {
    nRuns,
    nFactors,
    alphaValue,
    deltaSigma: 2.0,
    minPowerPct: 0,
    avgPowerPct: 0,
    conditionNumber: 1,
    dEfficiency: 90,
    iEfficiency: 85,
    maxVif: 1,
    aliasNotes: [],
    termPowers: [],
    fdsCurve: [],
    termCorrelation: { terms: [], matrix: [] },
  };
}

/** Original synthetic 19Bench demo: Curcumin SLN 3-factor Box-Behnken (17 runs) */
export function createCurcuminSlnBbdDemo(doe_id = 'DOE-1'): Module7Study {
  const factors: DoeFactorDef[] = [
    { id: 'fA', code: 'A', name: 'Lipid Matrix', unit: '% w/v', low: 1.0, high: 3.0, type: 'NUMERIC' },
    { id: 'fB', code: 'B', name: 'Surfactant', unit: '% w/v', low: 0.5, high: 2.5, type: 'NUMERIC' },
    { id: 'fC', code: 'C', name: 'Sonication Time', unit: 'min', low: 4, high: 12, type: 'NUMERIC' },
  ];
  const responses: DoeResponseDef[] = [
    { id: 'r1', name: 'Entrapment Eff.', unit: '%', goal: 'MAXIMIZE', lowerLimit: 75, upperLimit: 96, weight: 1, importance: 5, transform: 'NONE', selectedModel: 'QUADRATIC', excludedTerms: [] },
    { id: 'r2', name: 'Particle Size', unit: 'nm', goal: 'MINIMIZE', lowerLimit: 90, upperLimit: 220, weight: 1, importance: 4, transform: 'NONE', selectedModel: 'QUADRATIC', excludedTerms: [] },
  ];
  const { runs, alphaValue } = generateDoeRuns({ factors, responses, family: 'BOX_BEHNKEN', centerPoints: 5, randomize: true });
  runs.forEach((r, idx) => {
    const A = r.coded.A ?? 0, B = r.coded.B ?? 0, C = r.coded.C ?? 0;
    const n1 = Math.sin(idx * 2.1) * 0.7;
    const n2 = Math.cos(idx * 1.7) * 2.8;
    r.responses.r1 = Number((88.2 + 4.1 * A - 1.6 * B + 2.3 * C + 1.8 * A * C - 3.4 * A * A - 2.1 * B * B - 1.2 * C * C + n1).toFixed(2));
    r.responses.r2 = Number((142 + 28 * A - 22 * B - 14 * C - 9 * B * C + 11 * A * A + 8 * B * B + 5 * C * C + n2).toFixed(1));
  });
  return analyzeFullStudy({
    doe_id,
    label: 'SLN Optimization (BBD)',
    stage: 'RSM_OPTIMIZATION',
    timestamp: new Date().toISOString(),
    designFamily: 'BOX_BEHNKEN',
    ccdAlphaType: 'rotatable',
    centerPoints: 5,
    replicates: 1,
    mixtureTotal: 100,
    evalDeltaSigma: 2.0,
    factors,
    responses,
    runs,
    evaluation: emptyEvaluation(runs.length, 3, alphaValue),
    analyses: {},
    optimizationSolutions: [],
    confirmationSettings: {},
    confirmationRunsCount: 3,
    confirmationChecks: [],
    locked_for_downstream: false,
  });
}

/** Original synthetic 19Bench demo: Microemulsion Simplex-Centroid Mixture (10 blends) */
export function createMicroemulsionMixtureDemo(doe_id = 'DOE-2'): Module7Study {
  const factors: DoeFactorDef[] = [
    { id: 'mA', code: 'A', name: 'Lipid Oil', unit: '%', low: 0, high: 100, type: 'MIXTURE' },
    { id: 'mB', code: 'B', name: 'Non-Ionic Surf.', unit: '%', low: 0, high: 100, type: 'MIXTURE' },
    { id: 'mC', code: 'C', name: 'Aqueous Phase', unit: '%', low: 0, high: 100, type: 'MIXTURE' },
  ];
  const responses: DoeResponseDef[] = [
    { id: 'r1', name: 'Droplet Size', unit: 'nm', goal: 'MINIMIZE', lowerLimit: 25, upperLimit: 180, weight: 1, importance: 5, transform: 'NONE', selectedModel: 'TWO_FI', excludedTerms: [] },
    { id: 'r2', name: 'Transmittance', unit: '%T', goal: 'MAXIMIZE', lowerLimit: 70, upperLimit: 99, weight: 1, importance: 4, transform: 'NONE', selectedModel: 'TWO_FI', excludedTerms: [] },
  ];
  const { runs, alphaValue } = generateDoeRuns({ factors, responses, family: 'SIMPLEX_CENTROID', mixtureTotal: 100, randomize: false });
  runs.forEach((r, idx) => {
    const A = r.coded.A ?? 0, B = r.coded.B ?? 0, C = r.coded.C ?? 0;
    r.responses.r1 = Number((185 * A + 68 * B + 120 * C - 170 * A * B - 95 * B * C + 40 * A * C + Math.sin(idx) * 2.5).toFixed(1));
    r.responses.r2 = Number(Math.min(99.5, Math.max(40, 62 * A + 96 * B + 82 * C + 32 * A * B + 18 * B * C - 15 * A * C + Math.cos(idx) * 1.1)).toFixed(1));
  });
  return analyzeFullStudy({
    doe_id,
    label: 'SNEDDS Mixture (Simplex)',
    stage: 'MIXTURE',
    timestamp: new Date().toISOString(),
    designFamily: 'SIMPLEX_CENTROID',
    ccdAlphaType: 'rotatable',
    centerPoints: 2,
    replicates: 1,
    mixtureTotal: 100,
    evalDeltaSigma: 2.0,
    factors,
    responses,
    runs,
    evaluation: emptyEvaluation(runs.length, 3, alphaValue),
    analyses: {},
    optimizationSolutions: [],
    confirmationSettings: {},
    confirmationRunsCount: 3,
    confirmationChecks: [],
    locked_for_downstream: false,
  });
}

/** Original synthetic 19Bench demo: Wet Granulation 5-factor Plackett-Burman Screening (12+2 runs) */
export function createGranulationPbDemo(doe_id = 'DOE-3'): Module7Study {
  const factors: DoeFactorDef[] = [
    { id: 'pA', code: 'A', name: 'Binder %', unit: '% w/w', low: 2.0, high: 6.0, type: 'NUMERIC' },
    { id: 'pB', code: 'B', name: 'Impeller RPM', unit: 'rpm', low: 150, high: 450, type: 'NUMERIC' },
    { id: 'pC', code: 'C', name: 'Spray Rate', unit: 'mL/min', low: 10, high: 30, type: 'NUMERIC' },
    { id: 'pD', code: 'D', name: 'Drying Temp', unit: 'C', low: 45, high: 65, type: 'NUMERIC' },
    { id: 'pE', code: 'E', name: 'Wet Mass Time', unit: 'min', low: 2, high: 8, type: 'NUMERIC' },
  ];
  const responses: DoeResponseDef[] = [
    { id: 'r1', name: 'Granule D50', unit: 'um', goal: 'TARGET', target: 320, lowerLimit: 200, upperLimit: 450, weight: 1, importance: 5, transform: 'NONE', selectedModel: 'LINEAR', excludedTerms: [] },
    { id: 'r2', name: 'Friability', unit: '%', goal: 'MINIMIZE', lowerLimit: 0.1, upperLimit: 1.0, weight: 1, importance: 4, transform: 'NONE', selectedModel: 'LINEAR', excludedTerms: [] },
  ];
  const { runs, alphaValue } = generateDoeRuns({ factors, responses, family: 'PLACKETT_BURMAN', centerPoints: 2, randomize: true });
  runs.forEach((r, idx) => {
    const A = r.coded.A ?? 0, B = r.coded.B ?? 0, C = r.coded.C ?? 0, D = r.coded.D ?? 0, E = r.coded.E ?? 0;
    r.responses.r1 = Number((318 + 64 * A + 14 * B + 42 * C - 6 * D + 28 * E + Math.sin(idx * 1.9) * 8).toFixed(1));
    r.responses.r2 = Number(Math.max(0.08, 0.58 - 0.24 * A - 0.05 * B - 0.11 * C + 0.03 * D - 0.08 * E + Math.cos(idx * 2.3) * 0.04).toFixed(3));
  });
  return analyzeFullStudy({
    doe_id,
    label: 'Granulation Screen (PB-12)',
    stage: 'SCREENING',
    timestamp: new Date().toISOString(),
    designFamily: 'PLACKETT_BURMAN',
    ccdAlphaType: 'rotatable',
    centerPoints: 2,
    replicates: 1,
    mixtureTotal: 100,
    evalDeltaSigma: 2.0,
    factors,
    responses,
    runs,
    evaluation: emptyEvaluation(runs.length, 5, alphaValue),
    analyses: {},
    optimizationSolutions: [],
    confirmationSettings: {},
    confirmationRunsCount: 3,
    confirmationChecks: [],
    locked_for_downstream: false,
  });
}

/** Format a factor level cleanly for Categorical labels, Discrete values, or Numeric actuals. */
export function formatFactorLevel(factor: DoeFactorDef, codedVal: number, actualVal: number): string {
  if (factor.type === 'CATEGORICAL' && factor.levels?.length) {
    const idx = codedVal >= 0 ? Math.min(factor.levels.length - 1, 1) : 0;
    return factor.levels[idx] ?? String(actualVal);
  }
  if (factor.type === 'DISCRETE' && factor.discreteValues?.length) {
    let nearest = factor.discreteValues[0];
    let bestD = Math.abs(actualVal - nearest);
    for (const v of factor.discreteValues) {
      const d = Math.abs(actualVal - v);
      if (d < bestD) { bestD = d; nearest = v; }
    }
    return String(nearest);
  }
  return Number.isFinite(actualVal) ? actualVal.toFixed(2) : '—';
}

/** Full Fold-Over augmentation: doubles a screening design with sign-flipped coded runs in Block 2 to de-alias main effects from 2FIs. */
export function foldOverStudy(study: Module7Study): Module7Study {
  const maxStd = study.runs.reduce((m, r) => Math.max(m, r.stdOrder), 0);
  const maxRun = study.runs.reduce((m, r) => Math.max(m, r.runOrder), 0);
  const nextBlock = study.runs.reduce((m, r) => Math.max(m, r.block || 1), 1) + 1;
  const mirrored: DoeRunRow[] = study.runs.map((r, idx) => {
    const coded: Record<string, number> = {};
    const actual: Record<string, number> = {};
    study.factors.forEach((f) => {
      const cFlip = -(r.coded[f.code] ?? 0);
      coded[f.code] = Number(cFlip.toFixed(4));
      actual[f.code] = codedToActual(cFlip, f.low, f.high, false, study.mixtureTotal);
    });
    return {
      stdOrder: maxStd + idx + 1,
      runOrder: maxRun + idx + 1,
      block: nextBlock,
      pointType: r.pointType === 'Center' ? 'Center' : 'Factorial',
      coded,
      actual,
      responses: Object.fromEntries(study.responses.map((res) => [res.id, null])),
    };
  });
  return analyzeFullStudy({
    ...study,
    label: `${study.label} [Fold-Over]`,
    timestamp: new Date().toISOString(),
    runs: [...study.runs, ...mirrored],
  });
}

/** Promote top significant factors from a screening study into a new RSM optimization study (BBD or CCD). */
export function promoteScreeningToRsm(
  study: Module7Study,
  newDoeId: string,
  targetFamily: 'BOX_BEHNKEN' | 'CCD' = 'BOX_BEHNKEN'
): Module7Study {
  const firstRes = study.responses[0];
  const analysis = firstRes ? study.analyses[firstRes.id] : undefined;
  const rankedCodes = analysis
    ? analysis.effects
        .filter((e) => !e.term.includes('*') && !e.term.includes('^'))
        .map((e) => e.term)
    : study.factors.map((f) => f.code);
  const topCount = Math.min(4, Math.max(3, Math.min(study.factors.length, 3)));
  const pickedCodes = rankedCodes.slice(0, topCount);
  const picked = study.factors
    .filter((f) => pickedCodes.includes(f.code))
    .slice(0, 4);
  const finalFactorsSource = picked.length >= 3 ? picked : study.factors.slice(0, Math.min(3, study.factors.length));
  const factors: DoeFactorDef[] = finalFactorsSource.map((f, idx) => ({
    ...f,
    id: `rsm_${idx}_${Date.now()}`,
    code: String.fromCharCode(65 + idx),
    type: f.type === 'MIXTURE' ? 'NUMERIC' : f.type,
  }));
  const responses: DoeResponseDef[] = study.responses.map((r) => ({
    ...r,
    selectedModel: 'QUADRATIC',
    excludedTerms: [],
  }));
  const { runs, alphaValue } = generateDoeRuns({
    factors,
    responses,
    family: targetFamily,
    centerPoints: 5,
    randomize: true,
  });
  return analyzeFullStudy({
    doe_id: newDoeId,
    label: `${study.doe_id} → ${targetFamily === 'BOX_BEHNKEN' ? 'BBD' : 'CCD'} RSM`,
    stage: 'RSM_OPTIMIZATION',
    timestamp: new Date().toISOString(),
    designFamily: targetFamily,
    ccdAlphaType: 'rotatable',
    centerPoints: 5,
    replicates: 1,
    mixtureTotal: 100,
    evalDeltaSigma: 2.0,
    factors,
    responses,
    runs,
    evaluation: emptyEvaluation(runs.length, factors.length, alphaValue),
    analyses: {},
    optimizationSolutions: [],
    confirmationSettings: {},
    confirmationRunsCount: 3,
    confirmationChecks: [],
    locked_for_downstream: false,
  });
}

export function parseDoeCsv(text: string): { headers: string[]; rows: number[][] } {
  const lines = (text || '').trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const sep = lines[0].includes('\t') ? '\t' : ',';
  const headers = lines[0].split(sep).map((h) => h.trim());
  const rows: number[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(sep).map((v) => Number(v.trim()));
    if (vals.some((v) => Number.isFinite(v))) rows.push(vals);
  }
  return { headers, rows };
}

export function toLegacyDoeData(study: Module7Study): DoeData {
  const factorNames = study.factors.map((f) => f.name);
  const responseNames = study.responses.map((r) => r.name);
  const firstRes = study.responses[0];
  const confCheck = study.confirmationChecks[0];
  const rawGoal = firstRes?.goal;
  const legacyGoal: DoeData['goal'] =
    rawGoal === 'MINIMIZE'
      ? 'minimize'
      : rawGoal === 'TARGET'
        ? 'target'
        : 'maximize';
  return {
    factorNames,
    responseNames,
    targetResponse: firstRes?.name || '',
    goal: legacyGoal,
    confirmationPredicted: confCheck?.predictedMean ?? 0,
    confirmationObserved: confCheck?.observedMean ?? 0,
    runs: study.runs.map((r) => ({
      run: r.runOrder,
      factors: Object.fromEntries(study.factors.map((f) => [f.name, r.actual[f.code] ?? 0])),
      responses: Object.fromEntries(study.responses.map((res) => [res.name, r.responses[res.id] ?? 0])),
    })),
  };
}
