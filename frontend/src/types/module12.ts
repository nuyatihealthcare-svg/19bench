export type DscSection = 'predictive' | 'csv' | 'image' | 'guide';

export type DscInputMode = 'name' | 'smiles' | 'm2';

/** DSC heat-flow convention: endothermic peaks pointing down (USP/TA default) or up (PerkinElmer style). */
export type DscConvention = 'endo_down' | 'endo_up';

export type DscEventType = 'Tg' | 'Tc' | 'Tm' | 'Td' | 'Desolvation' | 'Polymorph';

export interface DscPoint {
  tempC: number;    // Temperature in °C (25 -> 350)
  heatFlow: number; // Normalized Heat Flow (mW/mg or W/g)
}

export interface DscThermalEvent {
  id: string;
  eventType: DscEventType;
  onsetC: number;       // Extrapolated onset temperature (°C)
  peakC: number;        // Peak extremum temperature (°C)
  endsetC: number;      // Endset temperature (°C)
  enthalpyJg: number;   // Enthalpy ΔH (J/g); positive for endotherm, negative for exotherm (sign displayed per convention)
  amplitude: number;    // Peak height (mW/mg)
  widthC: number;       // Thermal width / FWHM (°C)
  behavior: string;     // Physical interpretation at this temperature
  color: string;
  sourceComponent?: string;
  weightFractionPct?: number;
}

export interface DscMixtureComponent {
  id: string;
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  ratio: number; // mass or part ratio (normalized to weight fraction)
  color: string;
  enabled: boolean;
}

export interface DscComponentCurve {
  id: string;
  sampleName: string;
  color: string;
  weightPct: number;
  method: 'REFERENCE_ANCHOR' | 'SMILES_THERMAL_HEURISTIC';
  curve: DscPoint[];
}

export interface DscInteractionAlert {
  avgTempC: number;
  components: string[];
  eventTypes: string[];
  severity: 'WATCH' | 'CAUTION' | 'INCOMPATIBLE';
  note: string;
}

export interface DscPredictiveInput {
  sampleName: string;
  canonicalSmiles: string;
  mw: number;
  molecularFormula?: string;
  inputMode?: DscInputMode;
  convention: DscConvention;
  tStartC: number;
  tEndC: number;
  heatingRateCMin: number; // typical 5, 10, 20 °C/min
  sampleMassMg: number;
  components?: DscMixtureComponent[];
  showComponentOverlays?: boolean;
}

export interface DscPredictiveResult {
  tag: 'ESTIMATED / SIMULATED';
  method: 'REFERENCE_ANCHOR' | 'SMILES_THERMAL_HEURISTIC' | 'MIXTURE_SUPERPOSITION';
  matchedReference?: string;
  isMixture: boolean;
  events: DscThermalEvent[];
  curve: DscPoint[];
  componentCurves: DscComponentCurve[];
  interactionAlerts: DscInteractionAlert[];
  predictedTgMixC?: number;
  meltDepressionC?: number;
  uncertaintyNote: string;
  summary: string;
}

export interface DscDetectedEvent {
  id: string;
  eventType: 'Endotherm' | 'Exotherm' | 'Tg-step';
  onsetC: number;
  peakC: number;
  endsetC: number;
  heatFlowPeak: number;
  prominence: number;
  enthalpyJg: number;
  behavior: string;
  color: string;
}

export interface DscMatchResult {
  verdict: 'EXACT_MATCH' | 'STRONG_MATCH' | 'PARTIAL_MATCH' | 'LOW_MATCH' | 'NO_DATA';
  matchPct: number;
  matchedCount: number;
  expectedCount: number;
  matchedPairs: Array<{ predC: number; measC: number; deltaC: number; eventType: string }>;
  missingEvents: Array<{ predC: number; eventType: string }>;
  extraEvents: Array<{ measC: number; eventType: string }>;
  summary: string;
}

export interface DscLibraryHit {
  name: string;
  kind: 'API' | 'EXCIPIENT';
  hqi: number; // 0–1000 scaled Pearson r
  pearsonR: number;
  tier: 'EXACT' | 'STRONG' | 'MODERATE' | 'WEAK';
  primaryTmC?: number;
}

export interface DscPreprocessOptions {
  baselineCorrection: boolean;
  smooth: boolean;
  firstDerivative: boolean;
}

export interface DscSubtractionResult {
  subtractedId: string;
  subtractedName: string;
  scaleFactor: number;
  convention: DscConvention;
  curve: DscPoint[];
  residualEvents: DscDetectedEvent[];
  summary: string;
}

export interface DscImageConfig {
  fileName: string;
  dataUrl: string;
  xStartC: number;  // default 25
  xEndC: number;    // default 350
  yMin: number;     // default -5
  yMax: number;     // default 5
  curvePolarity: 'dark' | 'colored';
  sensitivity: number; // 1–10
}

export interface Module12Assessment {
  version: number;
  activeSection: DscSection;
  predictive: DscPredictiveInput;
  csvFileName: string;
  csvConvention: DscConvention;
  csvPoints: DscPoint[];
  minProminence: number;
  preprocess?: DscPreprocessOptions;
  imageConfig?: DscImageConfig;
  imagePoints: DscPoint[];
  updatedAt: string;
}
