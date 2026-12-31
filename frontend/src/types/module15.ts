export type M15Gate = 'SIMULATED' | 'COUPLED_M14' | 'COUPLED_M13' | 'SINK_VERIFIED' | 'SINK_LIMITED';

export type M15MediumType =
  | '0.1N HCl (pH 1.2)'
  | 'Acetate Buffer (pH 4.5)'
  | 'FeSSIF (pH 5.0)'
  | 'FaSSIF (pH 6.5)'
  | 'Phosphate Buffer (pH 6.8)'
  | 'Water (pH 7.0)'
  | 'SIF (pH 7.4)';

export const M15_MEDIA_DEFAULTS: Record<M15MediumType, { ph: number; surfactantBoost: number }> = {
  '0.1N HCl (pH 1.2)': { ph: 1.2, surfactantBoost: 1.0 },
  'Acetate Buffer (pH 4.5)': { ph: 4.5, surfactantBoost: 1.0 },
  'FeSSIF (pH 5.0)': { ph: 5.0, surfactantBoost: 1.85 },
  'FaSSIF (pH 6.5)': { ph: 6.5, surfactantBoost: 1.45 },
  'Phosphate Buffer (pH 6.8)': { ph: 6.8, surfactantBoost: 1.0 },
  'Water (pH 7.0)': { ph: 7.0, surfactantBoost: 0.95 },
  'SIF (pH 7.4)': { ph: 7.4, surfactantBoost: 1.1 },
};

export interface M15BridgeParams {
  apiName?: string;
  canonicalSmiles?: string;
  mw?: number;
  mediumType?: M15MediumType;
  mediumPh?: number;
  disintegrationTimeSec: number; // Pulled live from Module 14
  coatingLagMin: number;         // Additional release lag (min)
  particleD50Um: number;         // Pulled live from M14 / M13
  ssaM2g: number;                // Pulled live from M13
  doseMg: number;
  solubilityMgMl: number;        // Pulled from M5 or editable
  mediumVolumeMl: number;
  diffusivityScale: number;      // 0.2–3.0 (rel. diffusion / agitation factor)
  releaseExponentN: number;      // 0.4–1.0 (shape / swelling factor)
  durationMin: number;           // 30–360 min
  coupledFromM14: boolean;
  coupledFromM13: boolean;
}

export interface M15CurvePoint {
  timeMin: number;
  liberatedPct: number;   // Stage 1: fraction of tablet disintegrated & wetted
  dissolvedPct: number;   // Stage 2: Noyes–Whitney dissolved %
  concentrationMgMl: number;
}

export interface M15BridgeResult {
  provenanceHash: string;
  activeGates: M15Gate[];
  points: M15CurvePoint[];
  effectiveSolubilityMgMl: number;
  sinkRatio: number;      // (Cs_eff * V) / Dose
  sinkPass: boolean;
  t50Min: number | null;
  t80Min: number | null;
  q30Pct: number;
  q60Pct: number;
  dePct: number;
  mdtMin: number;
  maxDissolvedPct: number;
  summary: string;
}

export interface M15Batch {
  batchId: string;        // DIS-1, DIS-2, ...
  apiName: string;
  mediumType: M15MediumType;
  mediumPh: number;
  dtSec: number;
  sinkRatio: number;
  t50Min: number | null;
  t80Min: number | null;
  dePct: number;
  mdtMin: number;
  color: string;
  provenanceHash: string;
  points: M15CurvePoint[];
  timestamp: number;
}

export interface Module15Assessment {
  version: number;
  sampleName: string;
  params: M15BridgeParams;
  batches?: M15Batch[];
  updatedAt: string;
}
