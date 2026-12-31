import type { ExperimentLedger } from '../../types/experiment';
import type {
  M16CorrectedPoint,
  M16Gate,
  M16ModelFit,
  M16Result,
  M16Timepoint,
  Module16Assessment,
} from '../../types/module16';
import { runM15BridgeSimulation, createInitialModule15Assessment } from '../m15-bridge/bridgeEngine';

function hashM16(payload: unknown): string {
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
  return `m16-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function ols(xs: number[], ys: number[]): { slope: number; intercept: number; r2: number } {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] || 0, r2: 0 };
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx <= 1e-12 || syy <= 1e-12) return { slope: 0, intercept: my, r2: 0 };
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = Math.max(0, Math.min(1, (sxy * sxy) / (sxx * syy)));
  return { slope, intercept, r2 };
}

function rmseOf(actual: number[], pred: number[]): number {
  if (!actual.length) return 0;
  let sse = 0;
  for (let i = 0; i < actual.length; i++) sse += Math.pow(actual[i] - pred[i], 2);
  return Number(Math.sqrt(sse / actual.length).toFixed(2));
}

function interpTime(pts: Array<{ timeMin: number; pct: number }>, target: number): number | null {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a.pct < target && b.pct >= target) {
      const f = (target - a.pct) / Math.max(1e-6, b.pct - a.pct);
      return Number((a.timeMin + f * (b.timeMin - a.timeMin)).toFixed(1));
    }
  }
  return null;
}

/**
 * Full In-Vitro Dissolution Calculations, FDA f1/f2 Similarity & 6-Model Release Kinetics.
 */
export function analyzeModule16Dissolution(a: Module16Assessment): M16Result {
  const sorted = [...a.timepoints]
    .filter((p) => Number.isFinite(p.timeMin) && p.timeMin >= 0 && Number.isFinite(p.testRawPct) && Number.isFinite(p.refPct))
    .sort((x, y) => x.timeMin - y.timeMin);

  const vm = Math.max(10, Number.isFinite(a.mediumVolumeMl) ? a.mediumVolumeMl : 900);
  const vs = Math.max(0, Number.isFinite(a.sampleVolumeMl) ? a.sampleVolumeMl : 5);
  const dose = Math.max(0.1, Number.isFinite(a.doseMg) ? a.doseMg : 100);
  const cs = Math.max(1e-4, Number.isFinite(a.solubilityMgMl) ? a.solubilityMgMl : 0.45);
  const sinkRatio = Number(((cs * vm) / dose).toFixed(2));
  const sinkPass = sinkRatio >= 3;

  // Deduplicate identical timestamps by averaging so volume-replacement aliquots are not double-counted
  const deduped: M16Timepoint[] = [];
  let dupTimestampCount = 0;
  for (const p of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.timeMin - p.timeMin) < 1e-6) {
      dupTimestampCount++;
      prev.testRawPct = (prev.testRawPct + p.testRawPct) / 2;
      prev.refPct = (prev.refPct + p.refPct) / 2;
    } else {
      deduped.push({ ...p });
    }
  }

  // Volume-replacement correction: Q_corr,n = Q_raw,n + (Vs / Vm) * Σ_{i<n} Q_raw,i
  let prevSum = 0;
  const corrected: M16CorrectedPoint[] = deduped.map((p, idx) => {
    const raw = Math.max(0, Math.min(120, p.testRawPct));
    const refClamped = Math.max(0, Math.min(120, p.refPct));
    const corr = a.applyVolumeCorrection && idx > 0 ? Math.min(110, raw + (vs / vm) * prevSum) : raw;
    prevSum += raw;
    return {
      timeMin: p.timeMin,
      testRawPct: Number(raw.toFixed(2)),
      testCorrPct: Number(corr.toFixed(2)),
      refPct: Number(refClamped.toFixed(2)),
      absDiffPct: Number(Math.abs(corr - refClamped).toFixed(2)),
    };
  });

  // FDA/EMA f1 & f2 (with optional <= 1 point > 85% truncation rule; >= 3 points required for regulatory verdict)
  const f2Candidates = corrected.filter((p) => p.timeMin > 0);
  let f2Pts = f2Candidates;
  let f2Truncated85 = false;
  if (a.enforceFda85Rule && f2Candidates.length > 0) {
    const kept: M16CorrectedPoint[] = [];
    for (const p of f2Candidates) {
      kept.push(p);
      if (p.testCorrPct > 85 || p.refPct > 85) {
        if (kept.length < f2Candidates.length) f2Truncated85 = true;
        break;
      }
    }
    f2Pts = kept;
  }

  let f1 = 0;
  let f2 = 100;
  let similarityVerdict: M16Result['similarityVerdict'] = 'INSUFFICIENT_DATA';
  if (f2Pts.length >= 2) {
    const sumRef = f2Pts.reduce((s, p) => s + p.refPct, 0);
    const sumAbs = f2Pts.reduce((s, p) => s + Math.abs(p.refPct - p.testCorrPct), 0);
    const sumSq = f2Pts.reduce((s, p) => s + Math.pow(p.refPct - p.testCorrPct, 2), 0);
    f1 = sumRef > 0 ? Number(((sumAbs / sumRef) * 100).toFixed(2)) : 0;
    const rawF2 = 50 * Math.log10(Math.pow(1 + sumSq / f2Pts.length, -0.5) * 100);
    f2 = Number(Math.max(0, Math.min(100, rawF2)).toFixed(2));
    if (f2Pts.length >= 3) {
      similarityVerdict = f2 >= 50 && f1 <= 15 ? 'SIMILAR' : 'NOT_SIMILAR';
    }
  }

  // Dissolution Efficiency (DE%) & MDT
  const tEnd = corrected.length ? Math.max(1, corrected[corrected.length - 1].timeMin) : 1;
  let aucTest = 0;
  let aucRef = 0;
  let mdtArea = 0;
  const qMax = corrected.length ? Math.max(1, corrected[corrected.length - 1].testCorrPct) : 100;
  for (let i = 1; i < corrected.length; i++) {
    const dt = corrected[i].timeMin - corrected[i - 1].timeMin;
    aucTest += 0.5 * (corrected[i - 1].testCorrPct + corrected[i].testCorrPct) * dt;
    aucRef += 0.5 * (corrected[i - 1].refPct + corrected[i].refPct) * dt;
    mdtArea += 0.5 * ((qMax - corrected[i - 1].testCorrPct) + (qMax - corrected[i].testCorrPct)) * dt;
  }
  const deTestPct = Number((aucTest / tEnd).toFixed(1));
  const deRefPct = Number((aucRef / tEnd).toFixed(1));
  const mdtTestMin = Number(Math.max(0, mdtArea / qMax).toFixed(1));

  // 6 Kinetic Release Models on t > 0 points
  const pos = corrected.filter((p) => p.timeMin > 0 && p.testCorrPct > 0);
  const ts = pos.map((p) => p.timeMin);
  const qs = pos.map((p) => p.testCorrPct);
  const allTimes = corrected.map((p) => p.timeMin);
  const allActual = corrected.map((p) => p.testCorrPct);

  const models: M16ModelFit[] = [];

  const buildModel = (
    key: M16ModelFit['key'],
    name: string,
    equation: string,
    rawR2: number,
    nPoints: number,
    paramLabel: string,
    mechanism: string,
    predicted: Array<{ timeMin: number; pct: number }>,
    note?: string
  ): M16ModelFit => {
    const k = 2; // 2 fitted parameters per model
    const r2 = Number(rawR2.toFixed(4));
    const adjR2 = nPoints > k + 1 ? Number(Math.max(0, 1 - ((1 - rawR2) * (nPoints - 1)) / (nPoints - k - 1)).toFixed(4)) : r2;
    const predVals = predicted.map((p) => p.pct);
    const rmse = rmseOf(allActual, predVals);
    const sse = allActual.reduce((s, v, i) => s + Math.pow(v - predVals[i], 2), 0);
    const nAll = Math.max(1, allActual.length);
    const aic = Number((nAll * Math.log(Math.max(1e-6, sse / nAll)) + 2 * k).toFixed(2));
    const residuals = corrected.map((c, i) => ({
      timeMin: c.timeMin,
      res: Number((c.testCorrPct - predVals[i]).toFixed(2)),
    }));
    return { key, name, equation, r2, adjR2, rmse, aic, nPoints, paramLabel, mechanism, predicted, residuals, note };
  };

  // 1. Zero-Order: Q = Q0 + K0*t
  {
    const f = ols(ts, qs);
    const pred = allTimes.map((t) => ({ timeMin: t, pct: Number(Math.max(0, Math.min(105, f.intercept + f.slope * t)).toFixed(2)) }));
    models.push(buildModel('zero_order', 'Zero-Order', 'Qₜ = Q₀ + K₀·t', f.r2, pos.length, `K₀ = ${f.slope.toFixed(3)} %/min`, 'Constant release rate independent of concentration.', pred));
  }

  // 2. First-Order: ln(100 - Q) = ln(Q0) - K1*t
  {
    const foPts = pos.filter((p) => p.testCorrPct < 99.5);
    const f = ols(foPts.map((p) => p.timeMin), foPts.map((p) => Math.log(100 - p.testCorrPct)));
    const k1 = Math.max(0, -f.slope);
    const pred = allTimes.map((t) => ({ timeMin: t, pct: Number(Math.max(0, Math.min(100, 100 * (1 - Math.exp(-k1 * t)))).toFixed(2)) }));
    models.push(buildModel('first_order', 'First-Order', 'ln(100 − Qₜ) = ln(100) − K₁·t', f.r2, foPts.length, `K₁ = ${k1.toFixed(4)} min⁻¹`, 'Concentration-dependent exponential release.', pred));
  }

  // 3. Higuchi: Q = KH * sqrt(t)
  {
    const f = ols(ts.map((t) => Math.sqrt(t)), qs);
    const pred = allTimes.map((t) => ({ timeMin: t, pct: Number(Math.max(0, Math.min(105, f.intercept + f.slope * Math.sqrt(t))).toFixed(2)) }));
    models.push(buildModel('higuchi', 'Higuchi', 'Qₜ = Kₕ · √t', f.r2, pos.length, `Kₕ = ${f.slope.toFixed(3)} %·min⁻⁰·⁵`, 'Fickian matrix diffusion from porous carrier.', pred));
  }

  // 4. Korsmeyer-Peppas (STRICT Q <= 60% fitting window!)
  {
    const kpPts = pos.filter((p) => p.testCorrPct <= 60);
    const f = ols(kpPts.map((p) => Math.log(p.timeMin)), kpPts.map((p) => Math.log(p.testCorrPct / 100)));
    const negativeSlope = f.slope < 0;
    const nExp = Math.max(0, Number.isFinite(f.slope) ? f.slope : 0);
    const kKp = Math.exp(f.intercept) * 100;
    const pred = allTimes.map((t) => ({ timeMin: t, pct: Number((t <= 0 ? 0 : Math.max(0, Math.min(105, kKp * Math.pow(t, nExp)))).toFixed(2)) }));
    const mech = negativeSlope
      ? 'Non-monotonic / decreasing window (n clamped to 0)'
      : nExp < 0.45 ? 'Fickian diffusion (n < 0.45)' : nExp < 0.89 ? 'Anomalous / non-Fickian (0.45–0.89)' : 'Case-II / erosion transport (n ≥ 0.89)';
    const notes: string[] = [];
    if (kpPts.length < 3) notes.push('Fewer than 3 points ≤ 60% — interpret n cautiously.');
    if (negativeSlope) notes.push('Negative log-log slope detected — n clamped to 0 to prevent small-t divergence.');
    models.push(
      buildModel(
        'korsmeyer_peppas', 'Korsmeyer–Peppas', 'Mₜ/M∞ = K_KP · tⁿ (Q ≤ 60%)', f.r2, kpPts.length,
        `n = ${nExp.toFixed(3)}, K = ${(kKp / 100).toFixed(3)}`, mech, pred,
        notes.length ? notes.join(' ') : undefined
      )
    );
  }

  // 5. Hixson-Crowell: 100^(1/3) - (100 - Q)^(1/3) = Khc * t
  {
    const hcPts = pos.filter((p) => p.testCorrPct < 99.5);
    const c100 = Math.cbrt(100);
    const f = ols(hcPts.map((p) => p.timeMin), hcPts.map((p) => c100 - Math.cbrt(100 - p.testCorrPct)));
    const khc = Math.max(0, f.slope);
    const pred = allTimes.map((t) => ({
      timeMin: t,
      pct: Number(Math.max(0, Math.min(100, 100 - Math.pow(Math.max(0, c100 - khc * t), 3))).toFixed(2)),
    }));
    models.push(buildModel('hixson_crowell', 'Hixson–Crowell', '100¹/³ − (100−Qₜ)¹/³ = K_HC·t', f.r2, hcPts.length, `K_HC = ${khc.toFixed(4)}`, 'Surface-area-diminishing cube-root erosion.', pred));
  }

  // 6. Weibull: ln(-ln(1 - Q/100)) = β*ln(t) - ln(α)
  {
    const wPts = pos.filter((p) => p.testCorrPct > 0.5 && p.testCorrPct < 99);
    const f = ols(wPts.map((p) => Math.log(p.timeMin)), wPts.map((p) => Math.log(-Math.log(1 - p.testCorrPct / 100))));
    const beta = Math.max(0.1, Number.isFinite(f.slope) ? f.slope : 0.1);
    const tdRaw = Math.exp(-f.intercept / beta);
    const td = Number.isFinite(tdRaw) ? Math.max(0.1, Math.min(1e6, tdRaw)) : 120;
    const pred = allTimes.map((t) => ({
      timeMin: t,
      pct: Number((t <= 0 ? 0 : Math.max(0, Math.min(100, 100 * (1 - Math.exp(-Math.pow(t / Math.max(0.1, td), beta)))))).toFixed(2)),
    }));
    models.push(
      buildModel(
        'weibull', 'Weibull', 'Qₜ = 100·[1 − exp(−(t/Td)^β)]', f.r2, wPts.length,
        `β = ${beta.toFixed(3)}, Td = ${td.toFixed(1)} min`,
        beta < 0.75 ? 'Fickian-like diffusion (β < 0.75)' : beta <= 1.0 ? 'Combined diffusion/case-II' : 'Sigmoidal / lag-phase release (β > 1)', pred
      )
    );
  }

  const bestModel = [...models].sort((x, y) => (y.adjR2 !== x.adjR2 ? y.adjR2 - x.adjR2 : x.aic - y.aic))[0] || null;
  const activeGates: M16Gate[] = ['EXPERIMENTAL', sinkPass ? 'SINK_VERIFIED' : 'SINK_LIMITED'];
  if (a.coupledFromM15) activeGates.push('COUPLED_M15');
  if (similarityVerdict === 'SIMILAR') activeGates.push('SIMILAR_F2');
  else if (similarityVerdict === 'NOT_SIMILAR') activeGates.push('NON_SIMILAR');

  const corrPairs = corrected.map((c) => ({ timeMin: c.timeMin, pct: c.testCorrPct }));
  return {
    provenanceHash: hashM16({ dose, cs, vm, vs, corrected }),
    activeGates,
    corrected,
    f1,
    f2,
    f2PointCount: f2Pts.length,
    f2Truncated85,
    similarityVerdict,
    deTestPct,
    deRefPct,
    mdtTestMin,
    t50Min: interpTime(corrPairs, 50),
    t80Min: interpTime(corrPairs, 80),
    t90Min: interpTime(corrPairs, 90),
    sinkRatio,
    sinkPass,
    models,
    bestModel,
    summary: `f₁ = ${f1.toFixed(2)}, f₂ = ${f2.toFixed(2)} (${similarityVerdict}${f2Pts.length < 3 ? ' — FDA requires ≥3 pts' : ''}) · Best fit: ${bestModel?.name || 'N/A'} (Adj R²=${bestModel?.adjR2.toFixed(4) ?? '0'}, R²=${bestModel?.r2.toFixed(4) ?? '0'}) · Sink ${sinkRatio}×${dupTimestampCount > 0 ? ` · ${dupTimestampCount} duplicate timepoint(s) averaged` : ''}.`,
  };
}

/** Pull simulated baseline profile directly from Module 15 (Bridge Simulator). */
export function pullRefFromModule15(ledger: ExperimentLedger): M16Timepoint[] {
  const m15 = ledger.module15_assessment ?? createInitialModule15Assessment(ledger);
  const res = runM15BridgeSimulation(m15.params);
  const targets = [0, 5, 10, 15, 30, 45, 60, 90, 120];
  return targets.map((t) => {
    const hit = res.points.reduce((best, p) => (Math.abs(p.timeMin - t) < Math.abs(best.timeMin - t) ? p : best), res.points[0]);
    return { timeMin: t, testRawPct: Number(Math.min(100, hit.dissolvedPct * 1.03).toFixed(1)), refPct: Number(hit.dissolvedPct.toFixed(1)) };
  });
}

export function createInitialModule16Assessment(ledger: ExperimentLedger): Module16Assessment {
  const legacyPts = ledger.m14?.timepoints || [];
  const timepoints: M16Timepoint[] =
    legacyPts.length >= 3
      ? legacyPts.map((p) => ({ timeMin: p.timeMin, testRawPct: p.testAbsOrPct, refPct: p.refPct }))
      : pullRefFromModule15(ledger);

  return {
    version: 1,
    activeSection: 'profile',
    sampleName: ledger.molecule_name?.trim() || 'Curcumin',
    doseMg: ledger.m14?.doseMg || 100,
    solubilityMgMl: ledger.m16?.solubilityMgMl || 0.45,
    mediumVolumeMl: ledger.m14?.mediumVolumeMl || 900,
    sampleVolumeMl: ledger.m14?.sampleVolumeMl || 5,
    applyVolumeCorrection: true,
    enforceFda85Rule: true,
    coupledFromM15: legacyPts.length < 3,
    selectedModel: 'weibull',
    timepoints,
    updatedAt: new Date().toISOString(),
  };
}
