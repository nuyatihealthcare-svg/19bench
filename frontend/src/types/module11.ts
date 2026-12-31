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
  sourceComponent?: string; // component name in a multi-sample mixture
  weightFractionPct?: number; // % w/w contribution in mixture
}

export interface FtirMixtureComponent {
  id: string;
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  ratio: number; // mass or part ratio (e.g., mg or parts), normalized to weight fraction
  color: string;
  enabled: boolean;
}

export interface FtirComponentSpectrum {
  id: string;
  sampleName: string;
  color: string;
  weightPct: number;
  method: 'REFERENCE_ANCHOR' | 'SMILES_VIBRATIONAL_HEURISTIC';
  spectrum: FtirPoint[];
}

export interface FtirOverlapAlert {
  avgWavenumber: number;
  components: string[];
  groups: string[];
  note: string;
}

export interface FtirPredictiveInput {
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  inputMode?: FtirInputMode;
  yMode: FtirYMode;
  /** Additional or full sample list for multi-component mixture FTIR simulation */
  components?: FtirMixtureComponent[];
  /** Overlay individual component dashed traces on the mixture spectrum */
  showComponentOverlays?: boolean;
}

export interface FtirPredictiveResult {
  tag: 'ESTIMATED / SIMULATED';
  method: 'REFERENCE_ANCHOR' | 'SMILES_VIBRATIONAL_HEURISTIC' | 'MIXTURE_SUPERPOSITION';
  matchedReference?: string;
  isMixture: boolean;
  bands: FtirBandPrediction[];
  spectrum: FtirPoint[];
  componentSpectra: FtirComponentSpectrum[];
  overlapAlerts: FtirOverlapAlert[];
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

export interface FtirLibraryHit {
  name: string;
  kind: 'API' | 'EXCIPIENT';
  hqi: number; // Hit Quality Index (0–1000, scaled Pearson r in Absorbance space)
  pearsonR: number;
  tier: 'EXACT' | 'STRONG' | 'MODERATE' | 'WEAK';
  bandCount: number;
}

export interface FtirPreprocessOptions {
  baselineCorrection: boolean;
  smooth: boolean;
  secondDerivative: boolean;
}

export interface FtirSubtractionResult {
  subtractedId: string;
  subtractedName: string;
  scaleFactor: number;
  yMode: FtirYMode;
  spectrum: FtirPoint[];
  residualPeaks: FtirDetectedPeak[];
  summary: string;
}

export interface Module11Assessment {
  version: number;
  activeSection: FtirSection;
  predictive: FtirPredictiveInput;
  csvFileName: string;
  csvYMode: FtirYMode;
  csvPoints: FtirPoint[];
  minProminence: number;
  preprocess?: FtirPreprocessOptions;
  imageConfig?: FtirImageConfig;
  imagePoints: FtirPoint[];
  updatedAt: string;
}
