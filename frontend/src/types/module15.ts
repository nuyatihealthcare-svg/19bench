export type M15Gate = 'SIMULATED' | 'COUPLED_M14' | 'COUPLED_M13' | 'SINK_VERIFIED' | 'SINK_LIMITED';

export interface M15BridgeParams {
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
  sinkRatio: number;      // (Cs * V) / Dose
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

export interface Module15Assessment {
  version: number;
  sampleName: string;
  params: M15BridgeParams;
  updatedAt: string;
}
