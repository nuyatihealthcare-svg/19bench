import type { ExperimentLedger } from '../../types/experiment';
import type { M15BridgeParams, M15BridgeResult, M15CurvePoint, M15Gate, Module15Assessment } from '../../types/module15';
import { calculateDisintegrationMetrics } from '../m14-disintegrx/disintegrxEngine';
import { runModule13Pipeline } from '../m13-particle/particleEngine';

function hashM15(payload: unknown): string {
  const s = JSON.stringify(payload);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `m15-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function interpCrossing(pts: M15CurvePoint[], targetPct: number): number | null {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a.dissolvedPct < targetPct && b.dissolvedPct >= targetPct) {
      const f = (targetPct - a.dissolvedPct) / Math.max(1e-6, b.dissolvedPct - a.dissolvedPct);
      return Number((a.timeMin + f * (b.timeMin - a.timeMin)).toFixed(1));
    }
  }
  return null;
}

/**
 * Coupled 2-stage Disintegration -> Noyes–Whitney Dissolution Bridge simulator.
 * Stage 1: Tablet rupture & particle liberation governed by Module 14 DT & coating lag.
 * Stage 2: Surface-area-driven Noyes–Whitney dissolution governed by M13 D50/SSA,
 *          solubility, medium volume, and sink-limit saturation ceiling.
 */
export function runM15BridgeSimulation(params: M15BridgeParams): M15BridgeResult {
  const dtMin = Math.max(0.1, (Number.isFinite(params.disintegrationTimeSec) ? params.disintegrationTimeSec : 180) / 60);
  const lagMin = Math.max(0, Number.isFinite(params.coatingLagMin) ? params.coatingLagMin : 0);
  const d50Um = Math.max(0.05, Number.isFinite(params.particleD50Um) ? params.particleD50Um : 45);
  const doseMg = Math.max(0.1, Number.isFinite(params.doseMg) ? params.doseMg : 100);
  const cs = Math.max(1e-4, Number.isFinite(params.solubilityMgMl) ? params.solubilityMgMl : 0.4);
  const volMl = Math.max(10, Number.isFinite(params.mediumVolumeMl) ? params.mediumVolumeMl : 900);
  const diffScale = Math.max(0.1, Math.min(5, Number.isFinite(params.diffusivityScale) ? params.diffusivityScale : 1.0));
  const durMin = Math.max(15, Math.min(360, Number.isFinite(params.durationMin) ? params.durationMin : 120));

  const sinkRatio = Number(((cs * volMl) / doseMg).toFixed(2));
  const sinkPass = sinkRatio >= 3;
  const maxTheoreticalPct = Math.min(100, sinkRatio * 100);

  // Effective Noyes-Whitney rate constant (min^-1) scaling inversely with particle diameter
  const sizeBoost = Math.pow(45 / d50Um, 0.55);
  const kDiss = Math.max(0.004, Math.min(0.45, 0.045 * sizeBoost * diffScale * Math.pow(Math.max(0.2, Math.min(3, sinkRatio)), 0.25)));

  const steps = 48;
  const stepMin = durMin / steps;
  const points: M15CurvePoint[] = [];

  let dissolvedMg = 0;
  let prevLib = 0;
  const maxConc = cs;

  for (let i = 0; i <= steps; i++) {
    const timeMin = Number((i * stepMin).toFixed(1));
    // Stage 1: Weibull-like tablet breakup centered on disintegration time
    const tEff = Math.max(0, timeMin - lagMin);
    const liberatedFrac = tEff <= 0 ? 0 : 1 - Math.exp(-Math.pow(tEff / Math.max(0.5, dtMin * 0.72), 1.8));
    const liberatedPct = Number((liberatedFrac * 100).toFixed(2));

    // Stage 2: Noyes-Whitney step bounded by liberated mass AND solubility ceiling
    if (i > 0) {
      const cNow = dissolvedMg / volMl;
      const availableMg = Math.max(0, doseMg * liberatedFrac - dissolvedMg);
      const drivingForce = Math.max(0, (maxConc - cNow) / maxConc);
      const dM = availableMg * (1 - Math.exp(-kDiss * stepMin * (0.4 + 0.6 * drivingForce)));
      dissolvedMg = Math.min(doseMg * (maxTheoreticalPct / 100), dissolvedMg + dM);
      prevLib = liberatedFrac;
    }

    const dissolvedPct = Number(Math.min(100, (dissolvedMg / doseMg) * 100).toFixed(2));
    points.push({
      timeMin,
      liberatedPct,
      dissolvedPct,
      concentrationMgMl: Number((dissolvedMg / volMl).toFixed(5)),
    });
  }
  void prevLib;

  // Dissolution Efficiency (DE% = AUC / (100 * T_end))
  let auc = 0;
  for (let i = 1; i < points.length; i++) {
    auc += 0.5 * (points[i - 1].dissolvedPct + points[i].dissolvedPct) * (points[i].timeMin - points[i - 1].timeMin);
  }
  const dePct = Number((auc / Math.max(1, durMin)).toFixed(1));

  // MDT = ∫ (Q_max - Q(t)) dt / Q_max
  const qMax = Math.max(1e-3, points[points.length - 1].dissolvedPct);
  let mdtArea = 0;
  for (let i = 1; i < points.length; i++) {
    const u0 = qMax - points[i - 1].dissolvedPct;
    const u1 = qMax - points[i].dissolvedPct;
    mdtArea += 0.5 * (u0 + u1) * (points[i].timeMin - points[i - 1].timeMin);
  }
  const mdtMin = Number((mdtArea / qMax).toFixed(1));

  const valueAt = (targetMin: number) => {
    const hit = points.find((p) => p.timeMin >= targetMin);
    return hit ? hit.dissolvedPct : points[points.length - 1].dissolvedPct;
  };

  const activeGates: M15Gate[] = ['SIMULATED', sinkPass ? 'SINK_VERIFIED' : 'SINK_LIMITED'];
  if (params.coupledFromM14) activeGates.push('COUPLED_M14');
  if (params.coupledFromM13) activeGates.push('COUPLED_M13');

  const t50Min = interpCrossing(points, 50);
  const t80Min = interpCrossing(points, 80);
  const maxDissolvedPct = points[points.length - 1].dissolvedPct;

  return {
    provenanceHash: hashM15(params),
    activeGates,
    points,
    sinkRatio,
    sinkPass,
    t50Min,
    t80Min,
    q30Pct: Number(valueAt(30).toFixed(1)),
    q60Pct: Number(valueAt(60).toFixed(1)),
    dePct,
    mdtMin,
    maxDissolvedPct,
    summary: `Sink Ratio ${sinkRatio}× (${sinkPass ? 'PASS ≥3×' : 'LIMITED <3×'}) · T50=${t50Min ?? '—'} min · T80=${t80Min ?? '—'} min · DE=${dePct}% · MDT=${mdtMin} min.`,
  };
}

/** Pull live parameters from Module 14 (DisintegRx), Module 13 (Particle), and Module 5 (Solubility). */
export function pullM15ParamsFromUpstream(ledger: ExperimentLedger): M15BridgeParams {
  let dtSec = 275;
  let d50Um = 45;
  let coatLagMin = 0;
  let coupledM14 = false;
  let coupledM13 = false;
  let ssaM2g = 0.15;

  if (ledger.module14_assessment) {
    const m14Res = calculateDisintegrationMetrics(ledger.module14_assessment.formulation, {
      actualDT: ledger.module14_assessment.actualDT,
      assayConfirmed: ledger.module14_assessment.assayConfirmed,
    });
    dtSec = m14Res.predictedDT;
    d50Um = ledger.module14_assessment.formulation.particleSize || 45;
    coatLagMin =
      ledger.module14_assessment.formulation.dosageForm === 'enteric-coated'
        ? Math.round((ledger.module14_assessment.formulation.coatingThickness || 50) * 0.12)
        : 0;
    coupledM14 = true;
  }

  if (ledger.module13_assessment) {
    const m13Res = runModule13Pipeline(ledger.module13_assessment, 'MAIN');
    ssaM2g = m13Res.couplings.ssaM2g;
    if (!coupledM14 && m13Res.pbmMetricsVol.d50Nm > 0) d50Um = Number((m13Res.pbmMetricsVol.d50Nm / 1000).toFixed(2));
    coupledM13 = true;
  }

  return {
    disintegrationTimeSec: dtSec,
    coatingLagMin: coatLagMin,
    particleD50Um: d50Um,
    ssaM2g,
    doseMg: ledger.m14?.doseMg || 100,
    solubilityMgMl: ledger.m16?.solubilityMgMl || 0.45,
    mediumVolumeMl: ledger.m14?.mediumVolumeMl || 900,
    diffusivityScale: 1.0,
    releaseExponentN: 0.6,
    durationMin: 120,
    coupledFromM14: coupledM14,
    coupledFromM13: coupledM13,
  };
}

export function createInitialModule15Assessment(ledger: ExperimentLedger): Module15Assessment {
  return {
    version: 1,
    sampleName: ledger.molecule_name?.trim() || 'Curcumin',
    params: pullM15ParamsFromUpstream(ledger),
    updatedAt: new Date().toISOString(),
  };
}
