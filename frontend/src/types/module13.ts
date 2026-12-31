export type M13Section = 'overview' | 'pbm' | 'instruments' | 'morphology' | 'couplings';

export type M13Gate = 'SIMULATED' | 'IMAGE_VERIFIED' | 'CALIBRATED' | 'ASSAY_REQUIRED';

export type M13WeightBasis = 'number' | 'volume' | 'intensity';

export interface M13SpineMetrics {
  basis: M13WeightBasis;
  d10Nm: number;
  d50Nm: number;
  d90Nm: number;
  span: number;
  d32Nm: number; // Sauter mean diameter
  d43Nm: number; // De Brouckere mean diameter
  meanNm: number;
  sigmaNm: number;
  modeNm: number;
  zAvgNm: number;
  pdi: number;
  uniformity: number;
  totalWeight: number;
}

export interface M13PbmParams {
  initialMedianNm: number;
  initialSigmaG: number;      // geometric SD (>= 1.05)
  growthRateNmMin: number;    // nm/min
  shearRateSInv: number;      // s^-1
  aggregationAlpha: number;   // collision efficiency 0–1
  breakageRate: number;       // 0–0.2 min^-1
  durationMin: number;        // 1–1440 min
  particleDensityGcm3: number;
  fluidDensityGcm3: number;
  viscosityMpas: number;      // water @ 25 °C ≈ 0.89 mPa·s
  temperatureC: number;
  riParticle: number;         // e.g. 1.54 lipid/polymer
  riFluid: number;            // e.g. 1.333 water
  wavelengthNm: number;       // e.g. 633 nm He-Ne
}

export interface M13DlsInput {
  enabled: boolean;
  calibrated: boolean;
  zAvgNm: number;
  pdi: number;
  zetaMv: number;
  attenuator: number;         // 1–11
  tempC: number;
  sourceNote?: string;
}

export interface M13LdInput {
  enabled: boolean;
  calibrated: boolean;
  d10Um: number;
  d50Um: number;
  d90Um: number;
  obscurationPct: number;     // optimal 10–20%
  riParticle: number;
  sourceNote?: string;
}

export interface M13NtaInput {
  enabled: boolean;
  calibrated: boolean;
  meanNm: number;
  modeNm: number;
  concentrationPerMl: number; // particles/mL
  sourceNote?: string;
}

export interface M13MorphologyParticle {
  id: string;
  ecdNm: number;              // Equivalent circular diameter (nm)
  feretMaxNm: number;
  feretMinNm: number;
  aspectRatio: number;        // feretMax / feretMin
  circularity: number;        // 0–1
  solidity: number;           // 0–1
  isAggregate: boolean;
}

export interface M13MorphologySummary {
  gate: M13Gate;
  totalCount: number;
  primaryCount: number;
  aggregateCount: number;
  aggregatePct: number;
  meanEcdNm: number;
  stereology3dNm: number;     // (4/π) * meanEcdNm
  meanAspectRatio: number;
  meanCircularity: number;
  meanSolidity: number;
  primaryCurveNum: number[];  // normalized on canonical 128-bin log spine
  aggregateCurveNum: number[];
  combinedCurveNum: number[];
  metrics: M13SpineMetrics;
}

export interface M13PowderQcInput {
  bulkDensityGcm3: number;
  tapDensityGcm3: number;
  trueDensityGcm3: number;
  moisturePct: number;
  botanicalSieveMesh: string;
  assayConfirmed: boolean;
}

export interface M13PhysicochemicalCouplings {
  ssaM2g: number;             // 6 / (ρ · D[3,2])
  surfaceToVolumeInvM: number;// 6 / D[3,2]
  stokesD50UmS: number;
  stokesD90UmS: number;
  sedimentTime10cmHrD50: number;
  sedimentTime10cmHrD90: number;
  porosityPct: number;
  carrIndex: number;
  hausnerRatio: number;
  flowabilityGrade: 'Excellent' | 'Good' | 'Fair' | 'Passable' | 'Poor' | 'Very Poor' | 'Very, Very Poor';
  finesLt10UmPct: number;
  coarseGt500UmPct: number;
  nanoFractionLt100NmPct: number;
  submicronFractionLt1UmPct: number;
}

export interface M13ReconciliationItem {
  code: string;
  severity: 'OK' | 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  detail: string;
}

export interface M13RunResult {
  provenanceHash: string;
  executionTier: 'CACHE' | 'WORKER' | 'MAIN';
  computeMs: number;
  generatedAt: string;
  activeGates: M13Gate[];
  primaryGate: M13Gate;
  spineCentersNm: number[];
  pbmInitialVol: number[];
  pbmNumber: number[];
  pbmVolume: number[];
  pbmIntensity: number[];
  pbmMetricsNum: M13SpineMetrics;
  pbmMetricsVol: M13SpineMetrics;
  pbmMetricsInt: M13SpineMetrics;
  pbmMassRetentionPct: number;
  ldVolume?: number[];
  ldMetrics?: M13SpineMetrics;
  dlsIntensity?: number[];
  ntaNumber?: number[];
  uploadedCsvCurve?: number[];
  uploadedCsvMetrics?: M13SpineMetrics;
  morphology: M13MorphologySummary;
  couplings: M13PhysicochemicalCouplings;
  reconciliation: M13ReconciliationItem[];
  dlsVsLdRatio?: number;
  dlsVsTemRatio?: number;
  summary: string;
}

export interface Module13Assessment {
  version: number;
  activeSection: M13Section;
  sampleName: string;
  pbm: M13PbmParams;
  dls: M13DlsInput;
  ld: M13LdInput;
  nta: M13NtaInput;
  particles: M13MorphologyParticle[];
  imageName?: string;
  pixelScaleNmPerPx: number;
  imageVerified: boolean;
  uploadedCsvName?: string;
  uploadedCsvBasis?: M13WeightBasis;
  uploadedCsvPairs?: Array<{ sizeNm: number; weight: number }>;
  powderQc: M13PowderQcInput;
  lastHash?: string;
  updatedAt: string;
}
