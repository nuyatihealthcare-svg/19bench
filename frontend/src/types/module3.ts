export type TaxonKingdom = 'HUMAN' | 'ANIMAL' | 'PLANT' | 'MICROBE';

export type StructureSource =
  | 'EXPERIMENTAL_PDB'
  | 'ALPHAFOLD_DB'
  | 'HOMOLOGY_MODEL'
  | 'CO_CRYSTAL';

export type BindingSiteMode =
  | 'DETECTED_POCKET'
  | 'COCRYSTAL_SITE'
  | 'CUSTOM_RESIDUES_XYZ';

export type SaltCounterionPolicy =
  | 'STRIP_SALT_FOR_POCKET'
  | 'KEEP_COFORMER_NOTE';

export type DockingQueuedStatus = 'QUEUED' | 'PARTIAL' | 'VERIFIED' | 'DRAFT';

export interface LigandRefRecord {
  ligand_id: string;
  source: 'MODULE2_LEDGER' | 'DIRECT_SMILES' | 'API_NAME' | 'PUBCHEM_CID' | 'PMID_LINKED';
  inherited_from_m2: boolean;
  name: string;
  canonical_smiles: string;
  inchikey: string;
  salt_form?: string;
  tautomer_state?: string;
  heavy_atoms: number;
  clogp: number;
  mw: number;
  linked_pmid?: string;
  prep: {
    protonation_ph: number;
    salt_policy: SaltCounterionPolicy;
    add_hydrogens: boolean;
    format: 'PDBQT' | 'SDF' | 'PDB';
    preflight_passed: boolean;
  };
}

export interface TargetModelStateNotes {
  protonation_ph: number;
  cofactors_retained: string[];
  waters_removed: boolean;
  metal_ions: string[];
  salt_counterion_policy: SaltCounterionPolicy;
}

export interface TargetPanelRecord {
  target_id: string;
  taxon_kingdom: TaxonKingdom;
  organism_scientific: string;
  organism_common: string;
  gene_or_enzyme: string;
  uniprot_id: string;
  pdb_or_af_id: string;
  structure_source: StructureSource;
  resolution_a?: number;
  experimental_method?: string;
  cocrystal_ligand?: string;
  sequence_snippet?: string;
  quality_warning?: string;
  translational_gap_note: string;
  default_center_xyz: [number, number, number];
  default_box_size_xyz: [number, number, number];
  default_residues: string[];
  model_state_notes: TargetModelStateNotes;
}

export interface BindingSiteConfig {
  mode: BindingSiteMode;
  center_xyz: [number, number, number];
  box_size_xyz: [number, number, number];
  residues: string[];
  is_user_defined_site: boolean;
  pocket_volume_a3?: number;
  druggability_score?: number;
}

export interface DockingEngineConfig {
  engine_name: 'AutoDock Vina (Web Proxy)' | 'GNINA (Queue Stub)' | 'Vina Log Parser';
  engine_version: string;
  seed: number;
  exhaustiveness: number;
  scoring_function: 'Vina' | 'Vinardo' | 'GNINA-CNN';
  queued_status: DockingQueuedStatus;
}

export interface DockingContact {
  residue: string;
  interaction: 'H-Bond' | 'Hydrophobic' | 'Pi-Stacking' | 'Salt Bridge' | 'Metal Coord.';
  distance_a: number;
  partner: string;
}

export interface TargetDockingResult {
  target_id: string;
  ligand_id: string;
  affinity_proxy_kcal_mol: number;
  estimated_ki_nm: number;
  ligand_efficiency: number;
  cluster_rmsd_a: number;
  pose_convergence_score: number; // 0..100
  confidence_tier: 'Moderate (PDB)' | 'Cautionary (AF/Model)' | 'Preliminary (Stub)';
  contacts: DockingContact[];
  sequence_sample: string;
  mechanism_note: string;
  source_provenance: 'VINA_LOG_PARSED' | 'ESTIMATED_PROXY';
}

export interface DockingResultsSummary {
  affinity_proxy_kcal_mol: number;
  cluster_rmsd_a: number;
  pose_convergence_score: number;
  confidence_tier: 'Moderate (PDB)' | 'Cautionary (AF/Model)' | 'Preliminary (Stub)';
  selectivity_delta: number; // off-target - on-target kcal/mol
  shared_contacts: string[];
  lost_contacts: string[];
  mechanism_hypothesis: string;
  assay_checklist: string[];
  per_target_results: TargetDockingResult[];
}

export interface CameraKeyframe {
  id: string;
  label: string;
  rotX: number;
  rotY: number;
  zoom: number;
  phase: 'approach' | 'entry' | 'lock' | 'contacts';
}

export interface DockingExportsMeta {
  video_job_id?: string;
  video_url?: string;
  keyframe_manifest: CameraKeyframe[];
  pdf_snapshot_ref?: string;
  json_ref?: string;
  docx_ref?: string;
}

export interface Module3DockingRun {
  run_id: string;
  version: number;
  linked_ps_id: string;
  formulation_context_note: string;
  ligand_refs: LigandRefRecord[];
  active_ligand_id: string;
  target_panels: TargetPanelRecord[];
  active_target_id: string;
  binding_site: BindingSiteConfig;
  docking_engine: DockingEngineConfig;
  results_summary: DockingResultsSummary;
  exports: DockingExportsMeta;
  locked_for_downstream: boolean;
  created_at: string;
  updated_at: string;
}
