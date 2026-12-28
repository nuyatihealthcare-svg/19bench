export type SolubilityMethod =
  | 'SHAKE_FLASK'
  | 'UV_SPECTRO'
  | 'HPLC_EQUILIBRIUM'
  | 'TURBIDIMETRIC'
  | 'POTENTIOMETRIC'
  | 'MICRO_DISSOLUTION'
  | 'NANO_DIALYSIS'
  | 'CUSTOM';

export type SampleCategory = 'API' | 'EXCIPIENT' | 'NANO_FORMULA';
export type PhysicalState = 'SOLID' | 'SEMISOLID' | 'LIQUID';
export type AmountUnit = 'g' | 'mg' | 'ug' | 'mL' | 'uL';
export type IonizableType = 'NEUTRAL' | 'WEAK_ACID' | 'WEAK_BASE' | 'AMPHOLYTE';
export type CalibrationMode = 'CURVE_OLS' | 'MOLAR_EPS' | 'SPECIFIC_A1PCT';

export type UspSolubilityClass =
  | 'Very soluble'
  | 'Freely soluble'
  | 'Soluble'
  | 'Sparingly soluble'
  | 'Slightly soluble'
  | 'Very slightly soluble'
  | 'Practically insoluble';

export interface SolventPreset {
  id: string;
  name: string;
  category: 'Aqueous Buffer' | 'Water' | 'Co-solvent' | 'Surfactant Media' | 'Lipid / Oil' | 'Custom';
  ph: number;
  sigmaCosolvent: number; // Yalkowsky solubilization power (σ)
  dielectric: number;
  densityGml: number;
  isBuffer: boolean;
}

export interface SolventSelection {
  id: string;
  name: string;
  category: SolventPreset['category'];
  ph: number;
  volumeMl: number;
  sigmaCosolvent: number;
  dielectric: number;
  densityGml: number;
  isBuffer: boolean;
}

export interface SimulatorInputs {
  method: SolubilityMethod;
  sampleCategory: SampleCategory;
  sampleName: string;
  smiles: string;
  physicalState: PhysicalState;
  sampleAmount: number;
  sampleAmountUnit: AmountUnit;
  mw: number;
  logP: number;
  meltingPointC: number;
  pka1: number;
  pka2: number;
  ionizableType: IonizableType;
  tempC: number;
  pressureAtm: number;
  contactTimeH: number;
  doseMg: number;
  porosityPct: number;
  densityGcm3: number;
  enthalpyKjMol: number;
  nanoParticleSizeNm: number;
  carrierName: string;
  solvents: SolventSelection[];
}

export interface SimulatedSolventResult {
  solventId: string;
  name: string;
  category: string;
  ph: number;
  tempC: number;
  volumeMl: number;
  predMgMl: number;
  predUgMl: number;
  predMM: number;
  pctWv: number;
  ppm: number;
  enhancementVsWater: number;
  uspClass: UspSolubilityClass;
  doseNumberDo: number;
  sinkVolumeMl: number;
  pctSaturation: number;
  sinkOk: boolean;
  provenance: 'ESTIMATED' | 'LITERATURE' | 'WET_LAB_REQUIRED';
}

export interface PhCurvePoint {
  ph: number;
  mgMl: number;
  ugMl: number;
  mM: number;
  doseNumberDo: number;
}

export interface StandardPoint {
  id: string;
  concMgMl: number;
  abs: number;
}

export interface WetLabSampleRow {
  id: string;
  solventName: string;
  phInitial: number;
  phFinal: number;
  tempC: number;
  solventVolMl: number;
  soluteAmount: number;
  soluteUnit: AmountUnit;
  rawAbs: number;
  blankAbs: number;
  dilutionFactor: number;
  measuredMgMl: number;
  satMgMl: number;
  satUgMl: number;
  satMM: number;
  pctWv: number;
  ppm: number;
  uspClass: UspSolubilityClass;
  outsideLinearRange: boolean;
  simMgMl?: number;
  errorPct?: number;
}

export interface WetLabProtocol {
  method: SolubilityMethod;
  rawDescription: string;
  calibrationMode: CalibrationMode;
  wavelengthNm: number;
  pathLengthCm: number;
  molarAbsorptivity: number; // L mol-1 cm-1
  specificA1Pct: number; // A(1%, 1 cm)
  equilibrationTimeH: number;
  shakingRpm: number;
  tempC: number;
  separation: string;
  filterUm: number;
  defaultBlankAbs: number;
  defaultDilutionFactor: number;
  standards: StandardPoint[];
}

export interface OlsFitSummary {
  n: number;
  slope: number;
  intercept: number;
  r2: number;
  adjR2: number;
  seY: number;
  lod: number;
  loq: number;
  ichQ2Pass: boolean;
}

export interface LiteratureSolubilityHit {
  source: 'EUROPE_PMC' | 'PUBCHEM';
  title: string;
  year: string;
  snippet: string;
  extractedMgMl?: string;
}

export interface Module5Assessment {
  assessment_id: string;
  timestamp: string;
  linked_mol_id: string;
  sim_inputs: SimulatorInputs;
  intrinsic_aqueous_mg_ml: number;
  bcs_solubility_class: 'HIGH (Do ≤ 1)' | 'LOW (Do > 1)';
  bcs_worst_do: number;
  nano_boost_factor: number;
  sim_results: SimulatedSolventResult[];
  ph_curve: PhCurvePoint[];
  wet_lab_protocol: WetLabProtocol;
  wet_lab_fit: OlsFitSummary | null;
  wet_lab_samples: WetLabSampleRow[];
  literature_hits: LiteratureSolubilityHit[];
  locked_for_downstream: boolean;
}
