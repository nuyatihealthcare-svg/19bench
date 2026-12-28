export type AdministrationRoute = 'ORAL' | 'IV' | 'TOPICAL' | 'OCULAR' | 'INHALATION';

export type CarrierType =
  | 'NONE_FREE_API'
  | 'SLN'
  | 'NLC'
  | 'LIPOSOME'
  | 'NIOSOME'
  | 'PLGA_NP'
  | 'NANOEMULSION'
  | 'MICELLES'
  | 'METALLIC_INORGANIC'
  | 'POLYMER_CONJUGATE';

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface FormulationExcipient {
  id: string;
  name: string;
  category: 'Lipid' | 'Surfactant' | 'Polymer' | 'Co-solvent' | 'Preservative' | 'Stabilizer';
  concentrationPct: number;
  dailyDoseMg: number;
  fdaIidStatus: 'GRAS' | 'FDA-IID' | 'CAUTION' | 'RESTRICTED';
  riskLevel: RiskLevel;
  hemolysisRisk: boolean;
  carpaRisk: boolean;
  irritationNote: string;
  maxOralMgHint: number;
  maxIvMgHint: number;
}

export interface NanoConfig {
  carrierType: CarrierType;
  particleSizeNm: number;
  pdi: number;
  zetaPotentialMv: number;
  pegylated: boolean;
  biodegradable: boolean;
  dailyApiDoseMg: number;
}

export interface ToxEndpointRow {
  id: string;
  category: 'Organ' | 'Endpoint' | 'Metabolism';
  label: string;
  shortCode: string;
  score: number; // 0..100 risk score (higher = higher risk)
  level: RiskLevel;
  provenance: 'COMPUTED_ALERT' | 'ESTIMATED_HEURISTIC' | 'M3_DOCKING_LINK';
  rationale: string;
  wetLabAssay: string;
}

export interface StructuralAlertHit {
  id: string;
  name: string;
  severity: RiskLevel;
  patternHint: string;
  impact: string;
}

export interface NanoFactorCard {
  id: string;
  label: string;
  valueLabel: string;
  level: RiskLevel;
  score: number;
  mechanism: string;
  mitigation: string;
}

export interface Module4Assessment {
  assessment_id: string;
  timestamp: string;
  linked_mol_id: string;
  molecule_name: string;
  smiles: string;
  route: AdministrationRoute;
  nano: NanoConfig;
  excipients: FormulationExcipient[];
  ghs_class: 1 | 2 | 3 | 4 | 5 | 6;
  estimated_ld50_range_mg_kg: string;
  api_risk_score: number; // 0..100
  formulation_risk_score: number; // 0..100
  nano_risk_score: number; // 0..100
  composite_risk_score: number; // 0..100
  composite_level: RiskLevel;
  alerts: StructuralAlertHit[];
  endpoints: ToxEndpointRow[];
  nano_factors: NanoFactorCard[];
  organ_scores: {
    liver: { api: number; formulated: number };
    heart: { api: number; formulated: number };
    brain: { api: number; formulated: number };
    kidney: { api: number; formulated: number };
    lung: { api: number; formulated: number };
  };
  wet_lab_checklist: Array<{ assay: string; standard: string; priority: RiskLevel; reason: string }>;
  locked_for_downstream: boolean;
}
