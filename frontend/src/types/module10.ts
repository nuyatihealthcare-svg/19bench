export type NmrSection = 'predictive' | 'wetlab' | 'guide';

export type NmrNucleus = '1H' | '13C';

export type NmrInputMode = 'name' | 'smiles' | 'm2';

export interface NmrSolventSpec {
  id: string;
  label: string;
  formula: string;
  residual1H: Array<{ ppm: number; mult: string; note: string }>;
  h2o1H: number;
  residual13C: Array<{ ppm: number; mult: string; note: string }>;
  note: string;
}

export interface NmrPredictedPeak {
  nucleus: NmrNucleus;
  deltaPpm: number;
  relIntensity: number;
  multiplicity: string;
  protonCount?: number;
  assignment: string;
  region: string;
}

export interface NmrPredictiveInput {
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  solventId: string;
  nucleus: NmrNucleus;
  inputMode?: NmrInputMode;
}

export interface NmrPredictiveResult {
  tag: 'ESTIMATED / SIMULATED';
  method: 'REFERENCE_ANCHOR' | 'SMILES_HEURISTIC';
  matchedReference?: string;
  peaks1H: NmrPredictedPeak[];
  peaks13C: NmrPredictedPeak[];
  estimatedTotalH: number;
  estimatedTotalC: number;
  uncertaintyNote: string;
  warnings: string[];
}

export interface NmrMeasuredPeak {
  id: string;
  nucleus: NmrNucleus;
  deltaPpm: number;
  integration: number;
  jHz?: number;
  multiplicity?: string;
}

export interface NmrAssignedPeak extends NmrMeasuredPeak {
  flag: 'ANALYTE' | 'SOLVENT' | 'WATER' | 'GREASE' | 'TRACE_SOLVENT';
  probableAssignment: string;
  region: string;
  note: string;
}

export interface NmrQnmrInput {
  enabled: boolean;
  analyteLabel: string;
  analyteIntegral: number;
  analyteProtons: number;
  analyteMw: number;
  analyteMassMg: number;
  stdLabel: string;
  stdIntegral: number;
  stdProtons: number;
  stdMw: number;
  stdMassMg: number;
  stdPurityPct: number;
}

export interface NmrQnmrResult {
  valid: boolean;
  purityPct: number;
  uncertaintyPct?: number;
  mgAnalyteFound: number;
  molarRatio: number;
  status: 'PASS_ASSAY' | 'HIGH_RECOVERY' | 'LOW_PURITY' | 'INVALID_INPUT';
  interpretation: string;
  warnings: string[];
}

export interface Module10Assessment {
  version: number;
  activeSection: NmrSection;
  predictive: NmrPredictiveInput;
  wetlabSolventId: string;
  wetlabNucleus: NmrNucleus;
  fieldMhz?: 300 | 400 | 500 | 600;
  measuredPeaks: NmrMeasuredPeak[];
  qnmr: NmrQnmrInput;
  updatedAt: string;
}
