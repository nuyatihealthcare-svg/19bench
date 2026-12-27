import { ASSAY_RECOMMENDATIONS, CURATED_MULTI_TAXON_TARGETS, DEFAULT_CAMERA_KEYFRAMES, MODULE3_CONFIG } from '../../data/module3DockingConfig';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  BindingSiteConfig,
  DockingContact,
  DockingResultsSummary,
  LigandRefRecord,
  Module3DockingRun,
  TargetDockingResult,
  TargetPanelRecord,
} from '../../types/module3';

/** Simple deterministic hash so proxy scores stay reproducible per (ligand, target, seed) */
function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function buildLigandRefsFromLedger(ledger: ExperimentLedger): LigandRefRecord[] {
  const m2List = ledger.module2_molecules;
  if (m2List && m2List.length > 0) {
    return m2List.map((m) => ({
      ligand_id: m.mol_id,
      source: 'MODULE2_LEDGER',
      inherited_from_m2: true,
      name: m.identity.common_name || m.mol_id,
      canonical_smiles: m.identity.canonical_smiles,
      inchikey: m.identity.inchikey || '—',
      salt_form: m.identity.salt_form || undefined,
      tautomer_state: 'Dominant (Module 2)',
      heavy_atoms: Math.max(6, m.props.heavy_atoms || 20),
      clogp: m.props.clogp ?? 2.4,
      mw: m.props.mw ?? 320,
      linked_pmid: m.linked_pmids?.[0],
      prep: {
        protonation_ph: 7.4,
        salt_policy: 'STRIP_SALT_FOR_POCKET',
        add_hydrogens: true,
        format: 'PDBQT',
        preflight_passed: Boolean(m.identity.canonical_smiles.trim()),
      },
    }));
  }

  return [
    {
      ligand_id: 'L-1',
      source: ledger.m2.smiles ? 'MODULE2_LEDGER' : 'API_NAME',
      inherited_from_m2: Boolean(ledger.m2.smiles),
      name: ledger.m2.compoundName || ledger.molecule_name || 'Curcumin',
      canonical_smiles: ledger.m2.smiles || 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
      inchikey: 'VFLDPWHFBUODDF-FCXRPNKRSA-N',
      heavy_atoms: 27,
      clogp: ledger.m2.logP ?? 3.2,
      mw: ledger.m2.mw ?? 368.4,
      prep: {
        protonation_ph: 7.4,
        salt_policy: 'STRIP_SALT_FOR_POCKET',
        add_hydrogens: true,
        format: 'PDBQT',
        preflight_passed: true,
      },
    },
  ];
}

export function estimateKiNm(affinityKcalMol: number): number {
  // ΔG = RT ln(Ki) at 298.15 K; RT ≈ 0.5924 kcal/mol
  const kiM = Math.exp(affinityKcalMol / 0.5924);
  const kiNm = kiM * 1e9;
  if (!Number.isFinite(kiNm) || kiNm > 1e8) return 999999;
  return Number(kiNm.toFixed(kiNm < 10 ? 2 : 0));
}

export function computeSingleTargetResult(
  ligand: LigandRefRecord,
  target: TargetPanelRecord,
  bindingSite: BindingSiteConfig,
  seed: number
): TargetDockingResult {
  const h = hashStr(`${ligand.canonical_smiles}::${target.target_id}::${seed}::${bindingSite.mode}`);
  const h2 = hashStr(`${target.pdb_or_af_id}::${ligand.ligand_id}::${seed + 7}`);

  // Deterministic physically-plausible proxy range (-5.4 to -9.8 kcal/mol)
  const sizeBonus = Math.min(1.8, Math.max(0, (ligand.heavy_atoms - 12) * 0.08));
  const userSitePenalty = bindingSite.is_user_defined_site ? 0.35 : 0;
  const afPenalty = target.structure_source === 'ALPHAFOLD_DB' ? 0.4 : 0;
  const affinity = Number((-5.5 - sizeBonus - h * 2.1 + userSitePenalty + afPenalty).toFixed(2));
  const kiNm = estimateKiNm(affinity);
  const le = Number((-affinity / Math.max(1, ligand.heavy_atoms)).toFixed(3));
  const rmsd = Number((0.9 + h2 * 1.9).toFixed(2));
  const convergence = Math.round(Math.max(42, Math.min(89, 86 - rmsd * 14 + (target.structure_source === 'CO_CRYSTAL' ? 8 : -6))));

  const isAf = target.structure_source === 'ALPHAFOLD_DB' || target.structure_source === 'HOMOLOGY_MODEL';
  const confidence_tier: TargetDockingResult['confidence_tier'] = isAf
    ? 'Cautionary (AF/Model)'
    : target.structure_source === 'CO_CRYSTAL' || target.structure_source === 'EXPERIMENTAL_PDB'
      ? 'Moderate (PDB)'
      : 'Preliminary (Stub)';

  const interactionKinds: DockingContact['interaction'][] = ['H-Bond', 'Hydrophobic', 'Pi-Stacking', 'Salt Bridge', 'Metal Coord.'];
  const contacts: DockingContact[] = (target.default_residues.length ? target.default_residues : ['RES1', 'RES2', 'RES3', 'RES4'])
    .slice(0, 5)
    .map((res, idx) => ({
      residue: res,
      interaction:
        target.model_state_notes.metal_ions.length > 0 && idx === 4
          ? 'Metal Coord.'
          : interactionKinds[(idx + Math.floor(h * 4)) % 4],
      distance_a: Number((2.1 + ((idx * 0.37 + h) % 1.45)).toFixed(2)),
      partner: idx % 2 === 0 ? 'Polar O/N donor' : 'Aromatic / alkyl core',
    }));

  const mechanismNote =
    target.taxon_kingdom === 'HUMAN'
      ? `Proxy fit suggests potential competitive/orthosteric engagement at ${target.gene_or_enzyme} (${bindingSite.is_user_defined_site ? 'user-defined site' : 'canonical pocket'}). Confirm experimentally.`
      : target.taxon_kingdom === 'ANIMAL'
        ? `Murine/animal ortholog (${target.organism_common}) shows ${convergence >= 70 ? 'comparable' : 'divergent'} convergence; check residue conservation before in-vivo studies.`
        : target.taxon_kingdom === 'PLANT'
          ? `Botanical enzyme interaction hypothesis (${target.organism_common}) — validate under cytosolic pH ${target.model_state_notes.protonation_ph}.`
          : `Pathogen target hypothesis (${target.organism_common}) — evaluate selectivity vs. human homologs and resistance mutants.`;

  return {
    target_id: target.target_id,
    ligand_id: ligand.ligand_id,
    affinity_proxy_kcal_mol: affinity,
    estimated_ki_nm: kiNm,
    ligand_efficiency: le,
    cluster_rmsd_a: rmsd,
    pose_convergence_score: convergence,
    confidence_tier,
    contacts,
    sequence_sample: (target.sequence_snippet || 'MKVLWAALLVTFLAGCQAKVEQAVETEPEPELR').slice(0, 24),
    mechanism_note: mechanismNote,
    source_provenance: 'ESTIMATED_PROXY',
  };
}

export function computeRunSummary(
  activeLigand: LigandRefRecord,
  targets: TargetPanelRecord[],
  activeTargetId: string,
  bindingSite: BindingSiteConfig,
  seed: number,
  compareLigand?: LigandRefRecord | null
): DockingResultsSummary {
  const perTarget = targets.map((t) => computeSingleTargetResult(activeLigand, t, bindingSite, seed));
  const primary = perTarget.find((r) => r.target_id === activeTargetId) || perTarget[0];
  const offTargets = perTarget.filter((r) => r.target_id !== primary.target_id);
  const strongestOff = offTargets.length
    ? offTargets.reduce((best, r) => (r.affinity_proxy_kcal_mol < best.affinity_proxy_kcal_mol ? r : best), offTargets[0])
    : null;
  const selectivityDelta = strongestOff
    ? Number((strongestOff.affinity_proxy_kcal_mol - primary.affinity_proxy_kcal_mol).toFixed(2))
    : 0;

  // Pose/contact diff against compareLigand (or second ligand)
  const primaryTarget = targets.find((t) => t.target_id === primary.target_id) || targets[0];
  const refContacts = primary.contacts.map((c) => c.residue);
  let shared: string[] = refContacts.slice(0, 3);
  let lost: string[] = refContacts.slice(3);
  if (compareLigand && compareLigand.ligand_id !== activeLigand.ligand_id) {
    const cmpRes = computeSingleTargetResult(compareLigand, primaryTarget, bindingSite, seed);
    const cmpSet = new Set(cmpRes.contacts.map((c) => `${c.residue}:${c.interaction}`));
    shared = primary.contacts.filter((c) => cmpSet.has(`${c.residue}:${c.interaction}`)).map((c) => c.residue);
    lost = primary.contacts.filter((c) => !cmpSet.has(`${c.residue}:${c.interaction}`)).map((c) => c.residue);
  }

  return {
    affinity_proxy_kcal_mol: primary.affinity_proxy_kcal_mol,
    cluster_rmsd_a: primary.cluster_rmsd_a,
    pose_convergence_score: primary.pose_convergence_score,
    confidence_tier: primary.confidence_tier,
    selectivity_delta: selectivityDelta,
    shared_contacts: shared,
    lost_contacts: lost,
    mechanism_hypothesis: `${activeLigand.name} (${activeLigand.ligand_id}) displays a proxy docking score of ${primary.affinity_proxy_kcal_mol} kcal/mol (LE = ${primary.ligand_efficiency}) against ${primaryTarget.gene_or_enzyme} (${primaryTarget.organism_scientific}). ${
      strongestOff
        ? `Selectivity margin vs. strongest secondary target is ${selectivityDelta >= 0 ? '+' : ''}${selectivityDelta} kcal/mol.`
        : 'Add ≥2 receptors to calculate cross-taxon selectivity margins.'
    } Baseline hypothesis only — wet-lab validation is mandatory.`,
    assay_checklist: ASSAY_RECOMMENDATIONS[primaryTarget.taxon_kingdom],
    per_target_results: perTarget,
  };
}

export function createInitialModule3Run(ledger: ExperimentLedger): Module3DockingRun {
  const lockedPsId =
    ledger.module_1_scope?.locked_primary_ps_id ||
    ledger.module_1_scope?.active_ps_id ||
    'PS-1';
  const ligands = buildLigandRefsFromLedger(ledger);
  const preferredLigand =
    ligands.find((l) => l.ligand_id === ledger.locked_mol_id) || ligands[0];
  // Default 3 multi-taxon receptors: Human COX-2, Human COX-1 (off-target), Mouse ortholog, and SARS-CoV-2 Mpro
  const targets = [
    CURATED_MULTI_TAXON_TARGETS[0],
    CURATED_MULTI_TAXON_TARGETS[1],
    CURATED_MULTI_TAXON_TARGETS[2],
    CURATED_MULTI_TAXON_TARGETS[4],
  ];
  const site: BindingSiteConfig = {
    mode: 'COCRYSTAL_SITE',
    center_xyz: targets[0].default_center_xyz,
    box_size_xyz: targets[0].default_box_size_xyz,
    residues: targets[0].default_residues,
    is_user_defined_site: false,
    pocket_volume_a3: 486,
    druggability_score: 0.74,
  };
  const now = new Date().toISOString();
  const summary = computeRunSummary(preferredLigand, targets, targets[0].target_id, site, MODULE3_CONFIG.defaultSeed);

  return {
    run_id: 'RUN-M3-1',
    version: 1,
    linked_ps_id: lockedPsId,
    formulation_context_note: `pH 6.8–7.4 physiological buffer · Carrier/excipient context inherited from ${lockedPsId}`,
    ligand_refs: ligands,
    active_ligand_id: preferredLigand.ligand_id,
    target_panels: targets,
    active_target_id: targets[0].target_id,
    binding_site: site,
    docking_engine: {
      engine_name: MODULE3_CONFIG.defaultEngine,
      engine_version: MODULE3_CONFIG.defaultEngineVersion,
      seed: MODULE3_CONFIG.defaultSeed,
      exhaustiveness: MODULE3_CONFIG.defaultExhaustiveness,
      scoring_function: 'Vina',
      queued_status: 'VERIFIED',
    },
    results_summary: summary,
    exports: {
      keyframe_manifest: DEFAULT_CAMERA_KEYFRAMES,
    },
    locked_for_downstream: false,
    created_at: now,
    updated_at: now,
  };
}

/** Parses real AutoDock Vina .log output lines into structured affinity / RMSD poses */
export function parseVinaLog(text: string): Array<{ mode: number; affinity: number; rmsdLb: number; rmsdUb: number }> {
  const rows: Array<{ mode: number; affinity: number; rmsdLb: number; rmsdUb: number }> = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*(\d+)\s+(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*$/);
    if (m) {
      rows.push({
        mode: Number(m[1]),
        affinity: Number(m[2]),
        rmsdLb: Number(m[3]),
        rmsdUb: Number(m[4]),
      });
    }
  }
  return rows;
}

/** Generates a ready-to-run AutoDock Vina config.txt */
export function generateVinaConfigText(run: Module3DockingRun, target: TargetPanelRecord, ligand: LigandRefRecord): string {
  const [cx, cy, cz] = run.binding_site.center_xyz;
  const [sx, sy, sz] = run.binding_site.box_size_xyz;
  return [
    `# 19Bench AutoDock Vina Configuration — ${run.run_id}`,
    `# Experiment_ID: linked ${run.linked_ps_id} | Ligand: ${ligand.ligand_id} (${ligand.name})`,
    `# Target: ${target.pdb_or_af_id} (${target.gene_or_enzyme}, ${target.organism_scientific})`,
    `receptor = ${target.pdb_or_af_id}.pdbqt`,
    `ligand = ${ligand.ligand_id}.pdbqt`,
    ``,
    `center_x = ${cx}`,
    `center_y = ${cy}`,
    `center_z = ${cz}`,
    ``,
    `size_x = ${sx}`,
    `size_y = ${sy}`,
    `size_z = ${sz}`,
    ``,
    `exhaustiveness = ${run.docking_engine.exhaustiveness}`,
    `seed = ${run.docking_engine.seed}`,
    `num_modes = 9`,
    `energy_range = 3`,
    `scoring = ${run.docking_engine.scoring_function.toLowerCase()}`,
  ].join('\n');
}
