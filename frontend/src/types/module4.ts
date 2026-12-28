export type AdministrationRoute =
  | 'ORAL'
  | 'SUBLINGUAL'
  | 'RECTAL'
  | 'IV'
  | 'IV_INFUSION'
  | 'IM'
  | 'SC'
  | 'ID'
  | 'TOPICAL'
  | 'TRANSDERMAL'
  | 'OCULAR'
  | 'NASAL'
  | 'INHALATION'
  | 'VAGINAL';

export type CarrierType =
  | 'NONE_FREE_API'
  | 'CONVENTIONAL_TABLET'
  | 'CAPSULE'
  | 'SOLUTION_SYRUP'
  | 'SUSPENSION'
  | 'CREAM_GEL'
  | 'PATCH'
  | 'EYE_DROP'
  | 'SLN'
  | 'NLC'
  | 'LIPOSOME'
  | 'NIOSOME'
  | 'PLGA_NP'
  | 'NANOEMULSION'
  | 'MICELLES'
  | 'NANOSUSPENSION'
  | 'DENDRIMER'
  | 'EXOSOME_EV'
  | 'METALLIC_INORGANIC'
  | 'POLYMER_CONJUGATE'
  | 'CUSTOM_CARRIER';

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH';

export type ExcipientCategory =
  | 'API'
  | 'Lipid'
  | 'Surfactant'
  | 'Polymer'
  | 'Co-solvent'
  | 'Preservative'
  | 'Stabilizer'
  | 'Targeting Ligand'
  | 'Herbal Extract'
  | 'Custom';

export interface FormulationExcipient {
  id: string;
  name: string;
  category: ExcipientCategory;
  concentrationPct: number;
  dailyDoseMg: number;
  fdaIidStatus: 'GRAS' | 'FDA-IID' | 'CAUTION' | 'RESTRICTED' | 'NOVEL';
  riskLevel: RiskLevel;
  hemolysisRisk: boolean;
  carpaRisk: boolean;
  irritationNote: string;
  maxOralMgHint: number;
  maxIvMgHint: number;
  isCustom?: boolean;
  smiles?: string;
  biodegradable?: boolean;
}

export interface NanoConfig {
  carrierType: CarrierType;
  customCarrierName?: string;
  particleSizeNm: number;
  pdi: number;
  zetaPotentialMv: number;
  pegylated: boolean;
  biodegradable: boolean;
  dailyApiDoseMg: number;
  dosingFrequency?: 'SINGLE' | 'QD' | 'BID' | 'TID' | 'QID' | 'WEEKLY';
  exposureDuration?: 'ACUTE' | 'SUBACUTE' | 'CHRONIC';
  patientWeightKg?: number;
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

export interface SoloIngredientReport {
  id: string;
  name: string;
  category: string;
  fdaIidStatus: FormulationExcipient['fdaIidStatus'];
  soloRiskScore: number;
  soloLevel: RiskLevel;
  alerts: StructuralAlertHit[];
  flags: string[];
  routeNote: string;
  recommendedAssay: string;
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
  risk_contributors: {
    apiPct: number;
    excipientsPct: number;
    nanoPct: number;
  };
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
  qsar_report?: import('../modules/m04-toxicity/qsarInference').QsarPredictionReport;
  locked_for_downstream: boolean;
}
