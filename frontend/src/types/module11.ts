export type FtirSection = 'predictive' | 'csv' | 'image' | 'guide';

export type FtirInputMode = 'name' | 'smiles' | 'm2';

export type FtirYMode = 'transmittance' | 'absorbance';

export interface FtirPoint {
  wn: number; // wavenumber in cm^-1 (4000 -> 400)
  y: number;  // %T (0-100) or Absorbance (AU)
}

export interface FtirBandPrediction {
  id: string;
  wavenumber: number;     // cm^-1
  rangeLabel: string;     // e.g., "3550–3200"
  group: string;          // e.g., "Phenolic O–H"
  vibrationType: string;  // e.g., "O–H stretch (H-bonded)"
  intensity: 'vs' | 's' | 'm' | 'w' | 'br';
  depthPct: number;       // transmittance dip amplitude (5-75)
  widthCm: number;        // Lorentzian FWHM (cm^-1)
  behavior: string;       // detailed physical description at this wavenumber
  color: string;          // highlight color on SVG graph
}

export interface FtirPredictiveInput {
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  inputMode?: FtirInputMode;
  yMode: FtirYMode;
}

export interface FtirPredictiveResult {
  tag: 'ESTIMATED / SIMULATED';
  method: 'REFERENCE_ANCHOR' | 'SMILES_VIBRATIONAL_HEURISTIC';
  matchedReference?: string;
  bands: FtirBandPrediction[];
  spectrum: FtirPoint[];
  uncertaintyNote: string;
  summary: string;
}

export interface FtirDetectedPeak {
  id: string;
  wavenumber: number;
  value: number;          // %T or AU
  prominence: number;
  intensityLabel: 'vs' | 's' | 'm' | 'w';
  matchedGroup: string;
  vibrationType: string;
  behavior: string;
  region: 'Functional Group' | 'Double Bond' | 'Fingerprint';
  color: string;
}

export interface FtirMatchResult {
  verdict: 'EXACT_MATCH' | 'STRONG_MATCH' | 'PARTIAL_MATCH' | 'LOW_MATCH' | 'NO_DATA';
  matchPct: number;
  matchedCount: number;
  expectedCount: number;
  matchedPairs: Array<{ predWn: number; measWn: number; deltaWn: number; group: string }>;
  missingBands: Array<{ predWn: number; group: string }>;
  extraPeaks: Array<{ measWn: number; group: string }>;
  summary: string;
}

export interface FtirImageConfig {
  fileName: string;
  dataUrl: string;
  xStartWn: number; // default 4000
  xEndWn: number;   // default 400
  yMin: number;     // default 0
  yMax: number;     // default 100
  curvePolarity: 'dark' | 'colored';
  sensitivity: number; // 1–10
}

export interface Module11Assessment {
  version: number;
  activeSection: FtirSection;
  predictive: FtirPredictiveInput;
  csvFileName: string;
  csvYMode: FtirYMode;
  csvPoints: FtirPoint[];
  minProminence: number;
  imageConfig?: FtirImageConfig;
  imagePoints: FtirPoint[];
  updatedAt: string;
}
