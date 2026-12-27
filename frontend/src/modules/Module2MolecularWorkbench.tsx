import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FlaskConical,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ExperimentLedger,
  Module2Molecule,
  MoleculeRole,
  MoleculeSourceType,
} from '../types/experiment';
import {
  buildMoleculeEntity,
  createInitialModule2Entities,
  detectInputType,
  getLockedModule1Scope,
  getMolColor,
  lookupPmidChemicals,
  nextMolId,
  parseSdfOrMolToGraph,
  resolveFromPubChem,
  SALT_OPTIONS,
  type PmidLookupResult,
  type SaltOption,
} from '../services/smilesEngine';
import { MoleculeViewport } from '../components/MoleculeViewport';
import { MoleculeSketcher } from '../components/MoleculeSketcher';
import { fetchPubChem3dSdf, loadRdkit, rdkitAnalyzeSmiles } from '../services/rdkitService';
import { fetchChemblSummary, type ChemblBioactivitySummary } from '../services/chemblService';
import { computePkaAndQsar } from '../services/pkaEngine';
import { runMarketNoveltyAudit, type MarketNoveltyAudit } from '../services/noveltyAuditService';
import { planRetrosynthesisRoute } from '../services/retrosynthesisEngine';

interface Module2MolecularWorkbenchProps {
  ledger: ExperimentLedger;
  manualId: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type InspectorTab = 'chem' | 'adme' | 'market' | 'synth' | 'compare';
type RoleFilter = 'ALL' | 'API' | 'EXCIPIENT' | 'INTERMEDIATE';

const ROLE_LABELS: Record<MoleculeRole, string> = {
  API_DRUG: 'API',
  EXCIPIENT: 'EXCIPIENT',
  COFORMER: 'COFORMER',
  INTERMEDIATE: 'INTERMEDIATE',
  BOTANICAL_MARKER: 'API',
  UNCLASSIFIED: 'UNCLASSIFIED',
};

type FgCategory = 'Alkyl' | 'O / Polar' | 'N / Amine' | 'Carbonyl' | 'Halogen' | 'S / P' | 'Rings';
type SaltCategoryFilter = 'All' | SaltOption['category'];

const FG_CATEGORIES: Array<'All' | FgCategory> = [
  'All',
  'Alkyl',
  'O / Polar',
  'N / Amine',
  'Carbonyl',
  'Halogen',
  'S / P',
  'Rings',
];

const SALT_CATEGORIES: SaltCategoryFilter[] = [
  'All',
  'Inorganic',
  'Sulfonate',
  'Organic Acid',
  'Cation / Base',
  'Co-former',
];

const QUICK_GROUPS: Array<{ label: string; add: string; category: FgCategory; hint: string }> = [
  // Alkyl & Hydrocarbon Chains
  { label: '+CH3', add: 'C', category: 'Alkyl', hint: 'Methyl' },
  { label: '+Et', add: 'CC', category: 'Alkyl', hint: 'Ethyl' },
  { label: '+nPr', add: 'CCC', category: 'Alkyl', hint: 'n-Propyl' },
  { label: '+iPr', add: 'C(C)C', category: 'Alkyl', hint: 'Isopropyl' },
  { label: '+tBu', add: 'C(C)(C)C', category: 'Alkyl', hint: 'tert-Butyl' },
  { label: '+cPr', add: 'C1CC1', category: 'Alkyl', hint: 'Cyclopropyl' },
  { label: '+Vinyl', add: 'C=C', category: 'Alkyl', hint: 'Alkene / Vinyl' },
  { label: '+Allyl', add: 'CC=C', category: 'Alkyl', hint: 'Allyl' },
  { label: '+Alkyne', add: 'C#C', category: 'Alkyl', hint: 'Terminal Alkyne' },

  // Oxygen / Polar
  { label: '+OH', add: 'O', category: 'O / Polar', hint: 'Hydroxyl' },
  { label: '+OMe', add: 'OC', category: 'O / Polar', hint: 'Methoxy' },
  { label: '+OEt', add: 'OCC', category: 'O / Polar', hint: 'Ethoxy' },
  { label: '+OiPr', add: 'OC(C)C', category: 'O / Polar', hint: 'Isopropoxy' },
  { label: '+OBn', add: 'OCc1ccccc1', category: 'O / Polar', hint: 'Benzyloxy' },
  { label: '+PEG2', add: 'OCCOCCO', category: 'O / Polar', hint: 'Diethylene glycol' },
  { label: '+Epoxide', add: 'C1OC1', category: 'O / Polar', hint: 'Oxirane / Epoxide' },

  // Nitrogen / Amine
  { label: '+NH2', add: 'N', category: 'N / Amine', hint: 'Primary Amine' },
  { label: '+NHMe', add: 'NC', category: 'N / Amine', hint: 'Secondary Amine' },
  { label: '+NMe2', add: 'N(C)C', category: 'N / Amine', hint: 'Tertiary Amine' },
  { label: '+NO2', add: '[N+](=O)[O-]', category: 'N / Amine', hint: 'Nitro' },
  { label: '+CN', add: 'C#N', category: 'N / Amine', hint: 'Nitrile / Cyano' },
  { label: '+N3', add: '[N-]=[N+]=N', category: 'N / Amine', hint: 'Azide' },
  { label: '+NHOH', add: 'NO', category: 'N / Amine', hint: 'Hydroxylamine' },
  { label: '+Oxime', add: 'C=NO', category: 'N / Amine', hint: 'Oxime' },

  // Carbonyl / Acid / Amide / Ester
  { label: '+COOH', add: 'C(=O)O', category: 'Carbonyl', hint: 'Carboxylic Acid' },
  { label: '+CHO', add: 'C=O', category: 'Carbonyl', hint: 'Aldehyde' },
  { label: '+Ac', add: 'C(=O)C', category: 'Carbonyl', hint: 'Acetyl / Ketone' },
  { label: '+COOMe', add: 'C(=O)OC', category: 'Carbonyl', hint: 'Methyl Ester' },
  { label: '+COOEt', add: 'C(=O)OCC', category: 'Carbonyl', hint: 'Ethyl Ester' },
  { label: '+CONH2', add: 'C(=O)N', category: 'Carbonyl', hint: 'Primary Amide' },
  { label: '+CONHMe', add: 'C(=O)NC', category: 'Carbonyl', hint: 'Secondary Amide' },
  { label: '+Urea', add: 'NC(=O)N', category: 'Carbonyl', hint: 'Urea Linker' },
  { label: '+Carbamate', add: 'NC(=O)OC', category: 'Carbonyl', hint: 'Methyl Carbamate' },
  { label: '+OAc', add: 'OC(=O)C', category: 'Carbonyl', hint: 'Acetoxy / Prodrug' },

  // Halogens & Bioisosteres
  { label: '+F', add: 'F', category: 'Halogen', hint: 'Fluoro' },
  { label: '+Cl', add: 'Cl', category: 'Halogen', hint: 'Chloro' },
  { label: '+Br', add: 'Br', category: 'Halogen', hint: 'Bromo' },
  { label: '+I', add: 'I', category: 'Halogen', hint: 'Iodo' },
  { label: '+CF3', add: 'C(F)(F)F', category: 'Halogen', hint: 'Trifluoromethyl' },
  { label: '+OCF3', add: 'OC(F)(F)F', category: 'Halogen', hint: 'Trifluoromethoxy' },
  { label: '+CHF2', add: 'C(F)F', category: 'Halogen', hint: 'Difluoromethyl' },

  // Sulfur & Phosphorus
  { label: '+SH', add: 'S', category: 'S / P', hint: 'Thiol' },
  { label: '+SMe', add: 'SC', category: 'S / P', hint: 'Methylthio' },
  { label: '+SO2Me', add: 'S(=O)(=O)C', category: 'S / P', hint: 'Methylsulfonyl' },
  { label: '+SO2NH2', add: 'S(=O)(=O)N', category: 'S / P', hint: 'Sulfonamide' },
  { label: '+SO3H', add: 'S(=O)(=O)O', category: 'S / P', hint: 'Sulfonic Acid' },
  { label: '+PO3H2', add: 'P(=O)(O)O', category: 'S / P', hint: 'Phosphonic Acid' },

  // Aromatic & Heterocyclic Rings
  { label: '+Phenyl', add: 'c1ccccc1', category: 'Rings', hint: 'Benzene / Phenyl' },
  { label: '+Pyridine', add: 'c1ccncc1', category: 'Rings', hint: '4-Pyridyl' },
  { label: '+Pyrimidine', add: 'c1cncnc1', category: 'Rings', hint: 'Pyrimidine' },
  { label: '+Piperidine', add: 'N1CCCCC1', category: 'Rings', hint: 'Piperidine' },
  { label: '+Piperazine', add: 'N1CCNCC1', category: 'Rings', hint: 'Piperazine' },
  { label: '+Morpholine', add: 'N1CCOCC1', category: 'Rings', hint: 'Morpholine' },
  { label: '+Furan', add: 'c1ccoc1', category: 'Rings', hint: 'Furan' },
  { label: '+Thiophene', add: 'c1ccsc1', category: 'Rings', hint: 'Thiophene' },
  { label: '+Imidazole', add: 'c1c[nH]cn1', category: 'Rings', hint: 'Imidazole' },
  { label: '+Indole', add: 'c1ccc2[nH]ccc2c1', category: 'Rings', hint: 'Indole' },
];

export const Module2MolecularWorkbench: React.FC<Module2MolecularWorkbenchProps> = ({
  ledger,
  manualId,
  updateLedger,
}) => {
  const lockedScope = useMemo(() => getLockedModule1Scope(ledger), [ledger]);

  const entities: Module2Molecule[] = useMemo(() => {
    if (ledger.module2_molecules && ledger.module2_molecules.length > 0) {
      return ledger.module2_molecules;
    }
    return createInitialModule2Entities(ledger);
  }, [ledger]);

  const activeMolId = ledger.active_mol_id && entities.some((e) => e.mol_id === ledger.active_mol_id)
    ? ledger.active_mol_id
    : entities[0].mol_id;

  const activeMol = useMemo(
    () => entities.find((e) => e.mol_id === activeMolId) || entities[0],
    [entities, activeMolId]
  );

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [resolverInput, setResolverInput] = useState('');
  const [resolverMode, setResolverMode] = useState<'AUTO' | MoleculeSourceType>('AUTO');
  const [resolving, setResolving] = useState(false);
  const [pubchemStatus, setPubchemStatus] = useState<'READY' | 'LIVE' | 'OFFLINE'>('READY');
  const [pmidResult, setPmidResult] = useState<PmidLookupResult | null>(null);
  const [editorSmiles, setEditorSmiles] = useState(activeMol.identity.canonical_smiles);
  const [editorName, setEditorName] = useState(activeMol.identity.common_name);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('chem');
  const [editorMode, setEditorMode] = useState<'text' | 'sketch'>('text');
  const [rdkitState, setRdkitState] = useState<{ status: 'LOADING' | 'READY' | 'FALLBACK'; version?: string }>({ status: 'LOADING' });
  const [chemblData, setChemblData] = useState<ChemblBioactivitySummary | null>(null);
  const [chemblLoading, setChemblLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [fgCategory, setFgCategory] = useState<'All' | FgCategory>('All');
  const [saltCategory, setSaltCategory] = useState<SaltCategoryFilter>('All');
  const [appendMode, setAppendMode] = useState<'attach' | 'dot'>('attach');
  const [fragSearch, setFragSearch] = useState('');
  const [smilesHistory, setSmilesHistory] = useState<string[]>([]);
  const [customIngName, setCustomIngName] = useState('');
  const [customIngSmiles, setCustomIngSmiles] = useState('');

  useEffect(() => {
    setEditorSmiles(activeMol.identity.canonical_smiles);
    setEditorName(activeMol.identity.common_name);
    setSmilesHistory([]);
  }, [activeMol.mol_id, activeMol.identity.canonical_smiles, activeMol.identity.common_name]);

  const applyEditorSmiles = (nextSmiles: string) => {
    setSmilesHistory((prev) => [...prev.slice(-19), editorSmiles]);
    setEditorSmiles(nextSmiles);
  };

  const handleAppendGroup = (frag: string) => {
    const base = editorSmiles.trim();
    if (!base) {
      applyEditorSmiles(frag);
      return;
    }
    applyEditorSmiles(appendMode === 'dot' ? `${base}.${frag}` : `${base}${frag}`);
  };

  const handleUndoSmiles = () => {
    setSmilesHistory((prev) => {
      if (!prev.length) return prev;
      setEditorSmiles(prev[prev.length - 1]);
      return prev.slice(0, -1);
    });
  };

  const handleAddCustomIngredient = () => {
    const frag = customIngSmiles.trim();
    if (!frag) return;
    const label = customIngName.trim() || 'Custom Ingredient';
    handleAddSalt({
      id: `custom-${Date.now()}`,
      label,
      smilesFragment: frag,
      counterionName: label,
      saltLabel: `${label} Complex`,
      category: 'Co-former',
    });
    setCustomIngName('');
    setCustomIngSmiles('');
  };

  const filteredGroups = useMemo(() => {
    const q = fragSearch.trim().toLowerCase();
    return QUICK_GROUPS.filter((g) => {
      if (fgCategory !== 'All' && g.category !== fgCategory) return false;
      if (q && !g.label.toLowerCase().includes(q) && !g.hint.toLowerCase().includes(q) && !g.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [fgCategory, fragSearch]);

  const filteredSalts = useMemo(() => {
    const q = fragSearch.trim().toLowerCase();
    return SALT_OPTIONS.filter((s) => {
      if (saltCategory !== 'All' && s.category !== saltCategory) return false;
      if (q && !s.label.toLowerCase().includes(q) && !s.counterionName.toLowerCase().includes(q) && !s.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [saltCategory, fragSearch]);

  const [fetching3d, setFetching3d] = useState(false);

  const pkaReport = useMemo(
    () => computePkaAndQsar(activeMol.identity.canonical_smiles, activeMol.props, activeMol.adme.log_s),
    [activeMol.identity.canonical_smiles, activeMol.props, activeMol.adme.log_s]
  );

  const handleFetch3d = async () => {
    setFetching3d(true);
    try {
      const res = await fetchPubChem3dSdf(activeMol.identity.canonical_smiles, activeMol.identity.pubchem_cid);
      if (res) {
        updateLedger((prev) => ({
          ...prev,
          module2_molecules: (prev.module2_molecules || entities).map((e) =>
            e.mol_id === activeMol.mol_id
              ? { ...e, sdf_3d: res.sdf, conformer_source: 'PUBCHEM_MMFF94S', updated_at: new Date().toISOString() }
              : e
          ),
        }));
        setBanner({ kind: 'ok', text: `Loaded real MMFF94s energy-minimized 3D conformer from PubChem for ${activeMol.mol_id}.` });
      } else {
        setBanner({ kind: 'warn', text: `No PubChem 3D conformer available for ${activeMol.mol_id} (expected for salts or unlisted novel edits). Using heuristic 3D fallback.` });
      }
    } finally {
      setFetching3d(false);
    }
  };

  const handleUpdateWetLab = (patch: Partial<NonNullable<Module2Molecule['wet_lab_evidence']>>) => {
    updateLedger((prev) => ({
      ...prev,
      module2_molecules: (prev.module2_molecules || entities).map((e) =>
        e.mol_id === activeMol.mol_id
          ? {
              ...e,
              wet_lab_evidence: { ...(e.wet_lab_evidence || {}), ...patch },
              updated_at: new Date().toISOString(),
            }
          : e
      ),
    }));
  };

  const hasWetLabData = Boolean(
    activeMol.wet_lab_evidence &&
      (activeMol.wet_lab_evidence.aqueous_solubility_mg_ml ||
        activeMol.wet_lab_evidence.melting_point_c ||
        activeMol.wet_lab_evidence.polymorph_form ||
        activeMol.wet_lab_evidence.pxrd_2theta_peaks)
  );

  const [noveltyAudit, setNoveltyAudit] = useState<MarketNoveltyAudit | null>(null);
  const [noveltyLoading, setNoveltyLoading] = useState(false);

  useEffect(() => {
    setNoveltyAudit(null);
  }, [activeMol.mol_id, activeMol.identity.canonical_smiles]);

  const handleRunNoveltyAudit = async (bypassCache = false) => {
    setNoveltyLoading(true);
    try {
      const res = await runMarketNoveltyAudit({
        smiles: activeMol.identity.canonical_smiles,
        commonName: activeMol.identity.common_name,
        inchikey: activeMol.identity.inchikey,
        isSaltOrMixture: activeMol.identity.canonical_smiles.includes('.'),
        chemblData,
        bypassCache,
      });
      setNoveltyAudit(res);
      // Persist compact audit summary into active entity for Result PDF
      updateLedger((prev) => ({
        ...prev,
        module2_molecules: (prev.module2_molecules || entities).map((e) =>
          e.mol_id === activeMol.mol_id
            ? {
                ...e,
                novelty_audit_summary: {
                  checkedAt: res.checkedAt,
                  verdictLabel: res.verdictLabel,
                  noveltyScore: res.noveltyScore,
                  exactPubchemCid: res.exactPubchemCid,
                  similarAnalogCount: res.similarAnalogCount,
                  similarityThresholdPct: res.similarityThresholdPct,
                  pubmedTotalHits: res.pubmedTotalHits,
                  chemblMaxPhase: res.chemblMaxPhase,
                  rationale: res.rationale,
                  topAnalogs: res.analogs.slice(0, 6).map((a) => ({
                    cid: a.cid,
                    title: a.title,
                    formula: a.formula,
                    mw: a.mw,
                  })),
                },
                updated_at: new Date().toISOString(),
              }
            : e
        ),
      }));
      setBanner({
        kind: res.verdict === 'NOVEL_CHEMICAL_SPACE' ? 'ok' : 'warn',
        text: `Market & Novelty Audit complete for ${activeMol.mol_id}: ${res.verdictLabel} (${res.similarAnalogCount} analog(s) ≥${res.similarityThresholdPct}%, ${res.pubmedTotalHits.toLocaleString()} PubMed hits).`,
      });
    } finally {
      setNoveltyLoading(false);
    }
  };

  const parentMolInfo = useMemo(() => {
    if (!activeMol.parent_mol_id) return null;
    const p = entities.find((e) => e.mol_id === activeMol.parent_mol_id);
    return p ? { molId: p.mol_id, name: p.identity.common_name, smiles: p.identity.canonical_smiles } : null;
  }, [activeMol.parent_mol_id, entities]);

  const retroPlan = useMemo(
    () => planRetrosynthesisRoute(activeMol.identity.canonical_smiles, activeMol.identity.common_name, parentMolInfo),
    [activeMol.identity.canonical_smiles, activeMol.identity.common_name, parentMolInfo]
  );

  // Lazy-load real RDKit.js WASM only when Module 2 opens
  useEffect(() => {
    let active = true;
    loadRdkit().then((res) => {
      if (!active) return;
      setRdkitState(res.ready ? { status: 'READY', version: res.version } : { status: 'FALLBACK' });
    });
    return () => { active = false; };
  }, []);

  // Live ChEMBL bioactivity summary for active entity
  useEffect(() => {
    let active = true;
    setChemblLoading(true);
    fetchChemblSummary(activeMol.identity.common_name, activeMol.identity.canonical_smiles)
      .then((res) => {
        if (!active) return;
        setChemblData(res);
        if (res && res.chemblId) {
          const snapshot = {
            chemblId: res.chemblId,
            prefName: res.prefName,
            maxPhase: res.maxPhase,
            moleculeType: res.moleculeType,
            totalActivities: res.totalActivities,
            ic50Count: res.ic50Count,
            kiCount: res.kiCount,
            ec50Count: res.ec50Count,
            topTargets: res.topTargets,
            chemblUrl: res.chemblUrl,
          };
          updateLedger((prev) => {
            const list = prev.module2_molecules;
            if (!list || !list.length) return prev;
            const target = list.find((e) => e.mol_id === activeMol.mol_id);
            if (
              !target ||
              (target.chembl_summary?.chemblId === snapshot.chemblId &&
                target.chembl_summary?.totalActivities === snapshot.totalActivities)
            ) {
              return prev;
            }
            return {
              ...prev,
              module2_molecules: list.map((e) =>
                e.mol_id === activeMol.mol_id ? { ...e, chembl_summary: snapshot } : e
              ),
            };
          });
        }
      })
      .finally(() => {
        if (active) setChemblLoading(false);
      });
    return () => { active = false; };
  }, [activeMol.mol_id, activeMol.identity.common_name, activeMol.identity.canonical_smiles]);

  const rdkitAnalysis = useMemo(() => {
    if (rdkitState.status !== 'READY') return null;
    return rdkitAnalyzeSmiles(activeMol.identity.canonical_smiles);
  }, [rdkitState.status, activeMol.identity.canonical_smiles]);

  const commitEntities = (
    nextList: Module2Molecule[],
    nextActiveId?: string,
    lockedMolId?: string | null
  ) => {
    const active = nextList.find((e) => e.mol_id === (nextActiveId || activeMolId)) || nextList[0];
    updateLedger((prev) => ({
      ...prev,
      module2_molecules: nextList,
      active_mol_id: active.mol_id,
      locked_mol_id: lockedMolId !== undefined ? (lockedMolId || undefined) : prev.locked_mol_id,
      molecule_name: lockedMolId === active.mol_id ? active.identity.common_name : prev.molecule_name,
      m2: {
        ...prev.m2,
        compoundName: active.identity.common_name,
        smiles: active.identity.canonical_smiles,
        mw: active.props.mw,
        logP: active.props.clogp,
        tpsa: active.props.tpsa,
        hbd: active.props.hbd,
        hba: active.props.hba,
        rotatableBonds: active.props.rotatable_bonds,
        formula: active.identity.formula,
      },
    }));
  };

  const filteredEntities = useMemo(() => {
    if (roleFilter === 'ALL') return entities;
    if (roleFilter === 'API') {
      return entities.filter((e) => e.role_classification === 'API_DRUG' || e.role_classification === 'BOTANICAL_MARKER');
    }
    if (roleFilter === 'EXCIPIENT') {
      return entities.filter((e) => e.role_classification === 'EXCIPIENT' || e.role_classification === 'COFORMER');
    }
    return entities.filter((e) => e.role_classification === 'INTERMEDIATE' || e.role_classification === 'UNCLASSIFIED');
  }, [entities, roleFilter]);

  const handleResolve = async (overrideQuery?: string, forcedMode?: MoleculeSourceType, linkedPmid?: string) => {
    const q = (overrideQuery ?? resolverInput).trim();
    if (!q) return;
    const mode = forcedMode || (resolverMode === 'AUTO' ? detectInputType(q) : resolverMode);
    setResolving(true);
    setBanner(null);

    try {
      // Guardrail: PMID fetches literature chemical mentions ONLY — NEVER fabricates a structure!
      if (mode === 'PMID_LINKED' && !linkedPmid) {
        const res = await lookupPmidChemicals(q);
        setPmidResult(res);
        if (res.error && res.candidates.length === 0) {
          setBanner({ kind: 'warn', text: `PMID lookup note: ${res.error}. Never fabricating a structure from a PMID.` });
        } else {
          setBanner({
            kind: 'ok',
            text: `PMID ${res.pmid} linked: select a chemical below to resolve its structure via PubChem [PMID LINKED].`,
          });
        }
        return;
      }

      const res = await resolveFromPubChem(q, mode === 'PMID_LINKED' ? 'API_NAME' : mode);
      if (res.ok && res.data) {
        setPubchemStatus(res.source === 'PubChem Live' ? 'LIVE' : 'OFFLINE');
        const newId = nextMolId(entities);
        const ent = buildMoleculeEntity({
          molId: newId,
          version: 1,
          parentMolId: null,
          sourceType: linkedPmid ? 'PMID_LINKED' : res.sourceType,
          role: res.data.role || 'API_DRUG',
          linkedPsId: lockedScope.psId,
          smiles: res.data.smiles,
          commonName: res.data.commonName || q,
          iupacName: res.data.iupac,
          pubchemCid: res.data.cid,
          cas: res.data.cas,
          inchi: res.data.inchi,
          inchikey: res.data.inchikey,
          matchStatus: res.source === 'PubChem Live' ? 'EXACT MATCH' : 'KNOWN ANALOG',
          nameProvenance: res.source === 'PubChem Live' ? 'COMPUTED' : 'ESTIMATED',
          propOverrides: res.data.overrides,
          linkedPmids: linkedPmid ? [linkedPmid] : [],
          sdf3d: res.data.sdf3d,
          indicationNotes: lockedScope.indication ? `Linked to ${lockedScope.psId}: ${lockedScope.indication}` : '',
        });
        commitEntities([...entities, ent], newId);
        setBanner({
          kind: 'ok',
          text: `Resolved ${ent.identity.common_name} as ${newId} via ${res.source}${linkedPmid ? ` [PMID:${linkedPmid} LINKED]` : ''}.`,
        });
        if (!overrideQuery) setResolverInput('');
      } else {
        setPubchemStatus('OFFLINE');
        setBanner({
          kind: 'warn',
          text: `Could not resolve "${q}" (${res.error || 'not found'}). Try a canonical SMILES, PubChem CID, or upload .SDF/.MOL.`,
        });
      }
    } finally {
      setResolving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const parsed = parseSdfOrMolToGraph(text);
    if (!parsed) {
      setBanner({ kind: 'warn', text: `Could not parse structure block from ${f.name}. Ensure valid V2000 .SDF/.MOL.` });
      return;
    }
    const newId = nextMolId(entities);
    const pseudoSmiles = parsed.atoms.map((a) => a.el).slice(0, 6).join('') || 'CC';
    const ent = buildMoleculeEntity({
      molId: newId,
      version: 1,
      parentMolId: null,
      sourceType: 'SMILES_INPUT',
      role: 'API_DRUG',
      linkedPsId: lockedScope.psId,
      smiles: activeMol.identity.canonical_smiles || pseudoSmiles,
      commonName: f.name.replace(/\.(sdf|mol|mol2)$/i, ''),
      matchStatus: 'NOVEL / UNLISTED',
      nameProvenance: 'ESTIMATED',
      sdf3d: text.includes('M  END') ? text : undefined,
      indicationNotes: `Uploaded from ${f.name}`,
    });
    commitEntities([...entities, ent], newId);
    setBanner({ kind: 'ok', text: `Loaded 3D coordinates from ${f.name} into ${newId}.` });
  };

  const handleAddSalt = (salt: SaltOption) => {
    const base = editorSmiles.trim().split('.')[0] || editorSmiles.trim();
    const nextSmiles = `${base}.${salt.smilesFragment}`;
    setEditorSmiles(nextSmiles);
    if (!editorName.toLowerCase().includes(salt.counterionName.toLowerCase())) {
      setEditorName(`${editorName.replace(/\s*\(.*salt\)/i, '').trim()} ${salt.saltLabel}`);
    }
    setBanner({
      kind: 'ok',
      text: `Appended ${salt.label} (${salt.counterionName}) to editor. Click "Save as New Entity" to fork from ${activeMol.mol_id}.`,
    });
  };

  const handleSaveNewEntity = (saltOverride?: SaltOption) => {
    const rawSmi = editorSmiles.trim();
    if (!rawSmi) return;
    const rd = rdkitState.status === 'READY' ? rdkitAnalyzeSmiles(rawSmi) : null;
    const smi = rd?.canonicalSmiles || rawSmi;
    const newId = nextMolId(entities);
    const hasSalt = smi.includes('.') || Boolean(saltOverride);
    const forked = buildMoleculeEntity({
      molId: newId,
      version: 1,
      parentMolId: activeMol.mol_id,
      sourceType: 'DE_NOVO_USER_DESIGN',
      role: activeMol.role_classification,
      linkedPsId: lockedScope.psId,
      smiles: smi,
      commonName: editorName.trim() || `${activeMol.identity.common_name} Analog`,
      iupacName: `Estimated analog of ${activeMol.identity.common_name}`,
      inchi: rd?.inchi,
      inchikey: rd?.inchikey,
      propOverrides: rd?.descriptors,
      saltForm: saltOverride?.saltLabel || (hasSalt ? 'Salt / Multi-component' : 'Free base / Neutral'),
      counterion: saltOverride?.counterionName || (hasSalt ? smi.split('.').slice(1).join(', ') : 'None'),
      matchStatus: 'NOVEL / UNLISTED',
      nameProvenance: 'ESTIMATED',
      linkedPmids: activeMol.linked_pmids,
      indicationNotes: activeMol.indication_notes,
    });
    commitEntities([...entities, forked], newId);
    setBanner({
      kind: 'ok',
      text: `Forked ${newId} (parent: ${activeMol.mol_id}) as DE_NOVO_USER_DESIGN${rd ? ` · RDKit WASM v${rd.version} canonicalized` : ''}.`,
    });
  };

  const handleCloneAsSalt = () => {
    const newId = nextMolId(entities);
    const base = activeMol.identity.canonical_smiles.split('.')[0];
    const forked = buildMoleculeEntity({
      molId: newId,
      version: 1,
      parentMolId: activeMol.mol_id,
      sourceType: 'DE_NOVO_USER_DESIGN',
      role: activeMol.role_classification,
      linkedPsId: lockedScope.psId,
      smiles: `${base}.[Cl-]`,
      commonName: `${activeMol.identity.common_name} (Salt)`,
      iupacName: `Estimated chloride salt of ${activeMol.identity.common_name}`,
      saltForm: 'Chloride Salt',
      counterion: 'Chloride',
      matchStatus: 'NOVEL / UNLISTED',
      nameProvenance: 'ESTIMATED',
      linkedPmids: activeMol.linked_pmids,
      indicationNotes: activeMol.indication_notes,
    });
    commitEntities([...entities, forked], newId);
    setBanner({ kind: 'ok', text: `Cloned ${activeMol.mol_id} → ${newId} (Salt, parent_mol_id: ${activeMol.mol_id}).` });
  };

  const handleDeleteMol = (molId: string) => {
    if (entities.length <= 1) return;
    const next = entities.filter((e) => e.mol_id !== molId);
    commitEntities(next, next[0].mol_id, ledger.locked_mol_id === molId ? null : undefined);
  };

  const handleLockMol = (molId: string) => {
    const next = entities.map((e) => ({
      ...e,
      locked_for_downstream: e.mol_id === molId,
    }));
    commitEntities(next, molId, molId);
    setBanner({ kind: 'ok', text: `Locked ${molId} for downstream Module 3 (Docking) & Module 4 (Toxicity).` });
  };

  const handleUpdateRoleOrNote = (patch: Partial<Pick<Module2Molecule, 'role_classification' | 'indication_notes'>>) => {
    const next = entities.map((e) =>
      e.mol_id === activeMol.mol_id ? { ...e, ...patch, updated_at: new Date().toISOString() } : e
    );
    commitEntities(next, activeMol.mol_id);
  };

  const statusChip = (status: 'PASS' | 'WARN' | 'VIOLATION') =>
    status === 'PASS' ? 'ws-chip-ok' : status === 'WARN' ? 'ws-chip-warn' : 'ws-chip-err';

  const provChip = (p: string) =>
    p === 'COMPUTED' ? 'ws-chip-ok' : p === 'ESTIMATED' ? 'ws-chip-warn' : 'ws-tag';

  const qName = encodeURIComponent(activeMol.identity.common_name || activeMol.identity.canonical_smiles);
  const qSmi = encodeURIComponent(activeMol.identity.canonical_smiles);

  return (
    <div className="space-y-2 text-[#e4ebf2]">
      {/* 1. Compact Telemetry Strip */}
      <div className="rounded-[2px] bg-[#10171f] border border-[#263340] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-mono">
          <span className="text-[#788b9e]">MAN: <strong className="text-[#e4ebf2]">{manualId}</strong></span>
          <span className="text-[#788b9e]">EXP_ID: <strong className="text-[#F5A623]">{ledger.experiment_id}</strong></span>
          <span className="ws-tag text-[#72dce5] border-[#19515a] bg-[#0B2A30]">
            LOCKED SCOPE: {lockedScope.psId}
          </span>
          <span className="ws-tag" style={{ color: getMolColor(activeMol.mol_id).text, borderColor: getMolColor(activeMol.mol_id).border, backgroundColor: getMolColor(activeMol.mol_id).bg }}>
            ACTIVE MOLECULE: {activeMol.mol_id}
          </span>
          <span className="ws-tag text-[#6ee0b0] border-[#266b51] bg-[#102a21]">
            PubChem {pubchemStatus === 'LIVE' ? 'Live' : 'Ready'}
          </span>
          <span className={`ws-tag ${rdkitState.status === 'READY' ? 'text-[#6ee0b0] border-[#266b51] bg-[#102a21]' : ''}`}>
            RDKit {rdkitState.status === 'READY' ? `WASM v${rdkitState.version}` : rdkitState.status === 'LOADING' ? 'Loading…' : 'JS Fallback'}
          </span>
          <span className={`ws-tag ${chemblData ? 'text-[#72dce5] border-[#19515a] bg-[#0B2A30]' : ''}`}>
            {chemblLoading ? 'ChEMBL…' : chemblData ? `ChEMBL ${chemblData.chemblId} (${chemblData.totalActivities})` : 'ChEMBL Ready'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => handleLockMol(activeMol.mol_id)}
          className={`px-3 py-1 text-[11px] font-mono font-bold inline-flex items-center gap-1.5 transition ${
            ledger.locked_mol_id === activeMol.mol_id
              ? 'bg-[#0B2A30] border border-[#19515a] text-[#72dce5]'
              : 'ws-primary-action'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          {ledger.locked_mol_id === activeMol.mol_id
            ? `${activeMol.mol_id} Locked for Modules 3–19`
            : `Lock ${activeMol.mol_id} for Modules 3–19`}
        </button>
      </div>

      {banner && (
        <div
          className={`px-3 py-1.5 text-[11px] font-mono flex items-center gap-2 border ${
            banner.kind === 'ok'
              ? 'ws-chip-ok'
              : banner.kind === 'warn'
              ? 'ws-chip-warn'
              : 'ws-chip-err'
          }`}
        >
          {banner.kind === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* 2. Top Candidate Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111820] border border-[#263340] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filteredEntities.map((e, idx) => {
            const isAct = e.mol_id === activeMol.mol_id;
            const col = getMolColor(e.mol_id, idx);
            const isSalt = e.identity.canonical_smiles.includes('.');
            return (
              <button
                key={e.mol_id}
                type="button"
                onClick={() => commitEntities(entities, e.mol_id)}
                style={{
                  backgroundColor: isAct ? col.bg : '#141c24',
                  borderColor: isAct ? col.solid : '#263340',
                  color: isAct ? col.text : '#b5c3d1',
                }}
                className="px-2 py-1 text-[10.5px] font-mono border inline-flex items-center gap-1.5 rounded-[2px] hover:border-[#F5A623]"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: col.solid }} />
                <strong>{e.mol_id}</strong>
                <span className="opacity-75">v{e.version}</span>
                {isSalt && <span className="text-[9px] text-[#F5A623]">(Salt)</span>}
                {ledger.locked_mol_id === e.mol_id && <Lock className="w-2.5 h-2.5 text-[#2ea873]" />}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              const newId = nextMolId(entities);
              const fresh = buildMoleculeEntity({
                molId: newId,
                version: 1,
                parentMolId: null,
                sourceType: 'DE_NOVO_USER_DESIGN',
                role: 'API_DRUG',
                linkedPsId: lockedScope.psId,
                smiles: 'CCO',
                commonName: `New Entity ${newId}`,
                matchStatus: 'NOVEL / UNLISTED',
              });
              commitEntities([...entities, fresh], newId);
            }}
            className="ws-btn px-2 py-1 inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> New Molecule
          </button>
          <button
            type="button"
            onClick={handleCloneAsSalt}
            className="ws-btn px-2 py-1 inline-flex items-center gap-1"
          >
            <Copy className="w-3 h-3" /> Clone as Salt/Analog
          </button>
          {entities.length > 1 && (
            <button
              type="button"
              onClick={() => handleDeleteMol(activeMol.mol_id)}
              className="ws-btn px-2 py-1 text-[#f28f9b] inline-flex items-center"
              title={`Delete ${activeMol.mol_id}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex border border-[#263340] bg-[#0b1016]">
            {(['ALL', 'API', 'EXCIPIENT', 'INTERMEDIATE'] as RoleFilter[]).map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`px-2 py-0.5 text-[9.5px] font-mono transition ${
                  roleFilter === rf
                    ? 'bg-[#F5A623] text-[#101316] font-bold'
                    : 'text-[#788b9e] hover:text-[#e4ebf2]'
                }`}
              >
                {rf}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setInspectorTab('compare')}
            className="ws-btn px-2.5 py-1 text-[#72dce5]"
          >
            Compare ({entities.length})
          </button>
        </div>
      </div>

      {/* 3. Two-Column Instrument Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        {/* LEFT COLUMN — Resolver, 2D/3D Viewport & SMILES/Salt Editor */}
        <div className="lg:col-span-6 space-y-2">
          {/* Multi-Mode Resolver */}
          <div className="ws-panel p-2.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[#263340] pb-1.5">
              <span className="ws-title-font text-[11px] uppercase tracking-wider text-[#e4ebf2] inline-flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-[#F5A623]" /> Multi-Mode Compound Resolver
              </span>
              <label className="ws-btn px-2 py-0.5 inline-flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3 text-[#F5A623]" /> Upload .SDF/.MOL/.MOL2
                <input type="file" accept=".sdf,.mol,.mol2" className="hidden" onChange={handleFileUpload} />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <select
                value={resolverMode}
                onChange={(e) => setResolverMode(e.target.value as 'AUTO' | MoleculeSourceType)}
                className="ws-select px-2 py-1 text-[11px]"
              >
                <option value="AUTO">Auto Detect</option>
                <option value="API_NAME">API / Name</option>
                <option value="SMILES_INPUT">SMILES</option>
                <option value="PUBCHEM_CID">PubChem CID</option>
                <option value="CAS">CAS Number</option>
                <option value="PMID_LINKED">PubMed ID (PMID)</option>
              </select>
              <input
                value={resolverInput}
                onChange={(e) => setResolverInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleResolve()}
                placeholder="Name (curcumin), SMILES, CID (969516), CAS (458-37-7), or PMID:35124810"
                className="flex-1 min-w-[180px] px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                disabled={resolving || !resolverInput.trim()}
                onClick={() => handleResolve()}
                className="ws-btn-amber px-3 py-1 inline-flex items-center gap-1"
              >
                {resolving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                Resolve
              </button>
            </div>

            {/* PMID Guardrail Candidate Picker */}
            {pmidResult && (
              <div className="ws-well p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-[#F5A623] font-semibold">
                    [PMID LINKED] PMID:{pmidResult.pmid} — {pmidResult.title.slice(0, 72)}
                  </span>
                  <button type="button" onClick={() => setPmidResult(null)} className="text-[#788b9e] hover:text-white">×</button>
                </div>
                <p className="text-[10px] text-[#788b9e]">
                  Guardrail: Structures are never fabricated directly from a PMID. Select a mentioned compound to resolve via PubChem:
                </p>
                {pmidResult.candidates.length === 0 ? (
                  <div className="text-[10px] text-[#f6c465] font-mono">No chemical tags extracted from XML. Enter a compound name or SMILES manually.</div>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {pmidResult.candidates.map((c) => (
                      <button
                        key={`${c.kind}-${c.name}`}
                        type="button"
                        onClick={() => handleResolve(c.name, 'API_NAME', pmidResult.pmid)}
                        className="px-2 py-0.5 text-[10px] font-mono border border-[#266b51] bg-[#102a21] text-[#6ee0b0] hover:border-[#F5A623]"
                      >
                        {c.name} <span className="opacity-70">[{c.kind}]</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive 2D / 3D Structure Viewport */}
          <MoleculeViewport
            molecule={activeMol}
            rdkitSvg={rdkitAnalysis?.svg2d}
            rdkitVersion={rdkitState.version}
            onFetch3d={handleFetch3d}
            fetching3d={fetching3d}
          />

          {/* SMILES Editor & Salt Builder */}
          <div className="ws-panel p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263340] pb-1.5">
              <span className="ws-title-font text-[11px] uppercase tracking-wider text-[#e4ebf2] inline-flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-[#F5A623]" /> SMILES Editor &amp; Salt Builder
              </span>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex border border-[#263340] bg-[#0b1016]">
                  <button
                    type="button"
                    onClick={() => setEditorMode('text')}
                    className={`px-2 py-0.5 text-[9.5px] font-mono ${editorMode === 'text' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'}`}
                  >
                    Text SMILES
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('sketch')}
                    className={`px-2 py-0.5 text-[9.5px] font-mono ${editorMode === 'sketch' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'}`}
                  >
                    Visual Sketcher
                  </button>
                </div>
                {activeMol.parent_mol_id && (
                  <span className="ws-tag text-[#F5A623] border-[#6b4d16] bg-[#241a09]">
                    PARENT: {activeMol.parent_mol_id}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <div className="sm:col-span-1">
                <label className="block text-[9.5px] font-mono text-[#788b9e] mb-0.5">ENTITY NAME</label>
                <input
                  value={editorName}
                  onChange={(e) => setEditorName(e.target.value)}
                  className="w-full px-2 py-1 text-[11px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[9.5px] font-mono text-[#788b9e] mb-0.5">CANONICAL / EDITABLE SMILES</label>
                <input
                  value={editorSmiles}
                  onChange={(e) => setEditorSmiles(e.target.value)}
                  className="w-full px-2 py-1 text-[11px] font-mono"
                />
              </div>
            </div>

            {editorMode === 'sketch' && (
              <MoleculeSketcher smiles={editorSmiles} onChangeSmiles={(s) => setEditorSmiles(s)} />
            )}

            {/* Comprehensive Fragment & Salt Builder Toolbar */}
            <div className="ws-well p-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <input
                  value={fragSearch}
                  onChange={(e) => setFragSearch(e.target.value)}
                  placeholder="Filter groups, rings, salts, co-formers…"
                  className="flex-1 min-w-[160px] px-2 py-0.5 text-[10px] font-mono"
                />
                <div className="inline-flex border border-[#263340] bg-[#0b1016]">
                  <button
                    type="button"
                    onClick={() => setAppendMode('attach')}
                    title="Attach fragment directly to SMILES chain"
                    className={`px-1.5 py-0.5 text-[9px] font-mono ${appendMode === 'attach' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'}`}
                  >
                    Attach
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppendMode('dot')}
                    title="Add as separate dot-separated ingredient / co-former"
                    className={`px-1.5 py-0.5 text-[9px] font-mono ${appendMode === 'dot' ? 'bg-[#72dce5] text-[#081d22] font-bold' : 'text-[#788b9e] hover:text-white'}`}
                  >
                    Separate ( . )
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleUndoSmiles}
                  disabled={smilesHistory.length === 0}
                  className="px-1.5 py-0.5 text-[9px] font-mono bg-[#10171f] border border-[#263340] text-[#b5c3d1] hover:border-[#F5A623] disabled:opacity-40"
                >
                  Undo{smilesHistory.length ? ` (${smilesHistory.length})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => applyEditorSmiles('')}
                  className="px-1.5 py-0.5 text-[9px] font-mono bg-[#10171f] border border-[#263340] text-[#d15b6a] hover:border-[#d15b6a]"
                >
                  Clear
                </button>
              </div>

              {/* Functional Groups & Building Blocks */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[9px] font-mono uppercase text-[#F5A623] mr-0.5">GROUPS ({filteredGroups.length}):</span>
                  {FG_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFgCategory(cat)}
                      className={`px-1.5 py-0.5 text-[8.5px] font-mono border ${
                        fgCategory === cat
                          ? 'bg-[#241a09] border-[#F5A623] text-[#F5A623] font-bold'
                          : 'bg-[#0d141b] border-[#263340] text-[#788b9e] hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 max-h-[88px] overflow-y-auto pr-0.5">
                  {filteredGroups.map((g) => (
                    <button
                      key={`${g.category}-${g.label}`}
                      type="button"
                      title={`${g.hint} (${g.add})`}
                      onClick={() => handleAppendGroup(g.add)}
                      className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#10171f] border border-[#263340] text-[#b5c3d1] hover:border-[#F5A623] hover:text-white"
                    >
                      {g.label}
                    </button>
                  ))}
                  {filteredGroups.length === 0 && (
                    <span className="text-[9.5px] font-mono text-[#788b9e]">No matching functional groups.</span>
                  )}
                </div>
              </div>

              {/* Salts, Counterions & Co-crystal Co-formers */}
              <div className="space-y-1 pt-1 border-t border-[#263340]">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[9px] font-mono uppercase text-[#72dce5] mr-0.5">SALTS &amp; CO-FORMERS ({filteredSalts.length}):</span>
                  {SALT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSaltCategory(cat)}
                      className={`px-1.5 py-0.5 text-[8.5px] font-mono border ${
                        saltCategory === cat
                          ? 'bg-[#0B2A30] border-[#72dce5] text-[#72dce5] font-bold'
                          : 'bg-[#0d141b] border-[#263340] text-[#788b9e] hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1 max-h-[78px] overflow-y-auto pr-0.5">
                  {filteredSalts.map((salt) => (
                    <button
                      key={salt.id}
                      type="button"
                      title={`${salt.counterionName} · ${salt.smilesFragment}`}
                      onClick={() => handleAddSalt(salt)}
                      className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5] hover:border-[#F5A623] hover:text-[#fde68a]"
                    >
                      {salt.label}
                    </button>
                  ))}
                  {filteredSalts.length === 0 && (
                    <span className="text-[9.5px] font-mono text-[#788b9e]">No matching salts or co-formers.</span>
                  )}
                </div>
              </div>

              {/* Free-Form Custom Ingredient / Counterion / Co-former Builder */}
              <div className="pt-1 border-t border-[#263340] flex flex-wrap items-center gap-1.5">
                <span className="text-[9px] font-mono uppercase text-[#788b9e]">CUSTOM:</span>
                <input
                  value={customIngName}
                  onChange={(e) => setCustomIngName(e.target.value)}
                  placeholder="Name (e.g. Piperine)"
                  className="w-32 px-1.5 py-0.5 text-[10px]"
                />
                <input
                  value={customIngSmiles}
                  onChange={(e) => setCustomIngSmiles(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddCustomIngredient()}
                  placeholder="Fragment SMILES (e.g. O=C(C=CC=Cc1ccc2c(c1)OCO2)N1CCCCC1)"
                  className="flex-1 min-w-[150px] px-1.5 py-0.5 text-[10px] font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddCustomIngredient}
                  disabled={!customIngSmiles.trim()}
                  className="px-2 py-0.5 text-[9.5px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5] hover:border-[#F5A623] disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Ingredient
                </button>
              </div>
            </div>

            {activeMol.validation_warnings.length > 0 && (
              <div className="space-y-1">
                {activeMol.validation_warnings.map((w, i) => (
                  <div key={i} className={`px-2 py-1 text-[10px] font-mono ${w.severity === 'VIOLATION' ? 'ws-chip-err' : 'ws-chip-warn'}`}>
                    [{w.severity}] {w.message}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => handleSaveNewEntity()}
                className="ws-btn-amber px-3 py-1.5 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Save as New Entity ({nextMolId(entities)})
              </button>
              <button
                type="button"
                onClick={() => {
                  const rd = rdkitState.status === 'READY' ? rdkitAnalyzeSmiles(editorSmiles.trim()) : null;
                  const updated = buildMoleculeEntity({
                    molId: activeMol.mol_id,
                    version: activeMol.version + 1,
                    parentMolId: activeMol.parent_mol_id,
                    sourceType: 'DE_NOVO_USER_DESIGN',
                    role: activeMol.role_classification,
                    linkedPsId: lockedScope.psId,
                    smiles: rd?.canonicalSmiles || editorSmiles.trim(),
                    commonName: editorName.trim() || activeMol.identity.common_name,
                    inchi: rd?.inchi || undefined,
                    inchikey: rd?.inchikey || undefined,
                    propOverrides: rd?.descriptors || undefined,
                    matchStatus: 'NOVEL / UNLISTED',
                    nameProvenance: 'ESTIMATED',
                    linkedPmids: activeMol.linked_pmids,
                    indicationNotes: activeMol.indication_notes,
                  });
                  commitEntities(entities.map((e) => (e.mol_id === activeMol.mol_id ? updated : e)), activeMol.mol_id);
                  setBanner({
                    kind: 'ok',
                    text: `Updated ${activeMol.mol_id} to v${updated.version} (${rd ? `RDKit WASM v${rd.version} canonicalized` : 'JS fallback canonicalized'}).`,
                  });
                }}
                className="ws-btn px-3 py-1.5"
              >
                Update {activeMol.mol_id} (v{activeMol.version + 1})
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN — Pinned Phosphor-Slate Summary + 5 Tabbed Panels */}
        <div className="lg:col-span-6 space-y-2">
          {/* Pinned #0B2A30 Phosphor-Slate Identity Card */}
          <div className="ws-summary-phosphor p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="ws-phosphor-label">{activeMol.mol_id} · {activeMol.identity.common_name}</span>
                <span className="ws-tag text-[#F5A623] border-[#6b4d16] bg-[#241a09]">
                  {ROLE_LABELS[activeMol.role_classification]}
                </span>
                <span className={`px-1.5 py-0.5 text-[9.5px] font-mono font-bold ${
                  activeMol.identity.match_status === 'EXACT MATCH' ? 'ws-chip-ok' :
                  activeMol.identity.match_status === 'KNOWN ANALOG' ? 'ws-chip-warn' : 'ws-chip-err'
                }`}>
                  {activeMol.identity.match_status}
                </span>
              </div>
              <span className="text-[9.5px] font-mono text-[#72dce5]">
                {activeMol.source_type}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] font-mono border-t border-[#19515a] pt-2">
              <div><span className="text-[#788b9e] block text-[9px]">FORMULA</span><strong>{activeMol.identity.formula}</strong></div>
              <div><span className="text-[#788b9e] block text-[9px]">MW (g/mol)</span><strong>{activeMol.props.mw}</strong></div>
              <div><span className="text-[#788b9e] block text-[9px]">INCHIKEY</span><strong className="truncate block" title={activeMol.identity.inchikey}>{activeMol.identity.inchikey}</strong></div>
              <div><span className="text-[#788b9e] block text-[9px]">PUBCHEM CID</span><strong>{activeMol.identity.pubchem_cid || 'UNLISTED'}</strong></div>
            </div>

            <div className="text-[10px] font-mono text-[#b5c3d1] bg-[#081d22] border border-[#19515a] px-2 py-1 truncate" title={activeMol.identity.canonical_smiles}>
              SMILES: <span className="text-[#72dce5]">{activeMol.identity.canonical_smiles}</span>
            </div>

            <div className="text-[9.5px] text-[#8fa9b3] leading-snug">
              <strong>Provenance Notice:</strong> Descriptors &amp; rule checks are <span className="text-[#6ee0b0]">COMPUTED</span> deterministically; ADME, formulation cues, SA route notes, and edited compound names are <span className="text-[#f6c465]">ESTIMATED</span>. Confirm polymorphs, salt solubility, and toxicity experimentally.
            </div>
          </div>

          {/* Inspector Tab Bar */}
          <div className="ws-panel p-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1 border-b border-[#263340] pb-2">
              {([
                { id: 'chem' as const, label: 'Chemistry & Props' },
                { id: 'adme' as const, label: 'ADME & Role' },
                { id: 'market' as const, label: 'Market & Novelty' },
                { id: 'synth' as const, label: 'Synthesis & Mfg' },
                { id: 'compare' as const, label: `Compare (${entities.length})` },
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`px-2.5 py-1 text-[10.5px] font-mono border rounded-[2px] transition ${
                    inspectorTab === t.id
                      ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                      : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Chemistry & Props */}
            {inspectorTab === 'chem' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-[#788b9e]">Physicochemical Descriptors</span>
                  <span className={`px-1.5 py-0.5 text-[9px] font-mono ${provChip(activeMol.provenance.props)}`}>COMPUTED</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 text-[10.5px] font-mono">
                  {[
                    ['MW', `${activeMol.props.mw}`],
                    ['Exact Mass', `${activeMol.props.exact_mass}`],
                    ['cLogP', `${activeMol.props.clogp}`],
                    ['TPSA (Å²)', `${activeMol.props.tpsa}`],
                    ['HBD', `${activeMol.props.hbd}`],
                    ['HBA', `${activeMol.props.hba}`],
                    ['Rot. Bonds', `${activeMol.props.rotatable_bonds}`],
                    ['Fsp3', `${activeMol.props.fraction_csp3}`],
                    ['Arom. Rings', `${activeMol.props.aromatic_rings}`],
                    ['Molar Ref.', `${activeMol.props.molar_refractivity}`],
                    ['Charge', `${activeMol.props.formal_charge}`],
                    ['Heavy Atoms', `${activeMol.props.heavy_atoms}`],
                  ].map(([k, v]) => (
                    <div key={k} className="ws-well px-2 py-1.5">
                      <div className="text-[9px] text-[#788b9e]">{k}</div>
                      <div className="font-semibold text-[#e4ebf2]">{v}</div>
                    </div>
                  ))}
                </div>

                {/* Drug-Likeness Rules */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-[#788b9e]">Drug-Likeness &amp; Structural Alerts</div>
                  {activeMol.drug_likeness.map((r) => (
                    <div key={r.name} className="flex items-center justify-between gap-2 ws-well px-2.5 py-1.5 text-[11px] font-mono">
                      <div>
                        <span className="font-semibold text-[#e4ebf2]">{r.name}</span>
                        <span className="text-[10px] text-[#788b9e] ml-2">{r.detail}</span>
                      </div>
                      <span className={`px-1.5 py-0.5 text-[9.5px] font-bold shrink-0 ${statusChip(r.status)}`}>{r.status}</span>
                    </div>
                  ))}
                  {activeMol.pains_brenk_alerts.length > 0 ? (
                    activeMol.pains_brenk_alerts.map((al, i) => (
                      <div key={i} className="px-2.5 py-1 text-[10px] font-mono ws-chip-warn">{al}</div>
                    ))
                  ) : (
                    <div className="px-2.5 py-1 text-[10px] font-mono ws-chip-ok">PAINS / Brenk Screening: 0 heuristic alerts triggered [PASS]</div>
                  )}
                </div>

                {/* Formulation Cues */}
                <div className="ws-well p-2.5 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase text-[#72dce5]">Formulation Cues</span>
                    <span className="px-1.5 py-0.5 text-[9px] font-mono ws-chip-warn">ESTIMATED</span>
                  </div>
                  <div><strong>Ionizable Hint:</strong> {activeMol.formulation_cues.ionizable_hint}</div>
                  <div><strong>pH / Solubility:</strong> {activeMol.formulation_cues.ph_solubility_note}</div>
                  <div><strong>Carrier Fit:</strong> {activeMol.formulation_cues.carrier_hint}</div>
                  <div className="pt-1 border-t border-[#263340] text-[10px] font-mono text-[#f6c465]">
                    WET-LAB / ASSAY REQUIRED: {activeMol.formulation_cues.wet_lab_required.join(' · ')}
                  </div>
                </div>

                {/* Experimental Wet-Lab Evidence Logger (DSC / PXRD / Solubility) */}
                <div className="ws-well p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-[#72dce5]">
                      Experimental Wet-Lab Evidence (Solubility · DSC · PXRD)
                    </span>
                    <span className={`px-1.5 py-0.5 text-[9px] font-mono font-bold ${hasWetLabData ? 'ws-chip-ok' : 'ws-chip-warn'}`}>
                      {hasWetLabData ? 'WET-LAB LOGGED' : 'WET_LAB_REQUIRED'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">SOLUBILITY (mg/mL)</label>
                      <input
                        value={activeMol.wet_lab_evidence?.aqueous_solubility_mg_ml || ''}
                        onChange={(e) => handleUpdateWetLab({ aqueous_solubility_mg_ml: e.target.value })}
                        placeholder="e.g. 0.42"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">MEDIA pH</label>
                      <input
                        value={activeMol.wet_lab_evidence?.solubility_ph || ''}
                        onChange={(e) => handleUpdateWetLab({ solubility_ph: e.target.value })}
                        placeholder="e.g. 6.8"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">TEMP (°C)</label>
                      <input
                        value={activeMol.wet_lab_evidence?.solubility_temp_c || ''}
                        onChange={(e) => handleUpdateWetLab({ solubility_temp_c: e.target.value })}
                        placeholder="e.g. 37"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">DSC MELT (°C)</label>
                      <input
                        value={activeMol.wet_lab_evidence?.melting_point_c || ''}
                        onChange={(e) => handleUpdateWetLab({ melting_point_c: e.target.value })}
                        placeholder="e.g. 183.2"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">POLYMORPH / FORM</label>
                      <input
                        value={activeMol.wet_lab_evidence?.polymorph_form || ''}
                        onChange={(e) => handleUpdateWetLab({ polymorph_form: e.target.value })}
                        placeholder="e.g. Form I / Salt"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">PXRD 2θ PEAKS (°)</label>
                      <input
                        value={activeMol.wet_lab_evidence?.pxrd_2theta_peaks || ''}
                        onChange={(e) => handleUpdateWetLab({ pxrd_2theta_peaks: e.target.value })}
                        placeholder="e.g. 8.9, 12.2, 17.3, 21.1"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">HYGROSCOPICITY</label>
                      <select
                        value={activeMol.wet_lab_evidence?.hygroscopicity || ''}
                        onChange={(e) =>
                          handleUpdateWetLab({
                            hygroscopicity: (e.target.value || undefined) as NonNullable<Module2Molecule['wet_lab_evidence']>['hygroscopicity'],
                          })
                        }
                        className="w-full px-1.5 py-1 text-[10px]"
                      >
                        <option value="">Select…</option>
                        <option value="Non-hygroscopic">Non-hygroscopic</option>
                        <option value="Slightly">Slightly</option>
                        <option value="Moderately">Moderately</option>
                        <option value="Deliquescent">Deliquescent</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">LAB NOTES / LOT #</label>
                      <input
                        value={activeMol.wet_lab_evidence?.notes || ''}
                        onChange={(e) => handleUpdateWetLab({ notes: e.target.value })}
                        placeholder="e.g. Confirmed via shake-flask + HPLC"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">VERIFIED BY</label>
                      <input
                        value={activeMol.wet_lab_evidence?.verified_by || ''}
                        onChange={(e) => handleUpdateWetLab({ verified_by: e.target.value })}
                        placeholder="Initials / Lab"
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[8.5px] text-[#788b9e] mb-0.5">DATE</label>
                      <input
                        type="date"
                        value={activeMol.wet_lab_evidence?.verified_date || ''}
                        onChange={(e) => handleUpdateWetLab({ verified_date: e.target.value })}
                        className="w-full px-1.5 py-1 text-[10px]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: ADME & Role */}
            {inspectorTab === 'adme' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-[#788b9e]">ADME Triage Tiles</span>
                  <span className="px-1.5 py-0.5 text-[9px] font-mono ws-chip-warn">ESTIMATED</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px] font-mono">
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">GI ABSORPTION</div><strong className={activeMol.adme.gi_absorption === 'High' ? 'text-[#6ee0b0]' : 'text-[#f6c465]'}>{activeMol.adme.gi_absorption}</strong></div>
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">BBB PERMEABILITY</div><strong>{activeMol.adme.bbb_permeability}</strong></div>
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">P-GP SUBSTRATE</div><strong>{activeMol.adme.pgp_substrate}</strong></div>
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">ESOL LogS</div><strong>{activeMol.adme.log_s}</strong><div className="text-[9px] text-[#72dce5]">{activeMol.adme.solubility_class}</div></div>
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">BIOAVAIL. SCORE</div><strong className="text-[#F5A623]">{activeMol.adme.bioavailability_score}</strong></div>
                  <div className="ws-well p-2"><div className="text-[9px] text-[#788b9e]">CYP FLAGS</div><strong className="text-[10px]">{activeMol.adme.cyp_flags.length ? activeMol.adme.cyp_flags.join(', ') : 'None flagged'}</strong></div>
                </div>

                {/* Quantitative QSAR Triage Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px] font-mono">
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#788b9e]">QED DESIRABILITY</div>
                    <strong className={pkaReport.qsar.qedScore >= 0.6 ? 'text-[#6ee0b0]' : 'text-[#F5A623]'}>{pkaReport.qsar.qedScore.toFixed(2)}</strong>
                    <span className="text-[9px] text-[#788b9e]"> / 1.00</span>
                  </div>
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#788b9e]">CNS MPO SCORE</div>
                    <strong className={pkaReport.qsar.cnsMpo >= 4 ? 'text-[#6ee0b0]' : 'text-[#b5c3d1]'}>{pkaReport.qsar.cnsMpo.toFixed(1)}</strong>
                    <span className="text-[9px] text-[#788b9e]"> / 6.0</span>
                  </div>
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#788b9e]">ESOL INTRINSIC (mg/mL)</div>
                    <strong className="text-[#72dce5]">{pkaReport.qsar.esolMgMl}</strong>
                  </div>
                  <div className="ws-well p-2">
                    <div className="text-[8.5px] text-[#788b9e]">BOILED-EGG ZONE</div>
                    <strong className="text-[9.5px] text-[#e4ebf2]">{pkaReport.qsar.boiledEggZone}</strong>
                  </div>
                </div>

                {/* Henderson-Hasselbalch pKa / Microspecies & LogD(pH) Profile */}
                <div className="ws-well p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-[#72dce5]">
                      pKa Microspecies &amp; LogD(pH) Profile · {pkaReport.dominantType}
                    </span>
                    <span className="px-1.5 py-0.5 text-[8.5px] font-mono ws-chip-warn">
                      HENDERSON–HASSELBALCH · ESTIMATED
                    </span>
                  </div>

                  {(() => {
                    const W = 440, H = 128, padL = 32, padR = 32, padT = 10, padB = 22;
                    const pw = W - padL - padR;
                    const ph = H - padT - padB;
                    const xOf = (p: number) => padL + ((p - 1) / 11) * pw;
                    const yNeutral = (pct: number) => padT + (1 - pct / 100) * ph;
                    const minLd = Math.min(-2, ...pkaReport.curve.map((pt) => pt.logD));
                    const maxLd = Math.max(6, ...pkaReport.curve.map((pt) => pt.logD));
                    const yLogD = (ld: number) => padT + (1 - (ld - minLd) / Math.max(1, maxLd - minLd)) * ph;

                    const neutralPath = pkaReport.curve
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xOf(pt.ph).toFixed(1)},${yNeutral(pt.neutralPct).toFixed(1)}`)
                      .join(' ');
                    const logDPath = pkaReport.curve
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xOf(pt.ph).toFixed(1)},${yLogD(pt.logD).toFixed(1)}`)
                      .join(' ');

                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block bg-[#0b1016] border border-[#263340]">
                        {[0, 50, 100].map((v) => (
                          <line key={v} x1={padL} y1={yNeutral(v)} x2={W - padR} y2={yNeutral(v)} stroke="rgba(45,58,72,0.45)" strokeWidth="0.7" />
                        ))}
                        {[1.2, 5.5, 6.8, 7.4].map((mark) => (
                          <line key={mark} x1={xOf(mark)} y1={padT} x2={xOf(mark)} y2={H - padB} stroke="rgba(245,166,35,0.28)" strokeWidth="0.8" strokeDasharray="2 2" />
                        ))}
                        <path d={neutralPath} fill="none" stroke="#F5A623" strokeWidth="1.9" />
                        <path d={logDPath} fill="none" stroke="#72dce5" strokeWidth="1.6" strokeDasharray="4 2.5" />
                        {[1, 3, 5, 7, 9, 11].map((p) => (
                          <text key={p} x={xOf(p)} y={H - 7} textAnchor="middle" fontSize="8" fill="#788b9e" fontFamily="IBM Plex Mono, monospace">
                            pH {p}
                          </text>
                        ))}
                        <text x={padL - 4} y={yNeutral(100) + 3} textAnchor="end" fontSize="7.5" fill="#F5A623" fontFamily="IBM Plex Mono, monospace">100%</text>
                        <text x={padL - 4} y={yNeutral(0) + 3} textAnchor="end" fontSize="7.5" fill="#F5A623" fontFamily="IBM Plex Mono, monospace">0%</text>
                        <text x={W - padR + 4} y={yLogD(maxLd) + 3} textAnchor="start" fontSize="7.5" fill="#72dce5" fontFamily="IBM Plex Mono, monospace">{maxLd.toFixed(0)}</text>
                        <text x={W - padR + 4} y={yLogD(minLd) + 3} textAnchor="start" fontSize="7.5" fill="#72dce5" fontFamily="IBM Plex Mono, monospace">{minLd.toFixed(0)}</text>
                      </svg>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono text-[#788b9e]">
                    <span><strong className="text-[#F5A623]">— % Neutral</strong> &nbsp;|&nbsp; <strong className="text-[#72dce5]">-- LogD(pH)</strong></span>
                    <span>
                      Acid pKa: <strong className="text-[#e4ebf2]">{pkaReport.primaryAcidPka ?? '—'}</strong> · Base pKa: <strong className="text-[#e4ebf2]">{pkaReport.primaryBasePka ?? '—'}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[9.5px] font-mono">
                    {[
                      { label: 'Gastric pH 1.2', pt: pkaReport.highlights.ph12 },
                      { label: 'Duodenal pH 5.5', pt: pkaReport.highlights.ph55 },
                      { label: 'Intestinal pH 6.8', pt: pkaReport.highlights.ph68 },
                      { label: 'Plasma pH 7.4', pt: pkaReport.highlights.ph74 },
                    ].map(({ label, pt }) => (
                      <div key={label} className="bg-[#0d141b] border border-[#263340] px-2 py-1">
                        <div className="text-[8px] text-[#788b9e]">{label}</div>
                        <div className="text-[#e4ebf2]">LogD <strong>{pt.logD}</strong> · {pt.ionizedPct}% ion.</div>
                      </div>
                    ))}
                  </div>

                  {pkaReport.sites.length > 0 ? (
                    <div className="space-y-0.5 text-[9.5px] text-[#b5c3d1]">
                      {pkaReport.sites.map((st, i) => (
                        <div key={i}>
                          • <strong className="font-mono text-[#F5A623]">{st.group}</strong> ({st.kind}, pKa ≈ {st.pka}) — {st.note}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[9.5px] font-mono text-[#788b9e]">
                      No strong ionizable groups detected — LogD remains approximately equal to cLogP across pH 1.2–12.0.
                    </div>
                  )}
                </div>

                <div className="ws-well p-2.5 space-y-2">
                  <div className="text-[10px] font-mono uppercase text-[#72dce5]">Final Role &amp; Indication Disposition</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[9.5px] font-mono text-[#788b9e] mb-0.5">ASSIGNED ROLE</label>
                      <select
                        value={activeMol.role_classification}
                        onChange={(e) => handleUpdateRoleOrNote({ role_classification: e.target.value as MoleculeRole })}
                        className="w-full px-2 py-1 text-xs"
                      >
                        <option value="API_DRUG">API / Medicine</option>
                        <option value="BOTANICAL_MARKER">Botanical Marker</option>
                        <option value="EXCIPIENT">Excipient</option>
                        <option value="COFORMER">Co-former</option>
                        <option value="INTERMEDIATE">Intermediate</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-mono text-[#788b9e] mb-0.5">LINKED MODULE 1 SCOPE</label>
                      <div className="px-2 py-1 text-xs font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5]">
                        {lockedScope.psId} · {lockedScope.indication || 'Active Indication'}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-mono text-[#788b9e] mb-0.5">INDICATION / FORMULATION NOTES</label>
                    <textarea
                      rows={2}
                      value={activeMol.indication_notes}
                      onChange={(e) => handleUpdateRoleOrNote({ indication_notes: e.target.value })}
                      className="w-full px-2 py-1 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Market & Novelty */}
            {inspectorTab === 'market' && (
              <div className="space-y-2.5 text-[11px]">
                <div className="ws-summary-phosphor p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="ws-phosphor-label">Rigorous Market &amp; Structural Novelty Audit</span>
                    <button
                      type="button"
                      onClick={() => handleRunNoveltyAudit(Boolean(noveltyAudit))}
                      disabled={noveltyLoading}
                      className="ws-btn-amber px-2.5 py-1 text-[10px] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${noveltyLoading ? 'animate-spin' : ''}`} />
                      {noveltyLoading
                        ? 'Auditing Live DBs…'
                        : noveltyAudit
                          ? 'Re-Run Live Audit'
                          : 'Run Novelty & Market Audit'}
                    </button>
                  </div>
                  <p className="text-[#d5e0eb] text-[10.5px] leading-relaxed">
                    Checks your exact SMILES (including added atoms/functional groups) against <strong>PubChem Exact Match</strong>, <strong>PubChem 2D Similarity (≥85% Tanimoto)</strong>, <strong>PubMed Literature</strong>, and <strong>EBI ChEMBL Clinical Phase</strong>. Separate from Module 1 formulation novelty ({lockedScope.psId}).
                  </p>
                </div>

                {/* Live Audit Result Card */}
                {noveltyAudit && (
                  <div className="space-y-2">
                    <div className="ws-well p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[8.5px] font-mono text-[#788b9e]">DETERMINISTIC SCREENING VERDICT</div>
                          <div className="text-xs font-mono font-bold text-[#F5A623]">{noveltyAudit.verdictLabel}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[8.5px] font-mono text-[#788b9e]">NOVELTY INDEX</div>
                          <div className={`text-lg font-mono font-bold leading-none ${
                            noveltyAudit.noveltyScore >= 75 ? 'text-[#6ee0b0]' : noveltyAudit.noveltyScore >= 45 ? 'text-[#F5A623]' : 'text-[#f28f9b]'
                          }`}>
                            {noveltyAudit.noveltyScore}<span className="text-[10px] text-[#788b9e]">/100</span>
                          </div>
                        </div>
                      </div>

                      {/* Source Status Chips */}
                      <div className="flex flex-wrap gap-1 text-[9px] font-mono">
                        <span className={`px-1.5 py-0.5 ${noveltyAudit.sources.pubchemExact === 'LIVE' ? 'ws-chip-warn' : noveltyAudit.sources.pubchemExact === 'NO_HIT' ? 'ws-chip-ok' : 'ws-tag'}`}>
                          PubChem Exact: {noveltyAudit.sources.pubchemExact === 'LIVE' ? `MATCH (CID ${noveltyAudit.exactPubchemCid})` : noveltyAudit.sources.pubchemExact}
                        </span>
                        <span className={`px-1.5 py-0.5 ${noveltyAudit.sources.pubchemSim === 'LIVE' ? 'ws-chip-warn' : noveltyAudit.sources.pubchemSim === 'NO_HIT' ? 'ws-chip-ok' : 'ws-tag'}`}>
                          2D Analogs ≥{noveltyAudit.similarityThresholdPct}%: {noveltyAudit.similarAnalogCount}
                        </span>
                        <span className={`px-1.5 py-0.5 ${noveltyAudit.sources.pubmed === 'LIVE' ? 'ws-chip-info' : 'ws-chip-ok'}`}>
                          PubMed: {noveltyAudit.pubmedTotalHits.toLocaleString()} hits
                        </span>
                        <span className={`px-1.5 py-0.5 ${noveltyAudit.chemblMaxPhase !== null && noveltyAudit.chemblMaxPhase >= 4 ? 'ws-chip-err' : 'ws-tag'}`}>
                          ChEMBL Phase: {noveltyAudit.chemblMaxPhase !== null ? noveltyAudit.chemblMaxPhase : '—'}
                        </span>
                      </div>

                      <div className="space-y-0.5 text-[10px] text-[#d5e0eb] border-t border-[#263340] pt-1.5">
                        {noveltyAudit.rationale.map((r, i) => (
                          <div key={i}>• {r}</div>
                        ))}
                      </div>
                      <div className="text-[9px] font-mono text-[#f6c465]">
                        ⚠ Preliminary screening only — NOT legal Freedom-to-Operate (FTO) or patentability advice. Confirm Markush claims in SciFinder/Reaxys/Espacenet.
                      </div>
                    </div>

                    {/* Closest Known PubChem Analogs Table */}
                    {noveltyAudit.analogs.length > 0 && (
                      <div className="ws-well p-2.5 space-y-1.5">
                        <div className="text-[10px] font-mono uppercase text-[#72dce5]">
                          Closest Market / PubChem Structural Neighbors (≥{noveltyAudit.similarityThresholdPct}% Tanimoto)
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[9.5px] font-mono text-left">
                            <thead>
                              <tr className="text-[#788b9e] border-b border-[#263340]">
                                <th className="py-1 pr-2">CID</th>
                                <th className="py-1 pr-2">Compound Name</th>
                                <th className="py-1 pr-2">Formula</th>
                                <th className="py-1 text-right">MW</th>
                              </tr>
                            </thead>
                            <tbody>
                              {noveltyAudit.analogs.map((a) => (
                                <tr key={a.cid} className="border-b border-[#263340]/60">
                                  <td className="py-1 pr-2">
                                    <a href={a.pubchemUrl} target="_blank" rel="noreferrer" className="text-[#72dce5] hover:text-[#F5A623] inline-flex items-center gap-0.5">
                                      {a.cid}{a.cid === noveltyAudit.exactPubchemCid ? '★' : ''} <ArrowUpRight className="w-2.5 h-2.5" />
                                    </a>
                                  </td>
                                  <td className="py-1 pr-2 text-[#e4ebf2] max-w-[180px] truncate" title={a.title}>{a.title}</td>
                                  <td className="py-1 pr-2 text-[#b5c3d1]">{a.formula}</td>
                                  <td className="py-1 text-right text-[#b5c3d1]">{a.mw || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Top Recent PubMed Literature */}
                    {noveltyAudit.papers.length > 0 && (
                      <div className="ws-well p-2.5 space-y-1">
                        <div className="text-[10px] font-mono uppercase text-[#6ee0b0]">
                          Recent PubMed Literature ({noveltyAudit.pubmedTotalHits.toLocaleString()} total)
                        </div>
                        {noveltyAudit.papers.map((p) => (
                          <a
                            key={p.pmid}
                            href={p.pubmedUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block text-[10px] text-[#d5e0eb] hover:text-[#F5A623] border-b border-[#263340]/50 py-1"
                          >
                            <span className="font-mono text-[#72dce5]">[{p.year}]</span> {p.title}{' '}
                            <span className="text-[#788b9e] font-mono">({p.journal} · PMID {p.pmid})</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <a
                    href={noveltyAudit?.links.pubchem || (activeMol.identity.pubchem_cid ? `https://pubchem.ncbi.nlm.nih.gov/compound/${activeMol.identity.pubchem_cid}` : `https://pubchem.ncbi.nlm.nih.gov/#query=${qName}`)}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#6ee0b0]"
                  >
                    Verify on PubChem <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.pubmed || `https://pubmed.ncbi.nlm.nih.gov/?term=${qName}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#72dce5]"
                  >
                    Verify on PubMed <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.googleScholar || `https://scholar.google.com/scholar?q=${qName}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#F5A623]"
                  >
                    Verify on Google Scholar <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.googlePatents || `https://patents.google.com/?q=${qName}+${qSmi.slice(0, 24)}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#b5c3d1]"
                  >
                    Google Patents <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.espacenet || `https://worldwide.espacenet.com/patent/search?q=${qName}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#b5c3d1]"
                  >
                    Espacenet (EPO) <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.wipo || `https://patentscope.wipo.int/search/en/search.jsf?queryString=${qName}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#b5c3d1]"
                  >
                    WIPO PATENTSCOPE <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={noveltyAudit?.links.clinicalTrials || `https://clinicaltrials.gov/search?term=${qName}`}
                    target="_blank" rel="noreferrer"
                    className="ws-btn px-3 py-1.5 flex items-center justify-between text-[#72dce5] sm:col-span-2"
                  >
                    ClinicalTrials.gov (Active Market Pipeline) <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="ws-well p-2.5 text-[10.5px] text-[#b5c3d1]">
                  <strong>Prior-Art Screening Note:</strong> Current entity match tier is{' '}
                  <span className="font-mono text-[#F5A623]">{activeMol.identity.match_status}</span>.
                  {activeMol.parent_mol_id ? ` Forked from ${activeMol.parent_mol_id} — compare physicochemical deltas in the Compare tab.` : ' Verify exact stereochemistry and salt patents before filing.'}
                </div>

                {/* Live ChEMBL Assayed Bioactivity Summary */}
                <div className="ws-well p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-[#72dce5]">
                      ChEMBL Assayed Bioactivity
                    </span>
                    <span className={`px-1.5 py-0.5 text-[9px] font-mono ${
                      chemblLoading ? 'ws-chip-warn' : chemblData ? 'ws-chip-ok' : 'border border-[#263340] text-[#788b9e]'
                    }`}>
                      {chemblLoading ? 'QUERYING…' : chemblData ? 'CHEMBL LIVE' : 'NO HIT / OFFLINE'}
                    </span>
                  </div>

                  {chemblLoading ? (
                    <div className="text-[10.5px] font-mono text-[#788b9e]">
                      Fetching assayed IC50 / Ki / EC50 counts and target families from EBI ChEMBL…
                    </div>
                  ) : chemblData ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px] font-mono">
                        <a
                          href={chemblData.chemblUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-[#0B2A30] border border-[#19515a] px-2 py-1.5 hover:border-[#F5A623]"
                        >
                          <div className="text-[8.5px] text-[#788b9e]">CHEMBL ID</div>
                          <strong className="text-[#72dce5] inline-flex items-center gap-0.5">
                            {chemblData.chemblId} <ArrowUpRight className="w-2.5 h-2.5" />
                          </strong>
                        </a>
                        <div className="bg-[#0d141b] border border-[#263340] px-2 py-1.5">
                          <div className="text-[8.5px] text-[#788b9e]">MAX PHASE</div>
                          <strong className="text-[#F5A623]">
                            {chemblData.maxPhase !== null ? `Phase ${chemblData.maxPhase}` : 'Preclinical'}
                          </strong>
                        </div>
                        <div className="bg-[#0d141b] border border-[#263340] px-2 py-1.5">
                          <div className="text-[8.5px] text-[#788b9e]">IC50</div>
                          <strong className="text-[#6ee0b0]">{chemblData.ic50Count.toLocaleString()}</strong>
                        </div>
                        <div className="bg-[#0d141b] border border-[#263340] px-2 py-1.5">
                          <div className="text-[8.5px] text-[#788b9e]">Ki / EC50</div>
                          <strong className="text-[#e4ebf2]">{chemblData.kiCount.toLocaleString()} / {chemblData.ec50Count.toLocaleString()}</strong>
                        </div>
                        <div className="bg-[#0d141b] border border-[#263340] px-2 py-1.5">
                          <div className="text-[8.5px] text-[#788b9e]">TOTAL ASSAYS</div>
                          <strong className="text-[#e4ebf2]">{chemblData.totalActivities.toLocaleString()}</strong>
                        </div>
                      </div>

                      {chemblData.topTargets.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] font-mono uppercase text-[#788b9e]">Top Assayed Target Families</div>
                          <div className="flex flex-wrap gap-1">
                            {chemblData.topTargets.map((t) => (
                              <span
                                key={t.name}
                                className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#10171f] border border-[#263340] text-[#b5c3d1]"
                              >
                                {t.name} <strong className="text-[#F5A623]">({t.count})</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[10px] font-mono text-[#788b9e]">
                      No exact ChEMBL bioactivity record matched <span className="text-[#b5c3d1]">{activeMol.identity.common_name}</span>. Expected for novel de-novo edits, salts, or unlisted botanical markers.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 4: Synthesis & Mfg */}
            {inspectorTab === 'synth' && (
              <div className="space-y-2.5 text-[11px]">
                <div className="ws-well p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[9.5px] font-mono text-[#788b9e]">SYNTHETIC ACCESSIBILITY (SA SCORE, 1=EASY, 10=HARD)</div>
                    <div className="text-xl font-mono font-bold text-[#F5A623]">
                      {activeMol.synthesis_notes.sa_score} <span className="text-xs text-[#b5c3d1]">/ 10 · {activeMol.synthesis_notes.complexity_label}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="px-2 py-0.5 text-[9.5px] font-mono ws-chip-ok">COMPUTED HEURISTIC</span>
                    <span className="text-[9.5px] font-mono text-[#72dce5]">
                      {retroPlan.stepCount} Step{retroPlan.stepCount === 1 ? '' : 's'} · Est. Overall Yield {retroPlan.overallYieldEstimate}
                    </span>
                  </div>
                </div>

                {/* Proposed Retrosynthetic Route & Chemistry Pathway */}
                <div className="ws-summary-phosphor p-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="ws-phosphor-label">Predicted Route of Synthesis · {retroPlan.routeComplexity}</span>
                    <span className="px-1.5 py-0.5 text-[8.5px] font-mono ws-chip-warn">RETROSYNTHESIS · ESTIMATED</span>
                  </div>

                  {/* Detected Synthetic Handles */}
                  <div className="flex flex-wrap gap-1">
                    {retroPlan.detectedHandles.map((h) => (
                      <span key={h} className="px-1.5 py-0.5 text-[9px] font-mono bg-[#081d22] border border-[#19515a] text-[#72dce5]">
                        {h}
                      </span>
                    ))}
                  </div>

                  {retroPlan.parentAnalogDelta && (
                    <div className="text-[10px] font-mono text-[#fde68a] bg-[#241a09] border border-[#6b4d16] px-2 py-1.5">
                      <strong>Analog Fork Delta:</strong> {retroPlan.parentAnalogDelta}
                    </div>
                  )}

                  {/* Compact Step-by-Step Pathway Chain */}
                  <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono pt-0.5">
                    <span className="px-2 py-0.5 bg-[#0d141b] border border-[#263340] text-[#b5c3d1]">Precursors</span>
                    {retroPlan.steps.map((st) => (
                      <React.Fragment key={st.stepNumber}>
                        <span className="text-[#F5A623]">→</span>
                        <span className="px-2 py-0.5 bg-[#10171f] border border-[#F5A623]/50 text-[#fde68a]">
                          Step {st.stepNumber}: {st.reactionName.split(' (')[0]}
                        </span>
                      </React.Fragment>
                    ))}
                    <span className="text-[#6ee0b0]">→</span>
                    <span className="px-2 py-0.5 bg-[#102a21] border border-[#266b51] text-[#6ee0b0] font-bold">
                      {activeMol.mol_id}
                    </span>
                  </div>
                </div>

                {/* Detailed Chemistry Step Cards */}
                <div className="space-y-2">
                  {retroPlan.steps.map((st) => (
                    <div key={st.stepNumber} className="ws-well p-2.5 space-y-1.5 border-l-2 border-l-[#F5A623]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#F5A623] text-[10.5px]">
                          STEP {st.stepNumber}: {st.reactionName}
                        </span>
                        <span className="px-1.5 py-0.5 text-[9px] font-mono ws-chip-ok">Est. Yield: {st.yieldRange}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-[#d5e0eb]">
                        <div><strong className="text-[#788b9e] font-mono">BOND FORMED:</strong> {st.bondFormed}</div>
                        <div><strong className="text-[#788b9e] font-mono">PRECURSORS:</strong> {st.precursors}</div>
                        <div><strong className="text-[#788b9e] font-mono">REAGENTS:</strong> {st.reagents}</div>
                        <div><strong className="text-[#788b9e] font-mono">CONDITIONS:</strong> {st.conditions}</div>
                      </div>
                      <div className="text-[10px] text-[#b5c3d1]">
                        <strong className="text-[#72dce5] font-mono">WORKUP / PURIFICATION:</strong> {st.workup}
                      </div>
                      <div className="text-[9.5px] text-[#f6c465]">
                        <strong className="font-mono">SELECTIVITY WATCHOUT:</strong> {st.selectivityNote}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="ws-well p-2.5 space-y-1">
                  <div className="text-[10px] font-mono uppercase text-[#f6c465]">ICH Q3C / Q3D / M7 Scale-Up &amp; CMC Risks</div>
                  {retroPlan.cmcRisks.map((r, i) => (
                    <div key={i} className="text-[#d5e0eb] text-[10px]">• {r}</div>
                  ))}
                </div>

                <div className="ws-well p-2.5 space-y-1">
                  <div className="text-[10px] font-mono uppercase text-[#6ee0b0]">Functional-Group Handling &amp; Verification</div>
                  {activeMol.synthesis_notes.handling_flags.map((h, i) => (
                    <div key={i} className="text-[#d5e0eb] text-[10px]">• {h}</div>
                  ))}
                  {activeMol.synthesis_notes.cmc_checks.map((c, i) => (
                    <div key={`c-${i}`} className="text-[#b5c3d1] text-[10px]">• {c}</div>
                  ))}
                </div>

                <div className="text-[9.5px] font-mono text-[#788b9e]">
                  Disclaimer: Proposed pathway is derived deterministically from functional-group disconnections. Verify exact precedence, stereoselectivity, and reagent safety in Reaxys / SciFinder before laboratory execution.
                </div>
              </div>
            )}

            {/* Tab 5: Compare (N) */}
            {inspectorTab === 'compare' && (
              <div className="space-y-2">
                <div className="overflow-x-auto">
                  <table className="w-full text-[10.5px] text-left">
                    <thead>
                      <tr>
                        <th className="py-1.5 pr-2">ID</th>
                        <th className="py-1.5 pr-2">MW</th>
                        <th className="py-1.5 pr-2">cLogP</th>
                        <th className="py-1.5 pr-2">TPSA</th>
                        <th className="py-1.5 pr-2">Ro5</th>
                        <th className="py-1.5 pr-2">SA</th>
                        <th className="py-1.5 pr-2">Role</th>
                        <th className="py-1.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entities.map((e, idx) => {
                        const col = getMolColor(e.mol_id, idx);
                        const lip = e.drug_likeness.find((d) => d.name === 'Lipinski Ro5');
                        return (
                          <tr key={e.mol_id} className="border-b border-[#263340]">
                            <td className="py-1.5 pr-2 font-mono font-bold" style={{ color: col.text }}>
                              {e.mol_id}
                              {e.parent_mol_id && <span className="text-[9px] text-[#788b9e] block">↳ {e.parent_mol_id}</span>}
                            </td>
                            <td className="py-1.5 pr-2">{e.props.mw}</td>
                            <td className="py-1.5 pr-2">{e.props.clogp}</td>
                            <td className="py-1.5 pr-2">{e.props.tpsa}</td>
                            <td className="py-1.5 pr-2">
                              <span className={`px-1 py-0.5 text-[9px] ${statusChip(lip?.status || 'PASS')}`}>
                                {lip?.violations ?? 0}v
                              </span>
                            </td>
                            <td className="py-1.5 pr-2">{e.props.sa_score}</td>
                            <td className="py-1.5 pr-2 text-[9.5px]">{ROLE_LABELS[e.role_classification]}</td>
                            <td className="py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleLockMol(e.mol_id)}
                                className={ledger.locked_mol_id === e.mol_id ? 'ws-chip-ok px-2 py-0.5 text-[9.5px]' : 'ws-btn-amber px-2 py-0.5 text-[9.5px]'}
                              >
                                {ledger.locked_mol_id === e.mol_id ? 'LOCKED' : `Lock ${e.mol_id}`}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Slim Module 2 Status Bar */}
      <div className="bg-[#10171f] border border-[#263340] px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#788b9e]">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            RDKit Engine:{' '}
            <strong className={rdkitState.status === 'READY' ? 'text-[#2ea873]' : rdkitState.status === 'LOADING' ? 'text-[#F5A623]' : 'text-[#f6c465]'}>
              {rdkitState.status === 'READY'
                ? `READY v${rdkitState.version}`
                : rdkitState.status === 'LOADING'
                  ? 'LOADING'
                  : 'JS FALLBACK'}
            </strong>
          </span>
          <span>PubChem: <strong className={pubchemStatus === 'LIVE' ? 'text-[#2ea873]' : 'text-[#F5A623]'}>{pubchemStatus}</strong></span>
          <span>ChEMBL: <strong className={chemblData ? 'text-[#2ea873]' : 'text-[#F5A623]'}>{chemblLoading ? 'QUERYING' : chemblData ? 'LIVE' : 'READY'}</strong></span>
          <span>Active Entity: <strong className="text-[#e4ebf2]">{activeMol.mol_id}</strong></span>
          <span>Provenance: <strong className="text-[#f6c465]">Mixed (Computed/Estimated)</strong></span>
        </div>
        <span>EXP_ID: <strong className="text-[#e4ebf2]">{ledger.experiment_id}</strong></span>
      </div>
    </div>
  );
};
