import type { ExperimentLedger } from '../../types/experiment';
import {
  M15_MEDIA_DEFAULTS,
  type M15BridgeParams,
  type M15BridgeResult,
  type M15CurvePoint,
  type M15Gate,
  type M15MediumType,
  type Module15Assessment,
} from '../../types/module15';
import { calculateDisintegrationMetrics } from '../m14-disintegrx/disintegrxEngine';
import { runModule13Pipeline } from '../m13-particle/particleEngine';

export const M15_BATCH_COLORS = ['#0284C7', '#EA580C', '#10B981', '#7C3AED', '#DC2626', '#0D9488', '#475569'];

function hashM15(payload: unknown): string {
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
  return `m15-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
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
 * Includes medium surfactant boost and mild pH-solubility shift.
 */
export function runM15BridgeSimulation(params: M15BridgeParams): M15BridgeResult {
  const dtMin = Math.max(0.1, (Number.isFinite(params.disintegrationTimeSec) ? params.disintegrationTimeSec : 180) / 60);
  const lagMin = Math.max(0, Number.isFinite(params.coatingLagMin) ? params.coatingLagMin : 0);
  const d50Um = Math.max(0.05, Number.isFinite(params.particleD50Um) ? params.particleD50Um : 45);
  const doseMg = Math.max(0.1, Number.isFinite(params.doseMg) ? params.doseMg : 100);
  const baseCs = Math.max(1e-4, Number.isFinite(params.solubilityMgMl) ? params.solubilityMgMl : 0.4);
  const volMl = Math.max(10, Number.isFinite(params.mediumVolumeMl) ? params.mediumVolumeMl : 900);
  const diffScale = Math.max(0.1, Math.min(5, Number.isFinite(params.diffusivityScale) ? params.diffusivityScale : 1.0));
  const durMin = Math.max(15, Math.min(360, Number.isFinite(params.durationMin) ? params.durationMin : 120));

  const medium: M15MediumType = params.mediumType && M15_MEDIA_DEFAULTS[params.mediumType] ? params.mediumType : 'Phosphate Buffer (pH 6.8)';
  const surfBoost = M15_MEDIA_DEFAULTS[medium].surfactantBoost;
  const pH = Number.isFinite(params.mediumPh) ? Math.max(1, Math.min(9, params.mediumPh!)) : M15_MEDIA_DEFAULTS[medium].ph;

  // Gentle Henderson–Hasselbalch shift around neutral pH 6.8 (clamped for safety, handles amphoteric)
  const smi = params.canonicalSmiles || '';
  const looksAcidic = /C\(=O\)O(?!\w)|O=C\(O\)/.test(smi);
  const looksBasic = /N(?!\(=O\)|#C)/.test(smi) && !/C\(=O\)N/.test(smi);
  let phFactor = 1.0;
  if (looksAcidic && looksBasic) {
    phFactor = Math.max(0.5, Math.min(2.5, Math.pow(10, Math.abs(pH - 6.0) * 0.12)));
  } else if (looksAcidic) {
    phFactor = Math.max(0.35, Math.min(3.5, Math.pow(10, (pH - 6.8) * 0.18)));
  } else if (looksBasic) {
    phFactor = Math.max(0.35, Math.min(3.5, Math.pow(10, (6.8 - pH) * 0.18)));
  }

  // Keep full-precision positive Cs for physics math so ultra-low solubility never rounds to 0 -> 0/0 NaN
  const csEffRaw = Math.max(1e-6, baseCs * surfBoost * phFactor);
  const effectiveSolubilityMgMl = Number(csEffRaw.toFixed(6));
  const sinkRatio = Number(((csEffRaw * volMl) / doseMg).toFixed(2));
  const sinkPass = sinkRatio >= 3;
  const maxTheoreticalPct = Math.min(100, sinkRatio * 100);

  const sizeBoost = Math.pow(45 / d50Um, 0.55);
  const kDiss = Math.max(0.004, Math.min(0.45, 0.045 * sizeBoost * diffScale * Math.pow(Math.max(0.2, Math.min(3, sinkRatio)), 0.25)));

  const steps = 48;
  const stepMin = durMin / steps;
  const points: M15CurvePoint[] = [];

  let dissolvedMg = 0;
  for (let i = 0; i <= steps; i++) {
    const timeMin = Number((i * stepMin).toFixed(1));
    const tEff = Math.max(0, timeMin - lagMin);
    const liberatedFrac = tEff <= 0 ? 0 : 1 - Math.exp(-Math.pow(tEff / Math.max(0.5, dtMin * 0.72), 1.8));
    const liberatedPct = Number((liberatedFrac * 100).toFixed(2));

    if (i > 0) {
      const cNow = dissolvedMg / volMl;
      const availableMg = Math.max(0, doseMg * liberatedFrac - dissolvedMg);
      const drivingForce = Math.max(0, (csEffRaw - cNow) / Math.max(1e-9, csEffRaw));
      const dM = availableMg * (1 - Math.exp(-kDiss * stepMin * (0.4 + 0.6 * drivingForce)));
      dissolvedMg = Math.min(doseMg * (maxTheoreticalPct / 100), dissolvedMg + dM);
    }

    const dissolvedPct = Number(Math.min(100, (dissolvedMg / doseMg) * 100).toFixed(2));
    points.push({
      timeMin,
      liberatedPct,
      dissolvedPct,
      concentrationMgMl: Number((dissolvedMg / volMl).toFixed(5)),
    });
  }

  let auc = 0;
  for (let i = 1; i < points.length; i++) {
    auc += 0.5 * (points[i - 1].dissolvedPct + points[i].dissolvedPct) * (points[i].timeMin - points[i - 1].timeMin);
  }
  const dePct = Number((auc / Math.max(1, durMin)).toFixed(1));

  const qMax = Math.max(1e-3, points[points.length - 1].dissolvedPct);
  let mdtArea = 0;
  for (let i = 1; i < points.length; i++) {
    mdtArea += 0.5 * ((qMax - points[i - 1].dissolvedPct) + (qMax - points[i].dissolvedPct)) * (points[i].timeMin - points[i - 1].timeMin);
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

  const ionizationClass =
    looksAcidic && looksBasic ? 'amphoteric' : looksAcidic ? 'acidic' : looksBasic ? 'basic' : 'neutral';

  return {
    provenanceHash: hashM15({ ...params, medium, pH }),
    activeGates,
    points,
    effectiveSolubilityMgMl,
    sinkRatio,
    sinkPass,
    t50Min,
    t80Min,
    q30Pct: Number(valueAt(30).toFixed(1)),
    q60Pct: Number(valueAt(60).toFixed(1)),
    dePct,
    mdtMin,
    maxDissolvedPct,
    summary: `Cs,eff=${effectiveSolubilityMgMl} mg/mL (pH ${pH.toFixed(1)}, heuristic ${ionizationClass}) · Sink ${sinkRatio}× (${sinkPass ? 'PASS' : 'LIMITED'}) · T50=${t50Min ?? '—'} min · T80=${t80Min ?? '—'} min · DE=${dePct}%.`,
  };
}

export function pullM15ParamsFromUpstream(ledger: ExperimentLedger): M15BridgeParams {
  let dtSec = 275;
  let d50Um = 45;
  let coatLagMin = 0;
  let coupledM14 = false;
  let coupledM13 = false;
  let ssaM2g = 0.15;
  let apiName = ledger.molecule_name?.trim() || 'Curcumin';
  let canonicalSmiles = ledger.m2?.smiles?.trim() || '';

  if (ledger.module14_assessment) {
    const m14Res = calculateDisintegrationMetrics(ledger.module14_assessment.formulation, {
      actualDT: ledger.module14_assessment.actualDT,
      assayConfirmed: ledger.module14_assessment.assayConfirmed,
    });
    const apiEntry = ledger.module14_assessment.formulation.ingredients.find((i) => i.role === 'api' || i.ingredientId.startsWith('api_'));
    if (apiEntry?.customName) apiName = apiEntry.customName;
    if (apiEntry?.smiles) canonicalSmiles = apiEntry.smiles;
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
    apiName,
    canonicalSmiles,
    mediumType: 'Phosphate Buffer (pH 6.8)',
    mediumPh: 6.8,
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
    batches: [],
    updatedAt: new Date().toISOString(),
  };
}
