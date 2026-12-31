export type M16Section = 'profile' | 'kinetics' | 'guide';

export type M16ModelKey =
  | 'zero_order'
  | 'first_order'
  | 'higuchi'
  | 'korsmeyer_peppas'
  | 'hixson_crowell'
  | 'weibull';

export type M16Gate = 'EXPERIMENTAL' | 'COUPLED_M15' | 'SIMILAR_F2' | 'NON_SIMILAR' | 'SINK_VERIFIED' | 'SINK_LIMITED';

export interface M16Timepoint {
  timeMin: number;
  testRawPct: number;
  refPct: number;
}

export interface M16CorrectedPoint {
  timeMin: number;
  testRawPct: number;
  testCorrPct: number;
  refPct: number;
  absDiffPct: number;
}

export interface M16ModelFit {
  key: M16ModelKey;
  name: string;
  equation: string;
  r2: number;
  adjR2: number;
  rmse: number;
  aic: number;
  paramLabel: string;
  mechanism: string;
  nPoints: number;
  predicted: Array<{ timeMin: number; pct: number }>;
  residuals: Array<{ timeMin: number; res: number }>;
  note?: string;
}

export interface M16Result {
  provenanceHash: string;
  activeGates: M16Gate[];
  corrected: M16CorrectedPoint[];
  f1: number;
  f2: number;
  f2PointCount: number;
  f2Truncated85: boolean;
  similarityVerdict: 'SIMILAR' | 'NOT_SIMILAR' | 'INSUFFICIENT_DATA';
  deTestPct: number;
  deRefPct: number;
  mdtTestMin: number;
  t50Min: number | null;
  t80Min: number | null;
  t90Min: number | null;
  sinkRatio: number;
  sinkPass: boolean;
  models: M16ModelFit[];
  bestModel: M16ModelFit | null;
  summary: string;
}

export interface Module16Assessment {
  version: number;
  activeSection: M16Section;
  sampleName: string;
  doseMg: number;
  solubilityMgMl: number;
  mediumVolumeMl: number;
  sampleVolumeMl: number;
  applyVolumeCorrection: boolean;
  enforceFda85Rule: boolean;
  coupledFromM15: boolean;
  selectedModel: M16ModelKey;
  timepoints: M16Timepoint[];
  updatedAt: string;
}
