export type UvVisSection = 'predictive' | 'calibration' | 'guide';

export type UvVisConcUnit = 'ug/mL' | 'mg/mL' | 'uM' | 'mM';

export type UvVisCalUnit = 'ug/mL' | 'mg/mL';

export type UvVisInputMode = 'name' | 'smiles' | 'm2';

export type UvVisProvenanceSource =
  | 'reference'
  | 'pubchem_heuristic'
  | 'novel_smiles_local'
  | 'm2_ligand';

export interface UvVisSolventSpec {
  id: string;
  label: string;
  uvCutoffNm: number;
  polarityIndex: number;
  shiftNm: number;
  note: string;
}

export interface UvVisPredictiveInput {
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  solventId: string;
  ph: number;
  concentration: number;
  concUnit: UvVisConcUnit;
  pathlengthCm: number;
  inputMode?: UvVisInputMode;
  provenanceSource?: UvVisProvenanceSource;
  molecularFormula?: string;
}

export interface UvVisPredictiveResult {
  tag: 'ESTIMATED / SIMULATED';
  method: 'REFERENCE_LOOKUP' | 'CHROMOPHORE_HEURISTIC';
  matchedReference?: string;
  chromophoreSummary: string;
  estimatedLambdaMaxNm: number;
  secondaryPeaksNm: number[];
  estimatedEpsilon: number;
  estimatedA1Pct1Cm: number;
  molarConcM: number;
  estimatedAbsorbance: number;
  beerLambertWindow: 'LOW_SIGNAL' | 'OPTIMAL' | 'ACCEPTABLE' | 'SATURATED';
  windowNote: string;
  solventCutoffNm: number;
  solventCutoffRisk: boolean;
  phShiftNm: number;
  warnings: string[];
  spectrum: Array<{ nm: number; absorbance: number }>;
  confidenceNote: string;
}

export interface UvVisStdPoint {
  id: string;
  conc: number;
  absorbance: number;
}

export interface UvVisCalibrationInput {
  sampleLabel: string;
  measuredAbsorbance: number;
  blankAbsorbance: number;
  pathlengthCm: number;
  dilutionFactor: number;
  mw: number;
  wavelengthNm: number;
  concUnit: UvVisCalUnit;
  standards: UvVisStdPoint[];
}

export interface UvVisCalibrationResult {
  tag: 'CALIBRATED';
  netAbsorbance: number;
  slope: number;
  intercept: number;
  r2: number;
  adjR2: number;
  seY: number;
  lod: number;
  loq: number;
  trueEpsilon: number;
  trueA1Pct1Cm: number;
  rawConc: number;
  dfAdjustedConc: number;
  inCalibratedRange: boolean;
  rangeNote: string;
  linearityStatus: 'PASS_ICH_Q2' | 'ACCEPTABLE' | 'FAIL';
  linearityNote: string;
  residuals: Array<{
    id: string;
    conc: number;
    rawAbs: number;
    netAbs: number;
    predicted: number;
    residual: number;
    zResidual: number;
  }>;
  warnings: string[];
}

export interface Module9Assessment {
  version: number;
  activeSection: UvVisSection;
  predictive: UvVisPredictiveInput;
  calibration: UvVisCalibrationInput;
  updatedAt: string;
}
