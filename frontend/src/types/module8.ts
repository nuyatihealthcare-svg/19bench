export type NanoCarrierType =
  | 'SLN'
  | 'NLC'
  | 'LIPOSOME'
  | 'NIOSOME'
  | 'PLGA_NP'
  | 'NANOEMULSION'
  | 'LNP'
  | 'MICELLE'
  | 'NANOCRYSTAL';

export type NanoRoute =
  | 'ORAL'
  | 'IV_PARENTERAL'
  | 'OCULAR'
  | 'TOPICAL_TRANSDERMAL'
  | 'PULMONARY'
  | 'NASAL';

export type NanoDosingFrequency = 'SINGLE' | 'QD' | 'BID' | 'TID' | 'WEEKLY';
export type NanoReleaseGoal = 'IMMEDIATE' | 'SUSTAINED_12_24H' | 'PULSATILE' | 'SITE_TRIGGERED';
export type NanoTargetSite = 'SYSTEMIC' | 'BRAIN_BBB' | 'TUMOR' | 'LIVER_RES' | 'OCULAR' | 'SKIN' | 'LUNG';
export type NanoPatientGroup = 'ADULT' | 'PEDIATRIC' | 'GERIATRIC';
export type NanoDosageForm =
  | 'NANOSUSPENSION'
  | 'LYOPHILIZED_CAKE'
  | 'CAPSULE_TABLET'
  | 'GEL_CREAM'
  | 'EYE_DROPS'
  | 'INHALER';

export interface NanoApiProfile {
  name: string;
  smiles: string;
  sourceLabel: string;
  mw: number;
  logP: number;
  solubilityMgMl: number;
  doseMg: number;
  pKa?: number;
  meltingPointC: number;
  tHalfHr: number;
  permeabilityClass: 'HIGH' | 'LOW';
  route: NanoRoute;
  // Step 2 clinical & dosage design context
  dosingFrequency?: NanoDosingFrequency;
  releaseGoal?: NanoReleaseGoal;
  targetSite?: NanoTargetSite;
  patientGroup?: NanoPatientGroup;
  targetPh?: number;
  dosageForm?: NanoDosageForm;
  // Toggles for biological / PK / solid-state / CMC / safety gap flags
  effluxSubstrate: boolean;
  firstPassHigh: boolean;
  bbbOrTissueBarrier: boolean;
  intracellularTarget: boolean;
  chemicalLabile: boolean;
  cmaxToxicity: boolean;
  eprOrActiveTarget: boolean;
  resUptakeDesired: boolean;
  foodEffectHigh: boolean;
  polymorphRisk: boolean;
  excipientIncompat: boolean;
  coDeliveryNeeded: boolean;
  lowDosePotency: boolean;
  sterileRequired: boolean;
}

export interface GapDomainScore {
  id: string;
  domain: string;
  weight: number;
  score: number; // 0..100 need/severity
  status: 'CRITICAL' | 'ELEVATED' | 'LOW';
  drivers: string[];
}

export interface SimplerBenchmarkItem {
  option: string;
  fitScore: number; // 0..100
  pros: string;
  limitation: string;
  verdict: 'TRY FIRST' | 'INSUFFICIENT' | 'ALTERNATIVE';
}

export interface StopGateResult {
  biologicalNeedPass: boolean;
  feasibilityPass: boolean;
  simplerFirstPass: boolean;
  overallVerdict: 'NANO_RECOMMENDED' | 'CONDITIONAL_NANO' | 'SIMPLER_FORM_FIRST';
  summary: string;
}

export interface GapAnalysisReport {
  doRatio: number;
  bcsClass: 'I' | 'II' | 'III' | 'IV';
  weightedScore: number;
  domains: GapDomainScore[];
  simplerBenchmarks: SimplerBenchmarkItem[];
  stopGates: StopGateResult;
  topProblems: string[];
}

export interface CarrierRecommendation {
  carrier: NanoCarrierType;
  label: string;
  score: number;
  rationale: string;
  targetSizeNm: number;
  targetPdi: number;
  targetZetaMv: number;
  expectedEePct: number;
  expectedDlPct: number;
  primaryMethod: string;
  processSteps: string[];
  defaultExcipients: NanoExcipient[];
  pitfallWarnings: string[];
}

export interface NanoExcipient {
  id: string;
  name: string;
  role: 'CORE_LIPID' | 'LIQUID_LIPID' | 'POLYMER' | 'SURFACTANT' | 'CO_SURFACTANT' | 'SOLVENT' | 'CRYOPROTECTANT' | 'BUFFER' | 'TARGETING_LIGAND' | 'STEALTH_PEG';
  massMg: number;
  hlb?: number;
  notes?: string;
}

export interface NanoFormulationVariant {
  id: string; // N1, N2, N3...
  label: string;
  carrier: NanoCarrierType;
  route: NanoRoute;
  apiMassMg: number;
  aqueousVolumeMl: number;
  overagePct: number;
  processLossPct: number;
  scaleFactor: number;
  excipients: NanoExcipient[];
  pegylated: boolean;
  targeted: boolean;
  // Predicted / simulated CQA metrics
  predictedSizeNm: number;
  predictedPdi: number;
  predictedZetaMv: number;
  predictedEePct: number;
  predictedDlPct: number;
  predictedYieldPct: number;
  blendHlb: number;
  lipidToDrug: number;
  solidsPct: number;
  riskScore: number; // 0..100 lower is better
  estCostIndex: 'LOW' | 'MODERATE' | 'HIGH';
  releaseProfile: Array<{ hr: number; pct: number }>;
  // Optional verified wet-lab overrides
  wetLabEePct?: number;
  wetLabSizeNm?: number;
  wetLabPdi?: number;
  wetLabZetaMv?: number;
}

export interface LiteratureRef {
  id: string;
  source: 'PubMed' | 'Europe PMC' | 'OpenAlex';
  title: string;
  authors: string;
  journal: string;
  year: string;
  url: string;
}

export interface Module8Assessment {
  api: NanoApiProfile;
  gapReport: GapAnalysisReport;
  recommendations: CarrierRecommendation[];
  variants: NanoFormulationVariant[];
  activeVariantId: string;
  lockedVariantId?: string;
  literature: LiteratureRef[];
  literatureQuery?: string;
  updatedAt: string;
}
