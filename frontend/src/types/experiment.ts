export interface ModuleMeta {
  id: number;
  shortTitle: string;
  title: string;
  phase: 'Discovery' | 'Preformulation' | 'Formulation' | 'Analytical' | 'Performance' | 'Reporting';
  formulaTitle: string;
  formulaLatex: string;
  guideline: string;
  computeBadge?: 'Deterministic' | 'Live 3-API + Deterministic' | 'Queue Stub / Heuristic' | 'Interactive Simulator';
}

export interface ProblemScopeData {
  problemStatement: string;
  targetDisease: string;
  dosageForm: string;
  noveltyClaim: string;
  referenceNotes: string;
  uploadedRefNames: string[];
  noveltyScore: number;
  feasibilityScore: number;
  framingFlags: string[];
}

export interface SmilesData {
  smiles: string;
  compoundName: string;
  mw: number;
  logP: number;
  hbd: number;
  hba: number;
  tpsa: number;
  rotatableBonds: number;
  viewMode: '2D' | '3D';
}

export interface DockingRun {
  id: string;
  ligandId: string;
  proteinPdbId: string;
  gridCenter: string;
  exhaustiveness: number;
  status: 'Queued (Stub)' | 'Completed (Stub)';
  bindingAffinityKcal: number;
  rmsdUpper: number;
  keyInteractions: string;
}

export interface ToxicityAlert {
  id: string;
  category: string;
  pattern: string;
  risk: 'Low' | 'Moderate' | 'High';
  triggered: boolean;
  caveat: string;
}

export interface SolubilityEntry {
  id: string;
  medium: string;
  rawConc: number;
  unit: 'mg/mL' | 'ug/mL' | 'mM';
  mw: number;
  ph: number;
  tempC: number;
}

export interface CompatibilityRow {
  id: string;
  excipient: string;
  ratio: string;
  condition: string;
  physicalObs: string;
  assayRetentionPct: number;
  status: 'Compatible' | 'Caution' | 'Incompatible';
  notes: string;
}

export interface DoeRun {
  run: number;
  factors: Record<string, number>;
  responses: Record<string, number>;
}

export interface DoeData {
  factorNames: string[];
  responseNames: string[];
  runs: DoeRun[];
  targetResponse: string;
  goal: 'maximize' | 'minimize' | 'target';
  confirmationPredicted: number;
  confirmationObserved: number;
}

export interface NanoBatchData {
  batchName: string;
  drugMassMg: number;
  lipidMassMg: number;
  surfactantMassMg: number;
  aqueousVolumeMl: number;
  unentrappedDrugMg: number;
  overagePct: number;
  scaleFactor: number;
}

export interface CalibrationPoint {
  id: string;
  conc: number;
  absorbance: number;
  isUnknown?: boolean;
  label?: string;
}

export interface SpectrumPoint {
  x: number;
  y: number;
}

export interface ParticleSizeData {
  diametersNm: number[];
  imageName?: string;
  pixelScaleNmPerPx: number;
}

export interface DissolutionTimepoint {
  timeMin: number;
  testAbsOrPct: number;
  refPct: number;
}

export interface DissolutionData {
  mediumVolumeMl: number;
  sampleVolumeMl: number;
  doseMg: number;
  inputIsPct: boolean;
  timepoints: DissolutionTimepoint[];
}

export interface DisintegrationSimData {
  tabletHardnessN: number;
  porosityPct: number;
  disintegrantPct: number;
  mediumTempC: number;
  agitationRpm: number;
  coatingThicknessUm: number;
}

export interface DissolutionSimData {
  doseMg: number;
  solubilityMgMl: number;
  volumeMl: number;
  kRelease: number;
  exponentN: number;
  targetT50Min: number;
}

export interface OriginChartConfig {
  title: string;
  xLabel: string;
  yLabel: string;
  xScale: 'linear' | 'log';
  yScale: 'linear' | 'log';
  showErrorBars: boolean;
  preset: 'Nature' | 'ACS' | 'Elsevier' | 'Minimal';
  seriesSource: 'dissolution' | 'calibration' | 'ftir' | 'dsc';
}

export interface QuoteNote {
  id: string;
  stepId: number;
  category: 'Viva' | 'Manuscript' | 'Observation' | 'Audit';
  text: string;
  timestamp: string;
}

export interface ResearcherProfile {
  name: string;
  email: string;
  phone?: string;
  institute?: string;
  designation?: string;
  pinHash?: string;
  signedInAt?: string;
}

export interface ScopeCqaTargets {
  particle_size_nm: string;
  entrapment_efficiency_pct: string;
  release_window: string;
  assay_endpoint: string;
}

export interface ScopeAttachedRef {
  name: string;
  type: 'pdf' | 'txt' | 'doi' | 'guideline';
  doi?: string;
  title?: string;
  year?: number;
  venue?: string;
  citation_count?: number;
  extracted_snippet?: string;
  extracted_keywords?: string[];
  verified?: boolean;
}

export interface CandidateFields {
  target_indication: string;
  api_or_extract: string;
  dosage_form_carrier: string;
  problem_text: string;
  novelty_claim: string;
  cqa_targets: ScopeCqaTargets;
  attached_refs: ScopeAttachedRef[];
}

export interface ScopeScoreDeltas {
  novelty_delta: number;
  feasibility_delta: number;
  confidence_delta: number;
  new_papers_count: number;
  removed_papers_count: number;
}

export interface ScopeScores {
  novelty_index: number;
  novelty_breakdown: {
    exact_cooccurrence_penalty: number;
    carrier_api_saturation: number;
    recency_factor: number;
    claim_specificity_bonus: number;
  };
  feasibility_index: number;
  feasibility_breakdown: {
    assay_readiness: number;
    excipient_precedent: number;
    scale_risk_penalty: number;
    regulatory_cqa_clarity: number;
  };
  confidence_score: number;
  coverage_tier: 'High' | 'Moderate' | 'Sparse' | 'Fallback';
  deltas_from_prev: ScopeScoreDeltas;
}

export interface RetrievedPaper {
  paper_id: string;
  title: string;
  year: number;
  venue: string;
  pmid?: string;
  doi?: string;
  citation_count: number;
  source: string;
  concepts?: string[];
  abstract_snippet?: string;
  pubmed_url?: string;
  scholar_url?: string;
}

export interface SourceHealth {
  source: string;
  status: 'live' | 'cache_hit' | 'fallback' | 'timeout';
  count: number;
  latency_ms?: number;
  total_hits?: number;
  relaxed_query?: string;
  error?: string;
}

export interface WebMapNode {
  id: string;
  label: string;
  category: 'Indication' | 'API' | 'Carrier' | 'Mechanism' | 'CQA' | 'Assay';
  status: 'present' | 'sparse' | 'absent';
  paper_count: number;
}

export interface WebMapEdge {
  id: string;
  source: string;
  target: string;
  loop_state: 'present' | 'absent' | 'contested';
  label: string;
  evidence_pmids_dois: string[];
  paper_count?: number;
}

export interface YearTrendPoint {
  year: number;
  count: number;
}

export interface YearTrendSummary {
  points: YearTrendPoint[];
  trend_label: 'Emerging' | 'Peaking / Saturated' | 'Steady' | 'Declining / Niche';
  peak_year: number;
  peak_count: number;
  total_10y: number;
  growth_ratio: number;
  source: 'OpenAlex' | 'Corpus Estimate';
}

export interface EvidenceWebMap {
  nodes: WebMapNode[];
  edges: WebMapEdge[];
  absent_loops: string[];
  expanded_synonyms?: string[];
}

export type PaperScreeningDecision = 'include' | 'exclude';
export type PaperStance = 'supports' | 'gap' | 'contradicts';

export interface PaperReviewEntry {
  decision?: PaperScreeningDecision;
  stance?: PaperStance;
  reason?: string;
}

export interface ScopeRevision {
  version: number;
  timestamp: string;
  diff_summary: string;
  fields_snapshot: CandidateFields;
  retrieval_snapshot_id: string;
  paper_ids: string[];
  papers: RetrievedPaper[];
  source_health: SourceHealth[];
  cache_status: 'live' | 'cache_hit' | 'fallback';
  scholar_query: string;
  scholar_url: string;
  pubmed_search_url?: string;
  patents_url?: string;
  clinical_trials_url?: string;
  paper_reviews?: Record<string, PaperReviewEntry>;
  scores: ScopeScores;
  web_map: EvidenceWebMap;
  year_trend?: YearTrendSummary;
  expanded_synonyms?: string[];
  summary_conclusion: string;
  confidence_score: number;
}

export interface CandidateProblemStatement {
  ps_id: string;
  active_version: number;
  status: 'draft' | 'validated' | 'recommended' | 'locked_primary';
  fields: CandidateFields;
  revisions: ScopeRevision[];
}

export interface Module1ScopeLedger {
  active_ps_id: string;
  locked_primary_ps_id?: string;
  locked_at?: string;
  candidates: CandidateProblemStatement[];
}

export type MoleculeSourceType =
  | 'API_NAME'
  | 'SMILES_INPUT'
  | 'PUBCHEM_CID'
  | 'CAS'
  | 'PMID_LINKED'
  | 'DE_NOVO_USER_DESIGN'
  | 'MIXTURE_MARKER';

export type MoleculeRole =
  | 'API_DRUG'
  | 'EXCIPIENT'
  | 'COFORMER'
  | 'INTERMEDIATE'
  | 'BOTANICAL_MARKER'
  | 'UNCLASSIFIED';

export type PropertyProvenance =
  | 'COMPUTED'
  | 'ESTIMATED'
  | 'ASSUMED'
  | 'WET_LAB_REQUIRED';

export interface MoleculeIdentity {
  canonical_smiles: string;
  isomeric_smiles: string;
  inchi: string;
  inchikey: string;
  iupac_name: string;
  common_name: string;
  formula: string;
  exact_mass: number;
  pubchem_cid: string;
  cas: string;
  salt_form: string;
  counterion: string;
  match_status: 'EXACT MATCH' | 'KNOWN ANALOG' | 'NOVEL / UNLISTED';
  name_provenance?: PropertyProvenance;
}

export interface MoleculeProps {
  mw: number;
  exact_mass: number;
  clogp: number;
  tpsa: number;
  hbd: number;
  hba: number;
  rotatable_bonds: number;
  fraction_csp3: number;
  aromatic_rings: number;
  molar_refractivity: number;
  formal_charge: number;
  heavy_atoms: number;
  sa_score: number;
}

export interface MoleculeRuleCheck {
  name: string;
  status: 'PASS' | 'WARN' | 'VIOLATION';
  detail: string;
  violations: number;
}

export interface MoleculeAdme {
  gi_absorption: 'High' | 'Moderate' | 'Low';
  bbb_permeability: 'Yes (Probable)' | 'Low / Unlikely';
  pgp_substrate: 'Low Risk' | 'Moderate Risk' | 'High Risk';
  cyp_flags: string[];
  log_s: number;
  solubility_class: 'Highly Soluble' | 'Soluble' | 'Moderately Soluble' | 'Poorly Soluble' | 'Insoluble';
  bioavailability_score: number;
}

export interface MoleculeValidationWarning {
  severity: 'WARN' | 'VIOLATION';
  message: string;
}

export interface Module2Molecule {
  mol_id: string;
  version: number;
  parent_mol_id: string | null;
  source_type: MoleculeSourceType;
  role_classification: MoleculeRole;
  linked_ps_id: string;
  identity: MoleculeIdentity;
  props: MoleculeProps;
  drug_likeness: MoleculeRuleCheck[];
  pains_brenk_alerts: string[];
  adme: MoleculeAdme;
  formulation_cues: {
    ionizable_hint: string;
    ph_solubility_note: string;
    carrier_hint: string;
    wet_lab_required: string[];
  };
  synthesis_notes: {
    sa_score: number;
    complexity_label: 'Simple' | 'Moderate' | 'Complex';
    route_notes: string;
    handling_flags: string[];
    cmc_checks: string[];
  };
  indication_notes: string;
  provenance: {
    identity: PropertyProvenance;
    props: PropertyProvenance;
    drug_likeness: PropertyProvenance;
    adme: PropertyProvenance;
    formulation_cues: PropertyProvenance;
    synthesis: PropertyProvenance;
  };
  validation_warnings: MoleculeValidationWarning[];
  linked_pmids: string[];
  locked_for_downstream: boolean;
  sdf_3d?: string;
  conformer_source?: 'PUBCHEM_MMFF94S' | 'SDF_IMPORTED' | 'HEURISTIC_3D';
  wet_lab_evidence?: {
    aqueous_solubility_mg_ml?: string;
    solubility_ph?: string;
    solubility_temp_c?: string;
    melting_point_c?: string;
    polymorph_form?: string;
    pxrd_2theta_peaks?: string;
    hygroscopicity?: 'Non-hygroscopic' | 'Slightly' | 'Moderately' | 'Deliquescent';
    verified_by?: string;
    verified_date?: string;
    notes?: string;
  };
  chembl_summary?: {
    chemblId: string;
    prefName: string;
    maxPhase: number | null;
    moleculeType: string;
    totalActivities: number;
    ic50Count: number;
    kiCount: number;
    ec50Count: number;
    topTargets: Array<{ name: string; count: number }>;
    chemblUrl: string;
  };
  novelty_audit_summary?: {
    checkedAt: string;
    verdictLabel: string;
    noveltyScore: number;
    exactPubchemCid: string | null;
    similarAnalogCount: number;
    similarityThresholdPct: number;
    pubmedTotalHits: number;
    chemblMaxPhase: number | null;
    rationale: string[];
    topAnalogs: Array<{ cid: string; title: string; formula: string; mw: number }>;
  };
  updated_at: string;
}

export interface ExperimentLedger {
  experiment_id: string;
  manual_id?: string;
  title: string;
  description?: string;
  molecule_name: string;
  updated_at: string;
  m1: ProblemScopeData;
  module_1_scope?: Module1ScopeLedger;
  m2: SmilesData;
  module2_molecules?: Module2Molecule[];
  active_mol_id?: string;
  locked_mol_id?: string;
  m3: DockingRun[];
  module3_runs?: import('./module3').Module3DockingRun[];
  active_m3_run_id?: string;
  locked_m3_run_id?: string;
  m4: ToxicityAlert[];
  module4_assessment?: import('./module4').Module4Assessment;
  m5: { mw: number; baselineMgMl: number; entries: SolubilityEntry[] };
  module5_assessment?: import('./module5').Module5Assessment;
  m6: CompatibilityRow[];
  module6_assessment?: import('./module6').Module6Assessment;
  m7: DoeData;
  module7_assessment?: import('./module7').Module7Assessment;
  m8: NanoBatchData;
  module8_assessment?: import('./module8').Module8Assessment;
  m9: CalibrationPoint[];
  module9_assessment?: import('./module9').Module9Assessment;
  m10: { outlierThresholdZ: number; notes: string };
  module10_assessment?: import('./module10').Module10Assessment;
  m11: { fileName: string; points: SpectrumPoint[]; minProminence: number };
  module11_assessment?: import('./module11').Module11Assessment;
  m12: { fileName: string; points: SpectrumPoint[]; sampleMassMg: number };
  module12_assessment?: import('./module12').Module12Assessment;
  m13: ParticleSizeData;
  module13_assessment?: import('./module13').Module13Assessment;
  m14: DissolutionData;
  module14_assessment?: import('./module14').Module14Assessment;
  m15: DisintegrationSimData;
  module15_assessment?: import('./module15').Module15Assessment;
  m16: DissolutionSimData;
  module16_assessment?: import('./module16').Module16Assessment;
  m17: OriginChartConfig;
  module17_assessment?: import('./module17').Module17Assessment;
  m18: { selectedTable: 'solubility' | 'compatibility' | 'dissolution' | 'kinetics'; caption: string };
  module18_assessment?: import('./module18').Module18Assessment;
  m19: QuoteNote[];
  module19_assessment?: import('./module19').Module19Assessment;
}

export interface LabManual {
  id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
  experiments: ExperimentLedger[];
}


