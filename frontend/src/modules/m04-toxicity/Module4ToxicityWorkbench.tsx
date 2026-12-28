import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FlaskConical,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger, ToxicityAlert } from '../../types/experiment';
import type {
  AdministrationRoute,
  CarrierType,
  ExcipientCategory,
  FormulationExcipient,
  NanoConfig,
  RiskLevel,
  SoloIngredientReport,
} from '../../types/module4';
import {
  buildExcipientInstance,
  CARRIER_META,
  evaluateCustomExcipient,
  evaluateModule4Toxicity,
  evaluateSoloIngredient,
  EXCIPIENT_CATALOG,
  EXTENDED_CARRIER_LIBRARY,
  getRouteMeta,
  ROUTE_CATALOG,
  type ExtendedCarrierProfile,
} from './toxicityEngine';
import { exportAcademicResultPDF } from '../../utils/exporters';
import {
  guessExcipientCategory,
  searchLiveCompounds,
  searchLiveNanoCarrier,
  type LiveCarrierResult,
  type LiveCompoundHit,
} from './liveSearchEngine';
import {
  loadQsarBundle,
  predictQsarSync,
  type AdStatus,
  type QsarModelBundle,
} from './qsarInference';

interface Module4ToxicityWorkbenchProps {
  ledger: ExperimentLedger;
  manualId?: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type LeftTab = 'api' | 'nano' | 'excipients' | 'dose' | 'route' | 'summary';
type RightTab = 'overview' | 'qsar' | 'endpoints' | 'formulation' | 'aop' | 'wetlab';

const STEP_ORDER: LeftTab[] = ['api', 'nano', 'excipients', 'dose', 'route', 'summary'];

const CUSTOM_CATEGORIES: ExcipientCategory[] = [
  'API',
  'Lipid',
  'Surfactant',
  'Polymer',
  'Co-solvent',
  'Preservative',
  'Stabilizer',
  'Targeting Ligand',
  'Herbal Extract',
  'Custom',
];

const levelBadge = (level: RiskLevel) =>
  level === 'HIGH'
    ? 'border-rose-500/60 bg-rose-950/60 text-rose-300'
    : level === 'MODERATE'
      ? 'border-[#F5A623]/60 bg-[#2D1F0B]/80 text-[#F5A623]'
      : 'border-emerald-500/50 bg-emerald-950/55 text-emerald-300';

const barColor = (level: RiskLevel) =>
  level === 'HIGH' ? '#f43f5e' : level === 'MODERATE' ? '#F5A623' : '#10b981';

const GHS_COLORS = ['#dc2626', '#ea580c', '#f59e0b', '#eab308', '#84cc16', '#10b981'];

export const Module4ToxicityWorkbench: React.FC<Module4ToxicityWorkbenchProps> = ({
  ledger,
  manualId = 'MAN-2026-01',
  updateLedger,
}) => {
  const m2List = ledger.module2_molecules || [];
  const m2Mol = useMemo(
    () =>
      m2List.find((m) => m.mol_id === ledger.locked_mol_id) ||
      m2List.find((m) => m.mol_id === ledger.active_mol_id) ||
      m2List[0] ||
      null,
    [m2List, ledger.locked_mol_id, ledger.active_mol_id]
  );

  const m3Context = useMemo(() => {
    const runs = ledger.module3_runs || [];
    const run =
      runs.find((r) => r.run_id === ledger.locked_m3_run_id) ||
      runs.find((r) => r.run_id === ledger.active_m3_run_id) ||
      runs[0] ||
      null;
    if (!run) return { runId: null, hergDg: null, bestDg: null };
    const perTarget = run.results_summary?.per_target_results || [];
    const bestDg = perTarget.length ? Math.min(...perTarget.map((r) => r.affinity_proxy_kcal_mol)) : null;
    const hergIdx = run.target_panels.findIndex((t) =>
      /herg|kcnh2|card/i.test(`${t.gene_or_enzyme} ${t.pdb_or_af_id}`)
    );
    const hergDg = hergIdx >= 0 && perTarget[hergIdx] ? perTarget[hergIdx].affinity_proxy_kcal_mol : null;
    return { runId: run.run_id, hergDg, bestDg };
  }, [ledger.module3_runs, ledger.locked_m3_run_id, ledger.active_m3_run_id]);

  const savedM4 = ledger.module4_assessment || null;

  const [linkedMolId, setLinkedMolId] = useState<string>(savedM4?.linked_mol_id || m2Mol?.mol_id || '');
  const [moleculeName, setMoleculeName] = useState<string>(
    savedM4?.molecule_name || m2Mol?.identity?.common_name || ''
  );
  const [smiles, setSmiles] = useState<string>(
    savedM4?.smiles || m2Mol?.identity?.canonical_smiles || ''
  );
  const [apiSearch, setApiSearch] = useState<string>('');
  const [searchingApi, setSearchingApi] = useState<boolean>(false);
  const [apiHits, setApiHits] = useState<LiveCompoundHit[]>([]);

  const [route, setRoute] = useState<AdministrationRoute>(savedM4?.route || 'ORAL');
  const [nano, setNano] = useState<NanoConfig>(
    savedM4?.nano || {
      carrierType: 'NONE_FREE_API',
      customCarrierName: '',
      particleSizeNm: 140,
      pdi: 0.2,
      zetaPotentialMv: -15,
      pegylated: false,
      biodegradable: true,
      dailyApiDoseMg: 100,
      dosingFrequency: 'QD',
      exposureDuration: 'SUBACUTE',
      patientWeightKg: 70,
    }
  );
  const [excipients, setExcipients] = useState<FormulationExcipient[]>(savedM4?.excipients || []);
  const [excFilter, setExcFilter] = useState<string>('');
  const [searchingExc, setSearchingExc] = useState<boolean>(false);
  const [excHits, setExcHits] = useState<LiveCompoundHit[]>([]);
  const [addExcId, setAddExcId] = useState<string>('tween80');
  const [carrierSearch, setCarrierSearch] = useState<string>('');
  const [searchingCarrier, setSearchingCarrier] = useState<boolean>(false);
  const [liveCarrierResult, setLiveCarrierResult] = useState<LiveCarrierResult | null>(null);
  const [selectedExtCarrierNote, setSelectedExtCarrierNote] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customDraft, setCustomDraft] = useState({
    name: '',
    category: 'Surfactant' as ExcipientCategory,
    smiles: '',
    concPct: 1.0,
    dailyDoseMg: 25,
    hemolysisRisk: false,
    carpaRisk: false,
    biodegradable: true,
  });

  const [soloTargetId, setSoloTargetId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('api');
  const [rightTab, setRightTab] = useState<RightTab>('overview');
  const [banner, setBanner] = useState<string | null>(null);
  const [qsarBundle, setQsarBundle] = useState<QsarModelBundle | null>(null);

  useEffect(() => {
    let active = true;
    loadQsarBundle().then((b) => {
      if (active && b) setQsarBundle(b);
    });
    return () => {
      active = false;
    };
  }, []);

  const qsarReport = useMemo(() => {
    if (!qsarBundle || !smiles.trim()) return null;
    return predictQsarSync(smiles, qsarBundle);
  }, [qsarBundle, smiles]);

  const adBadge = (status: AdStatus) =>
    status === 'IN_DOMAIN'
      ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
      : status === 'BORDERLINE'
        ? 'border-[#F5A623]/60 bg-[#2D1F0B]/80 text-[#F5A623]'
        : 'border-rose-500/60 bg-rose-950/60 text-rose-300';

  const evaluatedExcipients = useMemo(
    () =>
      excipients.map((e) =>
        e.isCustom
          ? evaluateCustomExcipient(e, route, nano.dailyApiDoseMg)
          : buildExcipientInstance(e.id, e.concentrationPct, nano.dailyApiDoseMg, route)
      ),
    [excipients, nano.dailyApiDoseMg, route]
  );

  const assessment = useMemo(
    () =>
      evaluateModule4Toxicity({
        linkedMolId,
        moleculeName,
        smiles,
        route,
        nano,
        excipients: evaluatedExcipients,
        m3HergDg: m3Context.hergDg,
        m3BestDg: m3Context.bestDg,
        m3RunId: m3Context.runId,
      }),
    [linkedMolId, moleculeName, smiles, route, nano, evaluatedExcipients, m3Context]
  );

  // Quick Route Comparison across 5 representative market routes
  const routeCompare = useMemo(() => {
    const sampleRoutes: AdministrationRoute[] = ['ORAL', 'IV', 'TOPICAL', 'OCULAR', 'INHALATION'];
    return sampleRoutes.map((rt) => {
      const ex = excipients.map((e) =>
        e.isCustom ? evaluateCustomExcipient(e, rt, nano.dailyApiDoseMg) : buildExcipientInstance(e.id, e.concentrationPct, nano.dailyApiDoseMg, rt)
      );
      const res = evaluateModule4Toxicity({
        linkedMolId,
        moleculeName,
        smiles,
        route: rt,
        nano,
        excipients: ex,
        m3HergDg: m3Context.hergDg,
        m3BestDg: m3Context.bestDg,
      });
      return { id: rt, label: getRouteMeta(rt).label.split(' ')[0], score: res.composite_risk_score, level: res.composite_level };
    });
  }, [excipients, nano, linkedMolId, moleculeName, smiles, m3Context]);

  // Intermediate stage score (API + Nano without Excipients) for Progression Graph
  const apiPlusNanoScore = useMemo(() => {
    const isNano = CARRIER_META[nano.carrierType].isNano;
    return Math.round(assessment.api_risk_score * (isNano ? 0.6 : 0.85) + assessment.nano_risk_score * (isNano ? 0.4 : 0.15));
  }, [assessment.api_risk_score, assessment.nano_risk_score, nano.carrierType]);

  const soloReport: SoloIngredientReport | null = useMemo(() => {
    if (!soloTargetId) return null;
    if (soloTargetId === '__API__') {
      return evaluateSoloIngredient(
        { type: 'api', name: moleculeName, smiles, dailyDoseMg: nano.dailyApiDoseMg, apiRiskScore: assessment.api_risk_score, alerts: assessment.alerts },
        route
      );
    }
    const found = evaluatedExcipients.find((e) => e.id === soloTargetId);
    if (!found) return null;
    return evaluateSoloIngredient({ type: 'excipient', exc: found }, route);
  }, [soloTargetId, moleculeName, smiles, nano.dailyApiDoseMg, assessment.api_risk_score, assessment.alerts, evaluatedExcipients, route]);

  const activeRouteMeta = useMemo(() => getRouteMeta(route), [route]);
  const activeCarrierLabel =
    nano.carrierType === 'CUSTOM_CARRIER' && nano.customCarrierName?.trim()
      ? nano.customCarrierName.trim()
      : CARRIER_META[nano.carrierType].label;

  const doseMgKg = (nano.dailyApiDoseMg / Math.max(10, nano.patientWeightKg || 70)).toFixed(2);
  const stepIdx = STEP_ORDER.indexOf(leftTab);

  // Live PubChem + ChEMBL name search -> SMILES auto-fill (fixes PubChem CanonicalSMILES rename)
  const handlePubChemSearch = async () => {
    const q = apiSearch.trim();
    if (!q) return;
    setSearchingApi(true);
    setBanner(null);
    setApiHits([]);
    try {
      const hits = await searchLiveCompounds(q);
      if (hits.length === 0) {
        setBanner(`No live match found for "${q}" in PubChem or ChEMBL — try another synonym or paste SMILES manually.`);
        return;
      }
      setApiHits(hits);
      const best = hits[0];
      setMoleculeName(best.name);
      if (best.smiles) setSmiles(best.smiles);
      setLinkedMolId(`${best.source}:${best.sourceId}`);
      setBanner(
        `Found ${hits.length} live hit(s) for "${q}" — loaded "${best.name}" (${best.sourceId}${best.mw !== '—' ? `, MW ${best.mw}` : ''}).`
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Live lookup failed — paste SMILES manually.');
    } finally {
      setSearchingApi(false);
    }
  };

  const applyLiveApiHit = (hit: LiveCompoundHit) => {
    setMoleculeName(hit.name);
    if (hit.smiles) setSmiles(hit.smiles);
    setLinkedMolId(`${hit.source}:${hit.sourceId}`);
    setBanner(`Selected live API "${hit.name}" (${hit.sourceId}${hit.formula !== '—' ? ` · ${hit.formula}` : ''}).`);
  };

  const applyModule2Ligand = (molId: string) => {
    const found = m2List.find((m) => m.mol_id === molId);
    if (!found) return;
    setLinkedMolId(found.mol_id);
    setMoleculeName(found.identity?.common_name || found.mol_id);
    setSmiles(found.identity?.canonical_smiles || '');
    setBanner(`Synced ${found.mol_id} (${found.identity?.common_name || 'Ligand'}) from Module 2.`);
  };

  const addExcipient = () => {
    if (excipients.some((e) => e.id === addExcId)) {
      setBanner('Excipient is already in the formulation.');
      return;
    }
    setExcipients((prev) => [...prev, buildExcipientInstance(addExcId, undefined, nano.dailyApiDoseMg, route)]);
    setBanner(null);
  };

  const addCustomIngredient = () => {
    const name = customDraft.name.trim();
    if (!name) {
      setBanner('Enter a name for the custom ingredient.');
      return;
    }
    const id = `custom_${Date.now().toString().slice(-6)}`;
    const item = evaluateCustomExcipient(
      {
        id,
        name,
        category: customDraft.category,
        concentrationPct: Number(customDraft.concPct) || 0.5,
        dailyDoseMg: Number(customDraft.dailyDoseMg) || 10,
        fdaIidStatus: 'NOVEL',
        riskLevel: 'MODERATE',
        hemolysisRisk: customDraft.hemolysisRisk,
        carpaRisk: customDraft.carpaRisk,
        irritationNote: '',
        maxOralMgHint: 250,
        maxIvMgHint: 25,
        isCustom: true,
        smiles: customDraft.smiles.trim(),
        biodegradable: customDraft.biodegradable,
      },
      route,
      nano.dailyApiDoseMg
    );
    setExcipients((prev) => [...prev, item]);
    setCustomDraft({ name: '', category: 'Surfactant', smiles: '', concPct: 1.0, dailyDoseMg: 25, hemolysisRisk: false, carpaRisk: false, biodegradable: true });
    setShowCustomForm(false);
    setBanner(`Added custom ingredient "${name}" (NOVEL).`);
  };

  const buildUpdatedLedger = (): ExperimentLedger => {
    const legacyAlerts: ToxicityAlert[] = [
      ...assessment.endpoints.slice(0, 5).map((e) => ({
        id: e.id,
        category: e.category,
        pattern: e.label,
        risk: (e.level === 'HIGH' ? 'High' : e.level === 'MODERATE' ? 'Moderate' : 'Low') as 'High' | 'Moderate' | 'Low',
        triggered: e.level !== 'LOW',
        caveat: `${e.rationale} Recommended assay: ${e.wetLabAssay}`,
      })),
      {
        id: 'nanotox-summary',
        category: 'Formulation / Nano',
        pattern: `${activeCarrierLabel} (${route}, ${nano.particleSizeNm} nm, ${nano.zetaPotentialMv} mV)`,
        risk: (assessment.nano_risk_score >= 60 ? 'High' : assessment.nano_risk_score >= 34 ? 'Moderate' : 'Low') as 'High' | 'Moderate' | 'Low',
        triggered: assessment.nano_risk_score >= 34,
        caveat: assessment.nano_factors[0]?.mitigation || 'Confirm ISO 10993-4/5 assays.',
      },
    ];
    return {
      ...ledger,
      m4: legacyAlerts,
      module4_assessment: { ...assessment, qsar_report: qsarReport || undefined, locked_for_downstream: true },
      updated_at: new Date().toISOString(),
    };
  };

  const lockToLedger = () => {
    const next = buildUpdatedLedger();
    updateLedger(() => next);
    setBanner(`Locked ${assessment.assessment_id} (${assessment.composite_level}) to ${ledger.experiment_id} & Result PDF.`);
  };

  const handleExportPDF = () => {
    const next = buildUpdatedLedger();
    updateLedger(() => next);
    exportAcademicResultPDF(next);
    setBanner(`Generated Result PDF with full Module 4 graphs, tables & comparisons for ${ledger.experiment_id}.`);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(assessment, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m4_${ledger.experiment_id}_${assessment.assessment_id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const rows = [
      ['Category', 'Endpoint', 'Risk Score (0-100)', 'Level', 'Provenance', 'Wet-Lab Assay'],
      ...assessment.endpoints.map((e) => [e.category, e.label, String(e.score), e.level, e.provenance, e.wetLabAssay]),
      ...assessment.nano_factors.map((n) => ['Nanotoxicology', `${n.label} (${n.valueLabel})`, String(n.score), n.level, 'RULE_BASED', n.mitigation]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19bench_m4_${ledger.experiment_id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredCatalog = useMemo(
    () => EXCIPIENT_CATALOG.filter((p) => !excFilter.trim() || `${p.name} ${p.category} ${p.irritationNote}`.toLowerCase().includes(excFilter.toLowerCase())),
    [excFilter]
  );

  const matchingBuiltInCarriers = useMemo(() => {
    const q = carrierSearch.trim().toLowerCase();
    if (!q) return [];
    return (Object.keys(CARRIER_META) as CarrierType[]).filter((k) => {
      const m = CARRIER_META[k];
      return `${k} ${m.label} ${m.group} ${m.note}`.toLowerCase().includes(q);
    });
  }, [carrierSearch]);

  const matchingExtendedCarriers = useMemo(() => {
    const q = carrierSearch.trim().toLowerCase();
    if (!q) return [];
    return EXTENDED_CARRIER_LIBRARY.filter((c) =>
      `${c.name} ${c.keywords} ${c.note}`.toLowerCase().includes(q)
    );
  }, [carrierSearch]);

  const applyExtendedCarrier = (ext: ExtendedCarrierProfile) => {
    setNano((n) => ({
      ...n,
      carrierType: ext.baseType,
      customCarrierName: ext.name,
      particleSizeNm: ext.sizeNm,
      pdi: ext.pdi,
      zetaPotentialMv: ext.zetaMv,
      pegylated: ext.pegylated,
      biodegradable: ext.biodegradable,
    }));
    setSelectedExtCarrierNote(`${ext.name} (mapped to ${CARRIER_META[ext.baseType].label}): ${ext.note}`);
    setBanner(`Applied "${ext.name}" physics profile (${ext.sizeNm} nm, ${ext.zetaMv >= 0 ? '+' : ''}${ext.zetaMv} mV, PDI ${ext.pdi}).`);
  };

  const applyLiveCarrierResult = (res: LiveCarrierResult) => {
    setNano((n) => ({
      ...n,
      carrierType: res.baseType,
      customCarrierName: res.query,
      particleSizeNm: res.suggestedSizeNm,
      pdi: res.suggestedPdi,
      zetaPotentialMv: res.suggestedZetaMv,
      pegylated: res.suggestedPegylated,
      biodegradable: res.suggestedBiodegradable,
    }));
    setSelectedExtCarrierNote(res.summaryNote);
    setBanner(
      res.hitCount > 0
        ? `Live carrier "${res.query}" applied — ${res.hitCount.toLocaleString()} Europe PMC safety papers (${res.suggestedSizeNm} nm, ${res.suggestedZetaMv >= 0 ? '+' : ''}${res.suggestedZetaMv} mV).`
        : `Applied "${res.query}" baseline (${res.suggestedSizeNm} nm, ${res.suggestedZetaMv >= 0 ? '+' : ''}${res.suggestedZetaMv} mV).`
    );
  };

  const handleFindCarrier = async () => {
    const q = carrierSearch.trim();
    if (!q) return;
    setSearchingCarrier(true);
    setBanner(null);
    setLiveCarrierResult(null);
    try {
      const live = await searchLiveNanoCarrier(q);
      setLiveCarrierResult(live);
      applyLiveCarrierResult(live);
    } finally {
      setSearchingCarrier(false);
    }
  };

  const addLiveExcipientHit = (hit: LiveCompoundHit) => {
    const exists = excipients.some(
      (e) => e.name.toLowerCase() === hit.name.toLowerCase() || (hit.smiles && e.smiles === hit.smiles)
    );
    if (exists) {
      setBanner(`"${hit.name}" is already in your formulation.`);
      return;
    }
    const id = `${hit.id}_${Date.now().toString().slice(-4)}`;
    const item = evaluateCustomExcipient(
      {
        id,
        name: hit.name,
        category: hit.categoryGuess,
        concentrationPct: 1.0,
        dailyDoseMg: Math.max(1, Math.round(nano.dailyApiDoseMg * 0.1)),
        fdaIidStatus: hit.maxPhase && Number(hit.maxPhase.replace(/[^0-9.]/g, '')) >= 4 ? 'FDA-IID' : 'NOVEL',
        riskLevel: 'MODERATE',
        hemolysisRisk: /lauryl|sds|sls|cremophor|tween|polysorb|cationic|chitosan|bak|benzalkon/i.test(hit.name),
        carpaRisk: /tween|polysorb|cremophor|peg|kolliphor/i.test(hit.name),
        irritationNote: `Live-fetched from ${hit.source} (${hit.sourceId}${hit.formula !== '—' ? ` · ${hit.formula}` : ''}${hit.mw !== '—' ? ` · MW ${hit.mw}` : ''}).`,
        maxOralMgHint: 500,
        maxIvMgHint: 50,
        isCustom: true,
        smiles: hit.smiles,
        biodegradable: !/silver|gold|silica|iron|titanium|zinc oxide|metal/i.test(hit.name),
      },
      route,
      nano.dailyApiDoseMg
    );
    setExcipients((prev) => [...prev, item]);
    setBanner(`Added live excipient "${hit.name}" (${hit.sourceId}) — adjust amount slider below.`);
  };

  const handleFindExcipient = async () => {
    const q = excFilter.trim();
    if (!q) return;
    setSearchingExc(true);
    setBanner(null);
    setExcHits([]);
    try {
      const hits = await searchLiveCompounds(q);
      setExcHits(hits);
      if (hits.length > 0) {
        setBanner(`Fetched ${hits.length} live ingredient match(es) from PubChem / ChEMBL for "${q}". Click + Add Live below.`);
      } else {
        const guessedCat = guessExcipientCategory(q);
        setCustomDraft((d) => ({ ...d, name: q, category: guessedCat, smiles: '' }));
        setShowCustomForm(true);
        setBanner(`No small-molecule match found for "${q}" in PubChem/ChEMBL (likely a polymer/blend). Opened Custom Creator pre-filled.`);
      }
    } catch {
      const guessedCat = guessExcipientCategory(q);
      setCustomDraft((d) => ({ ...d, name: q, category: guessedCat, smiles: '' }));
      setShowCustomForm(true);
      setBanner(`Live search unavailable — opened Custom Creator pre-filled for "${q}".`);
    } finally {
      setSearchingExc(false);
    }
  };

  const clearWorkbench = () => {
    setLinkedMolId('');
    setMoleculeName('');
    setSmiles('');
    setApiSearch('');
    setApiHits([]);
    setCarrierSearch('');
    setLiveCarrierResult(null);
    setSelectedExtCarrierNote(null);
    setExcFilter('');
    setExcHits([]);
    setExcipients([]);
    setSoloTargetId(null);
    setNano({
      carrierType: 'NONE_FREE_API',
      customCarrierName: '',
      particleSizeNm: 140,
      pdi: 0.2,
      zetaPotentialMv: -15,
      pegylated: false,
      biodegradable: true,
      dailyApiDoseMg: 100,
      dosingFrequency: 'QD',
      exposureDuration: 'SUBACUTE',
      patientWeightKg: 70,
    });
    setBanner('Cleared Module 4 workspace — search live API, nano carrier, and excipients.');
  };

  const radarData = [
    { label: 'Liver', api: assessment.organ_scores.liver.api, form: assessment.organ_scores.liver.formulated },
    { label: 'Heart', api: assessment.organ_scores.heart.api, form: assessment.organ_scores.heart.formulated },
    { label: 'Brain', api: assessment.organ_scores.brain.api, form: assessment.organ_scores.brain.formulated },
    { label: 'Kidney', api: assessment.organ_scores.kidney.api, form: assessment.organ_scores.kidney.formulated },
    { label: 'Lung', api: assessment.organ_scores.lung.api, form: assessment.organ_scores.lung.formulated },
  ];
  const rCx = 135;
  const rCy = 112;
  const rMax = 74;
  const polarPt = (i: number, val: number) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / radarData.length;
    const rad = (Math.max(6, Math.min(100, val)) / 100) * rMax;
    return [rCx + Math.cos(ang) * rad, rCy + Math.sin(ang) * rad];
  };
  const apiPoly = radarData.map((d, i) => polarPt(i, d.api).join(',')).join(' ');
  const formPoly = radarData.map((d, i) => polarPt(i, d.form).join(',')).join(' ');

  return (
    <div className="bench-module-surface space-y-2.5" data-module="04">
      {/* Telemetry Header Strip */}
      <div className="ws-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-1.5 py-0.5 bg-[#0B2A30] border border-[#19515a] text-[#72dce5] font-semibold" title="Module 4: 6-step Formulation & Nanotoxicology Safety Engine">
            04/19 · TOX &amp; NANOTOX
          </span>
          <span className="text-[#8fa9b3]">{manualId}</span>
          <span className="text-[#e4ebf2] font-semibold">{ledger.experiment_id}</span>
          <span className="px-1.5 py-0.5 border border-[#263340] bg-[#0b1117] text-[#F5A623]" title="Currently active drug/API source">
            API: {linkedMolId} ({moleculeName})
          </span>
          {m3Context.runId && (
            <span className="px-1.5 py-0.5 border border-cyan-500/40 bg-cyan-950/40 text-cyan-200" title="Linked off-target docking run from Module 3">
              M3 LINK: {m3Context.runId}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button type="button" onClick={handleExportPDF} className="flex items-center gap-1 px-2 py-1 border border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:border-[#F5A623] hover:text-[#F5A623]" title="Save Module 4 to ledger and export Result PDF with graphs & tables">
            <FileText className="w-3 h-3" /> Result PDF
          </button>
          <button type="button" onClick={exportCSV} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623] hover:text-[#F5A623]" title="Export 19 endpoints + nanotox factors as CSV">
            <Download className="w-3 h-3" /> CSV
          </button>
          <button type="button" onClick={exportJSON} className="flex items-center gap-1 px-2 py-1 border border-[#263340] bg-[#10171f] text-[#b5c3d1] hover:border-[#F5A623] hover:text-[#F5A623]" title="Export full Module 4 JSON record">
            <Download className="w-3 h-3" /> JSON
          </button>
          <button type="button" onClick={clearWorkbench} className="flex items-center gap-1 px-2 py-1 border border-rose-500/40 bg-rose-950/35 text-rose-200 hover:border-rose-400" title="Clear all loaded API, carrier & excipient data to start fresh">
            <Trash2 className="w-3 h-3" /> Clear
          </button>
          <button type="button" onClick={lockToLedger} className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] border border-[#f9c870] font-bold hover:bg-[#ffb73a]" title="Lock complete toxicity profile to ledger for Modules 5–19 & PDF">
            <Lock className="w-3 h-3" /> Lock Profile
          </button>
        </div>
      </div>

      {/* Live Engine Status + Mode Toggle */}
      <div className="ws-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 text-[9px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            LIVE ENGINE: PubChem · ChEMBL · Europe PMC
          </span>
          <span className="text-[#8fa9b3] text-[9px]">
            {moleculeName ? `Active API: ${moleculeName}` : 'No API loaded — search live in Step 1'} · {excipients.length} excipient(s)
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setSoloTargetId(null)} className={`px-2 py-0.5 border text-[9px] ${!soloTargetId ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623] font-bold' : 'border-[#263340] bg-[#0b1117] text-slate-300'}`} title="Evaluate complete assembled formulation">
            Complete Formulation
          </button>
          <button type="button" onClick={() => setSoloTargetId('__API__')} className={`px-2 py-0.5 border text-[9px] ${soloTargetId === '__API__' ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 font-bold' : 'border-[#263340] bg-[#0b1117] text-slate-300'}`} title="Evaluate bare API alone without nano/excipients">
            API Solo
          </button>
        </div>
      </div>

      {banner && (
        <div className="px-3 py-1.5 text-[10px] font-mono border border-emerald-500/50 bg-emerald-950/50 text-emerald-200 flex items-center justify-between">
          <span>✓ {banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-slate-400 hover:text-white">×</button>
        </div>
      )}

      {/* 6-Tab Guided Stepper Header */}
      <div className="ws-panel p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {([
            { id: 'api', label: '1. API Source' },
            { id: 'nano', label: '2. Nano Approach' },
            { id: 'excipients', label: `3. Excipients (${excipients.length})` },
            { id: 'dose', label: '4. Dose & Regimen' },
            { id: 'route', label: '5. Route' },
            { id: 'summary', label: '6. Summary & PDF' },
          ] as Array<{ id: LeftTab; label: string }>).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setLeftTab(t.id)}
              className={`px-2.5 py-1 text-[9.5px] font-mono border rounded-[2px] whitespace-nowrap transition-colors ${
                leftTab === t.id
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 text-[9px] font-mono">
          <button
            type="button"
            disabled={stepIdx <= 0}
            onClick={() => setLeftTab(STEP_ORDER[Math.max(0, stepIdx - 1)])}
            className="flex items-center gap-0.5 px-2 py-1 border border-[#263340] bg-[#0d141c] text-slate-300 disabled:opacity-35 hover:border-[#F5A623]"
          >
            <ArrowLeft className="w-3 h-3" /> Prev
          </button>
          <button
            type="button"
            disabled={stepIdx >= STEP_ORDER.length - 1}
            onClick={() => setLeftTab(STEP_ORDER[Math.min(STEP_ORDER.length - 1, stepIdx + 1)])}
            className="flex items-center gap-0.5 px-2 py-1 border border-[#F5A623]/60 bg-[#2A1D0A] text-[#F5A623] disabled:opacity-35 hover:bg-[#3a280e]"
          >
            Next <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* LEFT COLUMN — Active Step Panel */}
        <div className="lg:col-span-5 space-y-2">
          <div className="ws-panel p-3 space-y-2.5 text-[10px] font-mono">
            {/* STEP 1: API SOURCE */}
            {leftTab === 'api' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 1 · Source API (Module 2, Search, or SMILES)
                </div>

                {m2List.length > 0 && (
                  <div>
                    <label className="text-[#788b9e] block text-[8.5px] mb-1">IMPORT FROM MODULE 2 LEDGER</label>
                    <select
                      value={m2List.some((m) => m.mol_id === linkedMolId) ? linkedMolId : ''}
                      onChange={(e) => applyModule2Ligand(e.target.value)}
                      className="w-full px-2 py-1.5 bg-[#0a0f14] border border-cyan-500/40 text-cyan-200"
                    >
                      <option value="">— Select Module 2 Molecule (L-series) —</option>
                      {m2List.map((m) => (
                        <option key={m.mol_id} value={m.mol_id}>
                          {m.mol_id}: {m.identity?.common_name || 'Ligand'} {m.mol_id === ledger.locked_mol_id ? '[LOCKED]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">SEARCH COMPOUND BY NAME (AUTO-FILLS SMILES)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g., Ibuprofen, Doxorubicin, Curcumin…"
                      value={apiSearch}
                      onChange={(e) => setApiSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handlePubChemSearch()}
                      className="flex-1 px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={searchingApi}
                      onClick={handlePubChemSearch}
                      className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] disabled:opacity-50"
                      title="Fetch live canonical SMILES from PubChem & ChEMBL"
                    >
                      <Search className="w-3 h-3" /> {searchingApi ? 'Live…' : 'Find'}
                    </button>
                  </div>
                  {apiHits.length > 0 && (
                    <div className="mt-1.5 space-y-1 max-h-[125px] overflow-y-auto border border-cyan-500/35 bg-[#070e14] p-1.5">
                      {apiHits.map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => applyLiveApiHit(hit)}
                          className="w-full text-left px-2 py-1 border border-[#223240] bg-[#0b131b] hover:border-[#F5A623] flex items-center justify-between gap-2 text-[9px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="text-[#e4ebf2] font-semibold">{hit.name}</span>
                            <span className="text-[#788b9e] ml-1.5">{hit.formula !== '—' ? hit.formula : ''} {hit.mw !== '—' ? `· MW ${hit.mw}` : ''}</span>
                          </div>
                          <span className={`px-1 py-0.5 text-[7.5px] border shrink-0 ${hit.source === 'PUBCHEM' ? 'border-emerald-500/50 text-emerald-300' : 'border-cyan-500/50 text-cyan-300'}`}>
                            {hit.source}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">COMPOUND / API DISPLAY NAME</label>
                  <input type="text" value={moleculeName} onChange={(e) => setMoleculeName(e.target.value)} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none" />
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">CANONICAL SMILES (Live Structural Alert Scan)</label>
                  <textarea rows={2} value={smiles} onChange={(e) => setSmiles(e.target.value)} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#72dce5] focus:border-[#F5A623] focus:outline-none text-[10px]" />
                </div>

                <div className="border-t border-[#263340] pt-2 space-y-1">
                  <div className="flex items-center justify-between text-[9px] text-[#788b9e] uppercase">
                    <span>Structural Alerts Detected ({assessment.alerts.length})</span>
                    <button type="button" onClick={() => setSoloTargetId('__API__')} className="text-cyan-300 hover:text-[#F5A623] flex items-center gap-0.5 normal-case">
                      <Eye className="w-2.5 h-2.5" /> Inspect API Solo
                    </button>
                  </div>
                  {assessment.alerts.length === 0 ? (
                    <div className="text-[9.5px] text-emerald-300 bg-emerald-950/35 border border-emerald-500/30 px-2 py-1">
                      ✓ No major Ames / reactive electrophile structural alerts matched in SMILES.
                    </div>
                  ) : (
                    assessment.alerts.map((al) => (
                      <div key={al.id} className="px-2 py-1 border border-[#263340] bg-[#0a1016] flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[#e4ebf2] font-semibold text-[9.5px]">{al.name}</div>
                          <div className="text-[#8fa9b3] text-[9px]">{al.impact}</div>
                        </div>
                        <span className={`px-1 py-0.5 text-[8px] border shrink-0 ${levelBadge(al.severity)}`}>{al.severity}</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {/* STEP 2: NANO APPROACH */}
            {leftTab === 'nano' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 2 · Nanotechnological / Carrier Strategy
                </div>
                <div className="text-[9px] text-[#9bb0be] leading-snug">
                  Search any nanocarrier or delivery approach — every system behaves differently on size, zeta, clearance, and toxicity. If not listed, <strong className="text-[#F5A623]">Find</strong> creates it as a custom carrier.
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">FIND NANO APPROACH / CARRIER (21 BASE + 20 EXTENDED + CUSTOM)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g., Cubosome, LNP, Transfersome, SPION, Phytosome, SEDDS…"
                      value={carrierSearch}
                      onChange={(e) => setCarrierSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleFindCarrier()}
                      className="flex-1 px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none text-[9.5px]"
                      title="Type any nano/drug-delivery system name to search built-in & extended science profiles or create a custom carrier"
                    />
                    <button
                      type="button"
                      disabled={searchingCarrier}
                      onClick={handleFindCarrier}
                      className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] disabled:opacity-50"
                      title="Fetch live Europe PMC safety literature & carrier physics profile"
                    >
                      <Search className="w-3 h-3" /> {searchingCarrier ? 'Live…' : 'Find'}
                    </button>
                  </div>
                  {liveCarrierResult && (
                    <div className="mt-1.5 p-2 border border-emerald-500/40 bg-[#071a1d] space-y-1.5 text-[9px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-emerald-300 font-semibold truncate">
                          {liveCarrierResult.query} · {liveCarrierResult.hitCount.toLocaleString()} live papers
                        </span>
                        <span className="px-1 py-0.5 text-[7.5px] border border-emerald-500/50 text-emerald-200 shrink-0">
                          {liveCarrierResult.source === 'EUROPE_PMC_LIVE' ? 'LIVE' : 'FALLBACK'}
                        </span>
                      </div>
                      {liveCarrierResult.riskSignals.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {liveCarrierResult.riskSignals.map((sig) => (
                            <span key={sig} className="px-1.5 py-0.5 text-[7.5px] border border-[#2b4052] bg-[#0b151e] text-cyan-200">
                              {sig}
                            </span>
                          ))}
                        </div>
                      )}
                      {liveCarrierResult.papers.length > 0 && (
                        <div className="space-y-0.5 pt-1 border-t border-[#16343c] max-h-[76px] overflow-y-auto">
                          {liveCarrierResult.papers.slice(0, 3).map((p, i) => (
                            <div key={`${p.pmid}_${i}`} className="text-[8px] text-[#9cb7c0] truncate">
                              <span className="text-[#F5A623]">[{p.year}]</span> {p.title}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {carrierSearch.trim() && (
                    <div className="mt-1.5 space-y-1 max-h-[120px] overflow-y-auto border border-[#263340] bg-[#070d12] p-1.5">
                      {matchingExtendedCarriers.map((ext) => (
                        <button
                          key={ext.id}
                          type="button"
                          onClick={() => applyExtendedCarrier(ext)}
                          className="w-full text-left px-1.5 py-1 hover:bg-[#13222e] border border-transparent hover:border-cyan-500/40 flex items-center justify-between gap-2 text-[9px]"
                        >
                          <span className="text-cyan-200 font-semibold">{ext.name}</span>
                          <span className="text-[8px] text-[#8fa9b3] shrink-0">{ext.sizeNm}nm · {ext.zetaMv >= 0 ? '+' : ''}{ext.zetaMv}mV</span>
                        </button>
                      ))}
                      {matchingBuiltInCarriers.map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => {
                            setNano((n) => ({ ...n, carrierType: ct, customCarrierName: '', biodegradable: CARRIER_META[ct].biodegradableDefault }));
                            setSelectedExtCarrierNote(null);
                            setBanner(`Selected built-in approach: ${CARRIER_META[ct].label}.`);
                          }}
                          className="w-full text-left px-1.5 py-1 hover:bg-[#13222e] border border-transparent hover:border-[#F5A623]/40 flex items-center justify-between gap-2 text-[9px]"
                        >
                          <span className="text-[#e4ebf2]">{CARRIER_META[ct].label}</span>
                          <span className="text-[8px] text-[#F5A623] shrink-0">{CARRIER_META[ct].group}</span>
                        </button>
                      ))}
                      {matchingExtendedCarriers.length === 0 && matchingBuiltInCarriers.length === 0 && (
                        <button
                          type="button"
                          onClick={handleFindCarrier}
                          className="w-full text-left px-1.5 py-1 text-[9px] text-[#F5A623] hover:bg-[#2A1D0A]"
                        >
                          + Use &ldquo;{carrierSearch.trim()}&rdquo; as a Custom Carrier System
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">DOSAGE FORM / NANOCARRIER (21 Systems)</label>
                  <select
                    value={nano.carrierType}
                    onChange={(e) => {
                      const ct = e.target.value as CarrierType;
                      setSelectedExtCarrierNote(null);
                      setNano((n) => ({ ...n, carrierType: ct, customCarrierName: '', biodegradable: CARRIER_META[ct].biodegradableDefault }));
                    }}
                    className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]"
                  >
                    {(['Nanotech', 'Conventional', 'Custom'] as const).map((grp) => (
                      <optgroup key={grp} label={`── ${grp} ──`}>
                        {(Object.keys(CARRIER_META) as CarrierType[])
                          .filter((k) => CARRIER_META[k].group === grp)
                          .map((k) => <option key={k} value={k}>{CARRIER_META[k].label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  {nano.carrierType === 'CUSTOM_CARRIER' && (
                    <input
                      type="text"
                      placeholder="Name your custom carrier (e.g., Hybrid Cubosome)…"
                      value={nano.customCarrierName || ''}
                      onChange={(e) => setNano((n) => ({ ...n, customCarrierName: e.target.value }))}
                      className="mt-1.5 w-full px-2 py-1 bg-[#0a0f14] border border-cyan-500/50 text-cyan-200"
                    />
                  )}
                  <div className="text-[8.5px] text-[#8fa9b3] mt-1">
                    {selectedExtCarrierNote || CARRIER_META[nano.carrierType].note}
                  </div>
                </div>

                {CARRIER_META[nano.carrierType].isNano && (
                  <div className="space-y-2.5 border-t border-[#263340] pt-2">
                    <div>
                      <div className="flex justify-between text-[9px] mb-0.5">
                        <span className="text-[#b5c3d1]">Particle Size (Free Scroll)</span>
                        <span className="text-[#F5A623] font-semibold">{nano.particleSizeNm} nm</span>
                      </div>
                      <input type="range" min={5} max={850} step={1} value={nano.particleSizeNm} onChange={(e) => setNano((n) => ({ ...n, particleSizeNm: Number(e.target.value) }))} className="w-full accent-[#F5A623] h-1.5 cursor-pointer" title="Drag freely from 5 nm to 850 nm" />
                      <div className="flex justify-between text-[8px] text-[#788b9e]"><span>5nm (ROS/Renal)</span><span>100–300nm (Optimal)</span><span>&gt;500nm (IV Risk)</span></div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[9px] mb-0.5">
                        <span className="text-[#b5c3d1]">Zeta Potential (Free Scroll)</span>
                        <span className={nano.zetaPotentialMv > 25 ? 'text-rose-400 font-semibold' : 'text-cyan-300 font-semibold'}>
                          {nano.zetaPotentialMv >= 0 ? '+' : ''}{nano.zetaPotentialMv} mV
                        </span>
                      </div>
                      <input type="range" min={-55} max={55} step={1} value={nano.zetaPotentialMv} onChange={(e) => setNano((n) => ({ ...n, zetaPotentialMv: Number(e.target.value) }))} className="w-full accent-cyan-400 h-1.5 cursor-pointer" title="Drag freely from -55 mV (anionic) to +55 mV (cationic)" />
                      <div className="flex justify-between text-[8px] text-[#788b9e]"><span>-55mV (Stable)</span><span>0 (Neutral)</span><span>+55mV (Hemolytic)</span></div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[9px] mb-0.5">
                        <span className="text-[#b5c3d1]">Polydispersity Index (PDI)</span>
                        <span className={nano.pdi > 0.3 ? 'text-rose-400 font-semibold' : 'text-emerald-300 font-semibold'}>{nano.pdi.toFixed(2)}</span>
                      </div>
                      <input type="range" min={0.05} max={0.65} step={0.01} value={nano.pdi} onChange={(e) => setNano((n) => ({ ...n, pdi: Number(e.target.value) }))} className="w-full accent-emerald-400 h-1.5 cursor-pointer" title="PDI < 0.20 = monodisperse & safer biodistribution" />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button type="button" onClick={() => setNano((n) => ({ ...n, pegylated: !n.pegylated }))} className={`py-1.5 border text-[9px] ${nano.pegylated ? 'border-cyan-400 bg-cyan-950/50 text-cyan-200 font-semibold' : 'border-[#263340] bg-[#0b1117] text-slate-400'}`}>
                        PEGylated Stealth: {nano.pegylated ? 'ON' : 'OFF'}
                      </button>
                      <button type="button" onClick={() => setNano((n) => ({ ...n, biodegradable: !n.biodegradable }))} className={`py-1.5 border text-[9px] ${nano.biodegradable ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200 font-semibold' : 'border-rose-500/60 bg-rose-950/50 text-rose-300 font-semibold'}`}>
                        Biodegradable: {nano.biodegradable ? 'YES' : 'NO'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-2 border border-[#19515a] bg-[#071c21] flex items-center justify-between text-[9.5px]">
                  <span className="text-[#a6bcc4]">Stage Impact (API → API + Nano):</span>
                  <span>
                    <strong className="text-sky-300">{assessment.api_risk_score}</strong> →{' '}
                    <strong className={apiPlusNanoScore > assessment.api_risk_score ? 'text-rose-300' : 'text-emerald-300'}>{apiPlusNanoScore}</strong>
                  </span>
                </div>
              </>
            )}

            {/* STEP 3: EXCIPIENTS */}
            {leftTab === 'excipients' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 3 · Add Excipients &amp; Scroll Amount
                </div>
                <div>
                  <label className="text-[#788b9e] block text-[8.5px] mb-1">FIND ANY EXCIPIENT LIVE (PUBCHEM + CHEMBL ENGINE)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g., Polysorbate 80, Propylene Glycol, Tocopherol, Lecithin…"
                      value={excFilter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExcFilter(val);
                        const match = EXCIPIENT_CATALOG.find((p) =>
                          `${p.name} ${p.category} ${p.irritationNote}`.toLowerCase().includes(val.toLowerCase())
                        );
                        if (match) setAddExcId(match.id);
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && handleFindExcipient()}
                      className="flex-1 px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] focus:border-[#F5A623] focus:outline-none text-[9.5px]"
                      title="Search PubChem & ChEMBL live for any pharmaceutical excipient or ingredient"
                    />
                    <button
                      type="button"
                      disabled={searchingExc}
                      onClick={handleFindExcipient}
                      className="flex items-center gap-1 px-2.5 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] disabled:opacity-50"
                      title="Fetch live matches & SMILES from PubChem + ChEMBL"
                    >
                      <Search className="w-3 h-3" /> {searchingExc ? 'Live…' : 'Find'}
                    </button>
                  </div>
                  {excHits.length > 0 && (
                    <div className="mt-1.5 space-y-1 max-h-[150px] overflow-y-auto border border-cyan-500/40 bg-[#070f15] p-1.5">
                      {excHits.map((hit) => (
                        <div key={hit.id} className="px-2 py-1.5 border border-[#223240] bg-[#0b131b] flex items-center justify-between gap-2 text-[9px]">
                          <div className="min-w-0">
                            <div className="text-[#e4ebf2] font-semibold truncate">
                              {hit.name}
                              <span className={`ml-1.5 px-1 py-0.5 text-[7px] border ${hit.source === 'PUBCHEM' ? 'border-emerald-500/50 text-emerald-300' : 'border-cyan-500/50 text-cyan-300'}`}>
                                {hit.source}
                              </span>
                            </div>
                            <div className="text-[#788b9e] text-[8px] truncate">
                              {hit.categoryGuess} {hit.formula !== '—' ? `· ${hit.formula}` : ''} {hit.mw !== '—' ? `· MW ${hit.mw}` : ''} {hit.smiles ? `· ${hit.smiles.slice(0, 22)}…` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => addLiveExcipientHit(hit)}
                              className="px-1.5 py-0.5 bg-emerald-600 text-white font-bold text-[8px] hover:bg-emerald-500"
                              title="Add this live compound directly to your formulation"
                            >
                              + Add Live
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomDraft((d) => ({ ...d, name: hit.name, category: hit.categoryGuess, smiles: hit.smiles }));
                                setShowCustomForm(true);
                              }}
                              className="px-1 py-0.5 border border-[#2b4052] text-cyan-200 text-[8px] hover:border-[#F5A623]"
                              title="Edit flags & dose before adding"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <select value={addExcId} onChange={(e) => setAddExcId(e.target.value)} className="flex-1 px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2] text-[9.5px]">
                    {filteredCatalog.length > 0 ? (
                      filteredCatalog.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.category} · {p.fdaIidStatus})</option>
                      ))
                    ) : (
                      <option value="">No catalog match — click Find to search PubChem</option>
                    )}
                  </select>
                  <button type="button" onClick={addExcipient} disabled={filteredCatalog.length === 0} className="flex items-center gap-1 px-2 py-1 bg-[#F5A623] text-[#101316] font-bold border border-[#f9c870] disabled:opacity-40">
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>

                <button type="button" onClick={() => setShowCustomForm((v) => !v)} className="w-full py-1 border border-dashed border-cyan-500/50 bg-cyan-950/25 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] text-[9px]">
                  {showCustomForm ? '− Close Custom Ingredient Creator' : '+ Create Custom Ingredient (Any Name / Optional SMILES)'}
                </button>

                {showCustomForm && (
                  <div className="p-2 border border-cyan-500/40 bg-[#071620] space-y-1.5 text-[9px]">
                    <div className="grid grid-cols-2 gap-1.5">
                      <input type="text" placeholder="Ingredient name…" value={customDraft.name} onChange={(e) => setCustomDraft((d) => ({ ...d, name: e.target.value }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <select value={customDraft.category} onChange={(e) => setCustomDraft((d) => ({ ...d, category: e.target.value as ExcipientCategory }))} className="px-1.5 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                        {CUSTOM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <input type="text" placeholder="Optional SMILES for live alert scan…" value={customDraft.smiles} onChange={(e) => setCustomDraft((d) => ({ ...d, smiles: e.target.value }))} className="w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#72dce5]" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input type="number" step="0.1" min="0" placeholder="% w/w" value={customDraft.concPct} onChange={(e) => setCustomDraft((d) => ({ ...d, concPct: Number(e.target.value) }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                      <input type="number" min="0" placeholder="Daily mg" value={customDraft.dailyDoseMg} onChange={(e) => setCustomDraft((d) => ({ ...d, dailyDoseMg: Number(e.target.value) }))} className="px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                    </div>
                    <div className="flex flex-wrap gap-2 text-[8.5px] text-slate-300">
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.hemolysisRisk} onChange={(e) => setCustomDraft((d) => ({ ...d, hemolysisRisk: e.target.checked }))} /> Hemolytic</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.carpaRisk} onChange={(e) => setCustomDraft((d) => ({ ...d, carpaRisk: e.target.checked }))} /> CARPA</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={customDraft.biodegradable} onChange={(e) => setCustomDraft((d) => ({ ...d, biodegradable: e.target.checked }))} /> Biodegradable</label>
                    </div>
                    <button type="button" onClick={addCustomIngredient} className="w-full py-1 bg-cyan-600 text-white font-semibold hover:bg-cyan-500">Add Custom Ingredient</button>
                  </div>
                )}

                <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-0.5">
                  {evaluatedExcipients.map((exc) => {
                    const isSolo = soloTargetId === exc.id;
                    return (
                      <div key={exc.id} className={`p-2 border space-y-1 ${isSolo ? 'border-cyan-400 bg-cyan-950/25' : 'border-[#263340] bg-[#0b1117]'}`}>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="text-[#e4ebf2] font-semibold">{exc.name}</span>
                            <span className="text-[#788b9e] text-[8.5px] ml-1">{exc.fdaIidStatus}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => setSoloTargetId(isSolo ? null : exc.id)} className={`px-1 py-0.5 text-[8px] border ${isSolo ? 'border-cyan-400 bg-cyan-900 text-cyan-100' : 'border-[#2b4052] text-cyan-300 hover:border-[#F5A623]'}`}>Solo</button>
                            <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(exc.riskLevel)}`}>{exc.riskLevel}</span>
                            <button type="button" onClick={() => { if (soloTargetId === exc.id) setSoloTargetId(null); setExcipients((prev) => prev.filter((x) => x.id !== exc.id)); }} className="p-0.5 text-slate-500 hover:text-rose-400"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[9px]">
                          <input type="range" min={0.05} max={20} step={0.05} value={exc.concentrationPct} onChange={(e) => {
                            const val = Number(e.target.value);
                            setExcipients((prev) => prev.map((x) => (x.id === exc.id ? { ...x, concentrationPct: val } : x)));
                          }} className="flex-1 accent-[#F5A623] h-1.5 cursor-pointer" title="Free scroll bar: adjust ingredient % w/w (0.05% – 20%)" />
                          <span className="text-[#F5A623] w-12 text-right">{exc.concentrationPct.toFixed(2)}%</span>
                          <span className="text-[#788b9e] w-14 text-right">{exc.dailyDoseMg}mg</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* STEP 4: DOSE & REGIMEN */}
            {leftTab === 'dose' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 4 · Finalized Dose &amp; Exposure Regimen
                </div>
                <div>
                  <div className="flex justify-between text-[9px] mb-1">
                    <span className="text-[#b5c3d1]">Daily API Dose (Free Scroll)</span>
                    <span className="text-[#F5A623] font-bold">{nano.dailyApiDoseMg} mg/day</span>
                  </div>
                  <input type="range" min={1} max={2500} step={5} value={Math.min(2500, nano.dailyApiDoseMg)} onChange={(e) => setNano((n) => ({ ...n, dailyApiDoseMg: Number(e.target.value) }))} className="w-full accent-[#F5A623] h-1.5 cursor-pointer" title="Drag freely from 1 mg to 2,500 mg/day" />
                  <input type="number" min={1} max={10000} value={nano.dailyApiDoseMg} onChange={(e) => setNano((n) => ({ ...n, dailyApiDoseMg: Math.max(1, Number(e.target.value) || 1) }))} className="mt-1.5 w-full px-2 py-1 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]" />
                </div>

                <div>
                  <div className="flex justify-between text-[9px] mb-1">
                    <span className="text-[#b5c3d1]">Reference Body Weight</span>
                    <span className="text-cyan-300 font-bold">{nano.patientWeightKg || 70} kg</span>
                  </div>
                  <input type="range" min={30} max={130} step={1} value={nano.patientWeightKg || 70} onChange={(e) => setNano((n) => ({ ...n, patientWeightKg: Number(e.target.value) }))} className="w-full accent-cyan-400 h-1.5 cursor-pointer" title="Adjust patient reference weight (kg) to calculate mg/kg/day" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[#788b9e] block text-[8.5px] mb-1">FREQUENCY</label>
                    <select value={nano.dosingFrequency || 'QD'} onChange={(e) => setNano((n) => ({ ...n, dosingFrequency: e.target.value as NanoConfig['dosingFrequency'] }))} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                      <option value="SINGLE">Single Bolus</option>
                      <option value="QD">QD (Once Daily)</option>
                      <option value="BID">BID (Twice Daily)</option>
                      <option value="TID">TID (3× Daily)</option>
                      <option value="QID">QID (4× Daily)</option>
                      <option value="WEEKLY">Weekly</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[#788b9e] block text-[8.5px] mb-1">DURATION</label>
                    <select value={nano.exposureDuration || 'SUBACUTE'} onChange={(e) => setNano((n) => ({ ...n, exposureDuration: e.target.value as NanoConfig['exposureDuration'] }))} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#e4ebf2]">
                      <option value="ACUTE">Acute (&lt;24 h)</option>
                      <option value="SUBACUTE">Sub-Acute (14–28 d)</option>
                      <option value="CHRONIC">Chronic (&gt;90 d)</option>
                    </select>
                  </div>
                </div>

                <div className="p-2.5 border border-[#19515a] bg-[#071c21] space-y-1 text-[9.5px]">
                  <div className="flex justify-between"><span className="text-[#8fa9b3]">Normalized Daily Exposure:</span><strong className="text-[#F5A623]">{doseMgKg} mg/kg/day</strong></div>
                  <div className="flex justify-between"><span className="text-[#8fa9b3]">Est. Oral LD₅₀ Band:</span><strong className="text-[#e4ebf2]">{assessment.estimated_ld50_range_mg_kg}</strong></div>
                  <div className="flex justify-between"><span className="text-[#8fa9b3]">Total Excipient Burden:</span><strong className="text-cyan-300">{evaluatedExcipients.reduce((a, b) => a + b.dailyDoseMg, 0)} mg/day</strong></div>
                </div>
              </>
            )}

            {/* STEP 5: ROUTE */}
            {leftTab === 'route' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 5 · Route of Administration (14 Market Routes)
                </div>
                <select value={route} onChange={(e) => setRoute(e.target.value as AdministrationRoute)} className="w-full px-2 py-1.5 bg-[#0a0f14] border border-[#263340] text-[#F5A623] font-semibold">
                  {(['Enteral', 'Parenteral', 'Mucosal / Local'] as const).map((grp) => (
                    <optgroup key={grp} label={`── ${grp} ──`}>
                      {ROUTE_CATALOG.filter((r) => r.group === grp).map((r) => (
                        <option key={r.id} value={r.id}>{r.label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="text-[9px] text-[#9bb0be] bg-[#0a1016] border border-[#263340] p-2">{activeRouteMeta.note}</div>

                {/* Live Route Comparison Mini-Chart */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-[9px] text-[#788b9e] uppercase">Live Route Risk Comparison (Lower = Safer)</div>
                  {routeCompare.map((rc) => (
                    <button key={rc.id} type="button" onClick={() => setRoute(rc.id)} className={`w-full text-left p-1.5 border ${route === rc.id ? 'border-[#F5A623] bg-[#241908]' : 'border-[#223240] bg-[#0b1117]'}`}>
                      <div className="flex justify-between text-[9px] mb-0.5">
                        <span className="text-[#e4ebf2]">{rc.label}</span>
                        <span className={rc.level === 'HIGH' ? 'text-rose-400' : rc.level === 'MODERATE' ? 'text-[#F5A623]' : 'text-emerald-300'}>{rc.score}/100 ({rc.level})</span>
                      </div>
                      <div className="h-1.5 bg-[#15202b] overflow-hidden"><div className="h-full" style={{ width: `${rc.score}%`, backgroundColor: barColor(rc.level) }} /></div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* STEP 6: SUMMARY & PDF */}
            {leftTab === 'summary' && (
              <>
                <div className="text-[9.5px] text-[#F5A623] font-semibold uppercase border-b border-[#263340] pb-1">
                  Step 6 · Final Formulation Summary &amp; Report Export
                </div>
                <div className="space-y-1 text-[9px] bg-[#0a1016] border border-[#263340] p-2">
                  <div><span className="text-[#788b9e]">API:</span> <strong className="text-[#e4ebf2]">{moleculeName}</strong> ({nano.dailyApiDoseMg} mg/d, {doseMgKg} mg/kg/d)</div>
                  <div><span className="text-[#788b9e]">Carrier:</span> <strong className="text-[#F5A623]">{activeCarrierLabel}</strong> ({nano.particleSizeNm} nm, ζ {nano.zetaPotentialMv} mV, PDI {nano.pdi.toFixed(2)})</div>
                  <div><span className="text-[#788b9e]">Excipients:</span> {evaluatedExcipients.map((e) => `${e.name} ${e.concentrationPct.toFixed(1)}%`).join(', ') || 'None'}</div>
                  <div><span className="text-[#788b9e]">Route / Regimen:</span> {activeRouteMeta.label} · {nano.dosingFrequency || 'QD'} · {nano.exposureDuration || 'SUBACUTE'}</div>
                  <div><span className="text-[#788b9e]">Composite Risk:</span> <strong className={assessment.composite_level === 'HIGH' ? 'text-rose-400' : assessment.composite_level === 'MODERATE' ? 'text-[#F5A623]' : 'text-emerald-300'}>{assessment.composite_level} ({assessment.composite_risk_score}/100)</strong></div>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button type="button" onClick={handleExportPDF} className="w-full py-2 bg-emerald-600 text-white font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-500">
                    <FileText className="w-3.5 h-3.5" /> Save &amp; Export Result PDF (Graphs + Tables)
                  </button>
                  <button type="button" onClick={lockToLedger} className="w-full py-1.5 bg-[#F5A623] text-[#101316] font-bold flex items-center justify-center gap-1.5 hover:bg-[#ffb73a]">
                    <Lock className="w-3.5 h-3.5" /> Lock Profile for Modules 5–19
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button type="button" onClick={exportCSV} className="py-1.5 border border-[#263340] bg-[#10171f] text-slate-200 hover:border-[#F5A623]">Export CSV</button>
                    <button type="button" onClick={exportJSON} className="py-1.5 border border-[#263340] bg-[#10171f] text-slate-200 hover:border-[#F5A623]">Export JSON</button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Live Formulation Blueprint — fills left column with always-visible active state */}
          <div className="ws-panel p-2.5 space-y-2 text-[9px] font-mono">
            <div className="flex items-center justify-between border-b border-[#263340] pb-1">
              <span className="text-[#F5A623] font-semibold uppercase">Live Formulation Blueprint</span>
              <span className={`px-1 py-0.5 text-[7.5px] border ${levelBadge(assessment.composite_level)}`}>
                {assessment.composite_level} ({assessment.composite_risk_score}/100)
              </span>
            </div>

            {/* Interactive 6-Step Progress Pills */}
            <div className="grid grid-cols-3 gap-1">
              {([
                { id: 'api' as LeftTab, label: '1. API', ok: Boolean(moleculeName.trim() || smiles.trim()) },
                { id: 'nano' as LeftTab, label: '2. Nano', ok: nano.carrierType !== 'NONE_FREE_API' || Boolean(nano.customCarrierName) },
                { id: 'excipients' as LeftTab, label: `3. Exc (${excipients.length})`, ok: excipients.length > 0 },
                { id: 'dose' as LeftTab, label: '4. Dose', ok: nano.dailyApiDoseMg > 0 },
                { id: 'route' as LeftTab, label: '5. Route', ok: Boolean(route) },
                { id: 'summary' as LeftTab, label: '6. PDF', ok: Boolean(ledger.module4_assessment) },
              ]).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setLeftTab(st.id)}
                  className={`px-1.5 py-1 border text-left flex items-center justify-between text-[8px] ${
                    leftTab === st.id
                      ? 'border-[#F5A623] bg-[#2A1D0A] text-[#F5A623] font-bold'
                      : st.ok
                        ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-300'
                        : 'border-[#223240] bg-[#0b1117] text-[#788b9e]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span>{st.ok ? '✓' : '·'}</span>
                </button>
              ))}
            </div>

            {/* Active Snapshot Table */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[8.5px] bg-[#0a1016] border border-[#1f2e3a] p-2">
              <div className="text-[#788b9e]">API:</div>
              <div className="text-[#e4ebf2] font-semibold truncate text-right">{moleculeName || 'Not set'}</div>
              <div className="text-[#788b9e]">SMILES Alerts:</div>
              <div className={`text-right font-semibold ${assessment.alerts.length ? 'text-[#F5A623]' : 'text-emerald-300'}`}>
                {assessment.alerts.length ? `${assessment.alerts.length} hit(s)` : '0 matched'}
              </div>
              <div className="text-[#788b9e]">Carrier:</div>
              <div className="text-cyan-200 truncate text-right">{activeCarrierLabel}</div>
              <div className="text-[#788b9e]">Physics:</div>
              <div className="text-[#e4ebf2] text-right">{nano.particleSizeNm}nm · {nano.zetaPotentialMv >= 0 ? '+' : ''}{nano.zetaPotentialMv}mV · {nano.pdi.toFixed(2)}</div>
              <div className="text-[#788b9e]">Excipients:</div>
              <div className="text-[#e4ebf2] text-right">
                {excipients.length} ({excipients.reduce((a, e) => a + e.concentrationPct, 0).toFixed(1)}% w/w)
              </div>
              <div className="text-[#788b9e]">Dose / Regimen:</div>
              <div className="text-[#e4ebf2] text-right">{nano.dailyApiDoseMg}mg/d ({doseMgKg}/kg) · {nano.dosingFrequency || 'QD'}</div>
              <div className="text-[#788b9e]">Route:</div>
              <div className="text-[#F5A623] font-semibold text-right">{activeRouteMeta.label.split(' ')[0]}</div>
              <div className="text-[#788b9e]">ML / QSAR:</div>
              <div className="text-emerald-300 text-right">
                {qsarReport ? `${qsarReport.predictions.length} live models` : 'Load SMILES'}
              </div>
            </div>

            {/* Mini Stage Progression Strip */}
            <div className="flex items-center justify-between gap-1 text-[8px] px-1.5 py-1 border border-[#19515a] bg-[#071c21]">
              <span className="text-[#9cb7c0]">API <strong className="text-sky-300">{assessment.api_risk_score}</strong></span>
              <span className="text-[#5a7782]">→</span>
              <span className="text-[#9cb7c0]">+Nano <strong className="text-cyan-300">{apiPlusNanoScore}</strong></span>
              <span className="text-[#5a7782]">→</span>
              <span className="text-[#9cb7c0]">Final <strong className={assessment.composite_level === 'HIGH' ? 'text-rose-400' : assessment.composite_level === 'MODERATE' ? 'text-[#F5A623]' : 'text-emerald-300'}>{assessment.composite_risk_score}</strong></span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN — Pinned Verdict + Graphs & Visual Tabs */}
        <div className="lg:col-span-7 space-y-2">
          {soloReport ? (
            <div className="ws-summary-phosphor p-3 space-y-2.5 border-l-4 border-l-cyan-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[9px] font-mono text-cyan-300 uppercase">SINGLE-INGREDIENT SOLO AUDIT</div>
                  <div className="text-sm font-mono font-bold text-[#e4ebf2]">{soloReport.name}</div>
                </div>
                <button type="button" onClick={() => setSoloTargetId(null)} className="px-2 py-1 text-[9px] font-mono border border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]">← Back to Complete Formulation</button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[10px] font-mono border-t border-[#19515a] pt-2">
                <div><span className="text-[#788b9e] block text-[8.5px]">SOLO RISK</span><strong className="text-sm text-[#F5A623]">{soloReport.soloRiskScore}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">STATUS</span><span className={`inline-block mt-0.5 px-1.5 py-0.5 text-[9px] font-bold border ${levelBadge(soloReport.soloLevel)}`}>{soloReport.soloLevel}</span></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">REGULATORY</span><strong className="text-cyan-200">{soloReport.fdaIidStatus}</strong></div>
              </div>
              <div className="flex flex-wrap gap-1">{soloReport.flags.map((f) => <span key={f} className="px-1.5 py-0.5 text-[8.5px] font-mono border border-[#2b5660] bg-[#071d24] text-cyan-200">{f}</span>)}</div>
              <div className="text-[9.5px] text-[#c8dce2] bg-[#071c21] border border-[#19515a] p-2">
                <strong>Route &amp; Safety Note:</strong> {soloReport.routeNote}
                <div className="text-[#F5A623] mt-1">↳ Recommended Assay: {soloReport.recommendedAssay}</div>
              </div>
            </div>
          ) : (
            <div className="ws-summary-phosphor p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="ws-phosphor-label">{assessment.assessment_id} · {moleculeName} ({activeRouteMeta.label})</span>
                <span className="px-1.5 py-0.5 text-[8.5px] font-mono ws-chip-warn">IN-SILICO RULE-BASED SCREENING — WET-LAB REQUIRED</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono border-t border-[#19515a] pt-2">
                <div><span className="text-[#788b9e] block text-[8.5px]">API RISK</span><strong className="text-sm text-[#e4ebf2]">{assessment.api_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">EXCIPIENT RISK</span><strong className="text-sm text-cyan-300">{assessment.formulation_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">NANO-BIO RISK</span><strong className="text-sm text-[#F5A623]">{assessment.nano_risk_score}/100</strong></div>
                <div><span className="text-[#788b9e] block text-[8.5px]">COMPOSITE</span><span className={`inline-block mt-0.5 px-1.5 py-0.5 text-[9.5px] font-bold border ${levelBadge(assessment.composite_level)}`}>{assessment.composite_level} ({assessment.composite_risk_score})</span></div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[8.5px] font-mono text-[#a6bcc4]">
                  <span>RISK CONTRIBUTOR BREAKDOWN</span>
                  <span><span className="text-sky-300">API {assessment.risk_contributors.apiPct}%</span> · <span className="text-purple-300">Excipients {assessment.risk_contributors.excipientsPct}%</span> · <span className="text-[#F5A623]">Nano {assessment.risk_contributors.nanoPct}%</span></span>
                </div>
                <div className="h-2 flex overflow-hidden border border-[#19515a] bg-[#071c21]">
                  <div style={{ width: `${assessment.risk_contributors.apiPct}%` }} className="bg-sky-400" />
                  <div style={{ width: `${assessment.risk_contributors.excipientsPct}%` }} className="bg-purple-400" />
                  <div style={{ width: `${assessment.risk_contributors.nanoPct}%` }} className="bg-[#F5A623]" />
                </div>
              </div>
              <div className="grid grid-cols-6 gap-1" title={`Estimated Acute Oral GHS Class ${assessment.ghs_class} (${assessment.estimated_ld50_range_mg_kg})`}>
                {([1, 2, 3, 4, 5, 6] as const).map((cls) => (
                  <div key={cls} className={`h-2 rounded-[1px] ${cls === assessment.ghs_class ? 'ring-1 ring-white opacity-100' : 'opacity-30'}`} style={{ backgroundColor: GHS_COLORS[cls - 1] }} />
                ))}
              </div>
            </div>
          )}

          {/* Right Inspector Tabs */}
          <div className="ws-panel p-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-1 border-b border-[#263340] pb-2">
              {([
                { id: 'overview', label: 'Overview & Graphs' },
                { id: 'qsar', label: `ML / QSAR (${qsarReport?.predictions.length ?? 8})` },
                { id: 'endpoints', label: `API Endpoints (${assessment.endpoints.length})` },
                { id: 'formulation', label: 'Formulation & Nano' },
                { id: 'aop', label: 'AOP Network' },
                { id: 'wetlab', label: `Wet-Lab Plan (${assessment.wet_lab_checklist.length})` },
              ] as Array<{ id: RightTab; label: string }>).map((t) => (
                <button key={t.id} type="button" onClick={() => setRightTab(t.id)} className={`px-2 py-1 text-[9.5px] font-mono border rounded-[2px] whitespace-nowrap ${rightTab === t.id ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#10171f] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {rightTab === 'qsar' && (
              <div className="space-y-2.5 text-[9.5px] font-mono">
                <div className="p-2 border border-cyan-500/40 bg-[#071c21] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-cyan-200 font-semibold uppercase">Trained ML/QSAR Panel (Tox21 · ClinTox · FDA DILIrank)</div>
                    <div className="text-[#9cb7c0] text-[8.5px]">
                      {qsarBundle ? `${qsarBundle.algorithm} · ${qsarBundle.featurizer}` : 'Loading trained model weights…'}
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 text-[8px] border border-emerald-500/50 bg-emerald-950/60 text-emerald-300">
                    REAL PUBLIC DATASETS
                  </span>
                </div>

                {!smiles.trim() ? (
                  <div className="p-3 border border-[#263340] bg-[#0a1016] text-[#9bb0be]">
                    Load an API in <strong>Step 1 · API Source</strong> (PubChem/ChEMBL search or paste SMILES) to run real-time QSAR probability &amp; Tanimoto Applicability Domain scoring.
                  </div>
                ) : !qsarReport ? (
                  <div className="p-3 border border-[#263340] bg-[#0a1016] text-[#9bb0be]">
                    Loading QSAR weights (<code>/models/m4_qsar_models.json</code>)…
                  </div>
                ) : (
                  <>
                    {/* Applicability Domain Summary Tiles */}
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(qsarReport.ad_by_dataset).map(([ds, ad]) => (
                        <div key={ds} className="p-2 border border-[#263340] bg-[#0a1016] space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[#e4ebf2] font-semibold">{ds}</span>
                            <span className={`px-1 py-0.5 text-[7.5px] border ${adBadge(ad.status)}`}>
                              {ad.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-[8.5px] text-[#8fa9b3]">
                            Max Tanimoto: <strong className="text-cyan-300">{ad.max_tanimoto.toFixed(3)}</strong>
                          </div>
                          <div className="h-1 bg-[#1b2733] overflow-hidden">
                            <div
                              style={{
                                width: `${Math.min(100, Math.round(ad.max_tanimoto * 100))}%`,
                                background: ad.status === 'IN_DOMAIN' ? '#10b981' : ad.status === 'BORDERLINE' ? '#F5A623' : '#f43f5e',
                              }}
                              className="h-full"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* ML/QSAR Predictions Table + Inline Bars */}
                    <div className="overflow-x-auto border border-[#263340]">
                      <table className="w-full text-left text-[9px] font-mono">
                        <thead className="bg-[#0e1620] text-[#788b9e] border-b border-[#263340]">
                          <tr>
                            <th className="p-1.5">Dataset</th>
                            <th className="p-1.5">Endpoint</th>
                            <th className="p-1.5 w-32">ML Probability</th>
                            <th className="p-1.5">Tier</th>
                            <th className="p-1.5">AD</th>
                            <th className="p-1.5">Holdout AUC</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1a2632]">
                          {qsarReport.predictions.map((p) => (
                            <tr key={p.id} className="hover:bg-[#0f1822]">
                              <td className="p-1.5 text-cyan-300">{p.dataset}</td>
                              <td className="p-1.5">
                                <div className="text-[#e4ebf2] font-semibold">{p.label}</div>
                                <div className="text-[7.5px] text-[#788b9e]">n={p.n_total.toLocaleString()} · BalAcc={p.balanced_accuracy.toFixed(3)}</div>
                              </td>
                              <td className="p-1.5">
                                <div className="flex items-center gap-1.5">
                                  <div className="flex-1 h-2 bg-[#16212c] overflow-hidden">
                                    <div style={{ width: `${p.probability_pct}%`, background: barColor(p.level) }} className="h-full" />
                                  </div>
                                  <span className="w-9 text-right text-[#e4ebf2] font-bold">{p.probability_pct.toFixed(1)}%</span>
                                </div>
                              </td>
                              <td className="p-1.5">
                                <span className={`px-1 py-0.5 text-[7.5px] border ${levelBadge(p.level)}`}>{p.level}</span>
                              </td>
                              <td className="p-1.5">
                                <span className={`px-1 py-0.5 text-[7px] border ${adBadge(p.ad_status)}`}>{p.ad_max_tanimoto.toFixed(2)}</span>
                              </td>
                              <td className="p-1.5 text-[#F5A623] font-semibold">{p.roc_auc.toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="p-2 border border-[#263340] bg-[#091118] text-[8.5px] text-[#9cb7c0] leading-snug">
                      <strong className="text-[#F5A623]">Scientific Transparency:</strong> Probabilities come from real L2-regularized Logistic Regression models trained on public Tox21 (7,831), ClinTox (1,484), and FDA DILIrank/DILIst (1,111) datasets (class-balanced, stratified 80/20 holdout). ClinTox random split yields high AUC due to scaffold similarity in the public benchmark; DILIrank is an inherently harder clinical endpoint (~0.62 AUC). Always check <strong>Applicability Domain (AD)</strong>: treat <em>OUT OF DOMAIN</em> (&lt; 0.28 Tanimoto) predictions strictly as weak hypotheses.
                    </div>
                  </>
                )}
              </div>
            )}

            {rightTab === 'overview' && (
              <div className="space-y-3">
                {/* NEW Stage Progression Bar Chart */}
                <div className="bg-[#0a1016] border border-[#263340] p-2">
                  <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-1">Formulation Progression (Bare API → API + Nano → Complete Formulation)</div>
                  <svg viewBox="0 0 460 96" className="w-full h-auto block font-mono">
                    {[
                      { label: '1. Bare API', val: assessment.api_risk_score, col: '#38bdf8', x: 38 },
                      { label: '2. API + Nano', val: apiPlusNanoScore, col: '#a855f7', x: 185 },
                      { label: '3. Final Form.', val: assessment.composite_risk_score, col: '#F5A623', x: 332 },
                    ].map((b) => {
                      const h = Math.max(8, (b.val / 100) * 54);
                      const y = 68 - h;
                      return (
                        <g key={b.label}>
                          <rect x={b.x} y={y} width="90" height={h} fill={b.col} opacity="0.88" rx="1" />
                          <text x={b.x + 45} y={y - 4} textAnchor="middle" fill="#e4ebf2" fontSize="9.5" fontWeight="bold">{b.val}/100</text>
                          <text x={b.x + 45} y="84" textAnchor="middle" fill="#9eb4c2" fontSize="8.5">{b.label}</text>
                        </g>
                      );
                    })}
                    <line x1="20" y1="68" x2="440" y2="68" stroke="#263340" strokeWidth="1" />
                  </svg>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                  <div className="bg-[#0a1016] border border-[#263340] p-2">
                    <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-1 flex justify-between">
                      <span>5-Organ Radar</span>
                      <span><span className="text-cyan-300 mr-2">● API</span><span className="text-[#F5A623]">● Form</span></span>
                    </div>
                    <svg viewBox="0 0 270 220" className="w-full h-auto block">
                      {[25, 50, 75, 100].map((lvl) => (
                        <polygon key={lvl} points={radarData.map((_, i) => polarPt(i, lvl).join(',')).join(' ')} fill="none" stroke="#223240" strokeWidth="1" />
                      ))}
                      {radarData.map((d, i) => {
                        const [lx, ly] = polarPt(i, 118);
                        const [ox, oy] = polarPt(i, 100);
                        return (
                          <g key={d.label}>
                            <line x1={rCx} y1={rCy} x2={ox} y2={oy} stroke="#1d2b38" strokeWidth="1" />
                            <text x={lx} y={ly + 3} textAnchor="middle" fontSize="9.5" fill="#b5c3d1" fontFamily="IBM Plex Mono, monospace">{d.label}</text>
                          </g>
                        );
                      })}
                      <polygon points={apiPoly} fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 2" />
                      <polygon points={formPoly} fill="rgba(245,166,35,0.22)" stroke="#F5A623" strokeWidth="2" />
                    </svg>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[9.5px] font-mono uppercase text-[#788b9e]">Organ Risk Shift (API → Formulated)</div>
                    {radarData.map((d) => {
                      const delta = d.form - d.api;
                      const lvl = d.form >= 60 ? 'HIGH' : d.form >= 34 ? 'MODERATE' : 'LOW';
                      return (
                        <div key={d.label} className="space-y-0.5 text-[9.5px] font-mono">
                          <div className="flex justify-between">
                            <span className="text-[#e4ebf2]">{d.label}</span>
                            <span>
                              <span className="text-cyan-300">{d.api}</span> →{' '}
                              <strong className={lvl === 'HIGH' ? 'text-rose-400' : lvl === 'MODERATE' ? 'text-[#F5A623]' : 'text-emerald-300'}>{d.form}</strong>
                              <span className="text-[#788b9e] text-[8.5px] ml-1">({delta >= 0 ? `+${delta}` : delta})</span>
                            </span>
                          </div>
                          <div className="h-2 bg-[#131d27] overflow-hidden border border-[#223240]">
                            <div className="h-full transition-all duration-300" style={{ width: `${d.form}%`, backgroundColor: barColor(lvl) }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {rightTab === 'endpoints' && (
              <div className="space-y-2.5">
                {/* Sorted Endpoint Distribution Chart */}
                <div className="bg-[#0a1016] border border-[#263340] p-2">
                  <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-1">Top Endpoint Risk Ranking (0–100)</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 text-[8.5px] font-mono">
                    {[...assessment.endpoints].sort((a, b) => b.score - a.score).slice(0, 9).map((ep) => (
                      <div key={ep.id}>
                        <div className="flex justify-between"><span className="text-[#dce5ee] truncate">{ep.shortCode}</span><span className="text-[#9bb0be]">{ep.score}</span></div>
                        <div className="h-1.5 bg-[#15202b]"><div className="h-full" style={{ width: `${ep.score}%`, backgroundColor: barColor(ep.level) }} /></div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
                  <table className="w-full text-[9.5px] font-mono text-left">
                    <thead className="sticky top-0 bg-[#0d141c] text-[#788b9e] border-b border-[#263340]">
                      <tr><th className="py-1.5 pr-2">Layer</th><th className="py-1.5 pr-2">Endpoint</th><th className="py-1.5 pr-2">Score</th><th className="py-1.5 pr-2">Status</th><th className="py-1.5">Basis</th></tr>
                    </thead>
                    <tbody>
                      {assessment.endpoints.map((ep) => (
                        <tr key={ep.id} className="border-b border-[#1b2733] hover:bg-[#101821]">
                          <td className="py-1.5 pr-2 text-[#788b9e]">{ep.category}</td>
                          <td className="py-1.5 pr-2 text-[#e4ebf2]">{ep.label}</td>
                          <td className="py-1.5 pr-2">{ep.score}</td>
                          <td className="py-1.5 pr-2"><span className={`px-1 py-0.5 text-[8px] border ${levelBadge(ep.level)}`}>{ep.level}</span></td>
                          <td className="py-1.5 text-[#8fa9b3] text-[8.5px]">{ep.rationale}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {rightTab === 'formulation' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {assessment.nano_factors.map((nf) => (
                    <div key={nf.id} className="p-2 border border-[#263340] bg-[#0b1117] space-y-1 text-[9.5px] font-mono">
                      <div className="flex justify-between items-center">
                        <span className="text-[#e4ebf2] font-semibold">{nf.label}</span>
                        <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(nf.level)}`}>{nf.valueLabel}</span>
                      </div>
                      <div className="text-[8.5px] text-[#9bb0be] leading-snug">{nf.mechanism}</div>
                      <div className="text-[8.5px] text-[#F5A623]">↳ {nf.mitigation}</div>
                    </div>
                  ))}
                </div>
                {evaluatedExcipients.length > 0 && (
                  <div className="border border-[#263340] bg-[#0b1117] p-2">
                    <div className="text-[9px] font-mono uppercase text-[#788b9e] mb-1.5">Ingredient Audit ({activeRouteMeta.label})</div>
                    <div className="space-y-1 text-[9px] font-mono">
                      {evaluatedExcipients.map((e) => (
                        <div key={e.id} className="flex items-center justify-between gap-2 border-b border-[#182430] pb-1">
                          <span className="text-[#e4ebf2]">{e.name} ({e.concentrationPct.toFixed(2)}%) {e.isCustom && <span className="text-cyan-300">[NOVEL]</span>}</span>
                          <span className="text-[#8fa9b3]">{e.dailyDoseMg} mg/d</span>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setSoloTargetId(e.id)} className="px-1 py-0.5 text-[8px] border border-[#2b4052] text-cyan-300 hover:border-[#F5A623]">Solo</button>
                            <span className={`px-1 py-0.5 text-[8px] border ${levelBadge(e.riskLevel)}`}>{e.riskLevel}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'aop' && (
              <div className="bg-[#0a1016] border border-[#263340] p-2">
                <div className="text-[9px] font-mono text-[#788b9e] uppercase mb-2 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-[#F5A623]" />
                  Adverse Outcome Pathway (API + Excipients + Carrier → Organ Risk)
                </div>
                <svg viewBox="0 0 540 210" className="w-full h-auto block font-mono">
                  {[[118,42,210,52],[118,105,210,105],[118,168,210,158],[320,52,415,42],[320,105,415,105],[320,158,415,168],[320,105,415,42],[320,158,415,105]].map(([x1,y1,x2,y2], idx) => (
                    <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2a4152" strokeWidth="1.5" strokeDasharray="3 2" />
                  ))}
                  {[
                    { y: 24, t: `API: ${moleculeName.slice(0, 12)}`, sub: `${assessment.risk_contributors.apiPct}% share`, col: '#38bdf8' },
                    { y: 87, t: `Excipients (${excipients.length})`, sub: `${assessment.risk_contributors.excipientsPct}% share`, col: '#a855f7' },
                    { y: 150, t: activeCarrierLabel.slice(0, 16), sub: `${assessment.risk_contributors.nanoPct}% share`, col: '#F5A623' },
                  ].map((n) => (
                    <g key={n.t}>
                      <rect x="8" y={n.y} width="110" height="36" fill="#0d1822" stroke={n.col} strokeWidth="1.2" rx="2" />
                      <text x="63" y={n.y + 15} textAnchor="middle" fill="#e4ebf2" fontSize="8.5" fontWeight="bold">{n.t}</text>
                      <text x="63" y={n.y + 28} textAnchor="middle" fill={n.col} fontSize="8">{n.sub}</text>
                    </g>
                  ))}
                  {[
                    { y: 34, t: 'Reactive / hERG', sub: 'DNA / QT Trigger' },
                    { y: 87, t: 'CARPA / Hemolysis', sub: 'Membrane Stress' },
                    { y: 140, t: 'ROS / RES Uptake', sub: 'Nano-Bio Event' },
                  ].map((n) => (
                    <g key={n.t}>
                      <rect x="210" y={n.y} width="110" height="36" fill="#0b2a30" stroke="#19515a" strokeWidth="1.2" rx="2" />
                      <text x="265" y={n.y + 15} textAnchor="middle" fill="#72dce5" fontSize="8.5" fontWeight="bold">{n.t}</text>
                      <text x="265" y={n.y + 28} textAnchor="middle" fill="#9eb9c2" fontSize="7.5">{n.sub}</text>
                    </g>
                  ))}
                  {[
                    { y: 24, t: 'Liver / Heart', val: Math.max(assessment.organ_scores.liver.formulated, assessment.organ_scores.heart.formulated) },
                    { y: 87, t: 'Brain / Kidney', val: Math.max(assessment.organ_scores.brain.formulated, assessment.organ_scores.kidney.formulated) },
                    { y: 150, t: 'Lung / Systemic', val: assessment.organ_scores.lung.formulated },
                  ].map((n) => {
                    const col = n.val >= 60 ? '#f43f5e' : n.val >= 34 ? '#F5A623' : '#10b981';
                    return (
                      <g key={n.t}>
                        <rect x="415" y={n.y} width="115" height="36" fill="#0d1822" stroke={col} strokeWidth="1.4" rx="2" />
                        <text x="472" y={n.y + 15} textAnchor="middle" fill="#e4ebf2" fontSize="8.5" fontWeight="bold">{n.t}</text>
                        <text x="472" y={n.y + 28} textAnchor="middle" fill={col} fontSize="8">Score: {n.val}/100</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {rightTab === 'wetlab' && (
              <div className="space-y-1.5">
                {assessment.wet_lab_checklist.map((item) => (
                  <div key={item.assay} className="p-2 border border-[#263340] bg-[#0b1117] flex items-start justify-between gap-2 text-[9.5px] font-mono">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[#e4ebf2] font-semibold">
                        <FlaskConical className="w-3 h-3 text-[#F5A623]" />
                        {item.assay} <span className="text-cyan-300 text-[8.5px]">({item.standard})</span>
                      </div>
                      <div className="text-[8.5px] text-[#8fa9b3]">{item.reason}</div>
                    </div>
                    <span className={`px-1.5 py-0.5 text-[8px] border shrink-0 ${levelBadge(item.priority)}`}>{item.priority}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim Bottom Status Footer */}
      <div className="ws-panel px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[9px] font-mono text-[#788b9e]">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-emerald-300"><CheckCircle2 className="w-3 h-3" /> Engine: 19Bench Local</span>
          <span>| 6-Step Guided Flow</span>
          <span>| 14 Routes</span>
          <span>| Hover Tips Active</span>
        </div>
        <div className="flex items-center gap-1 text-amber-300">
          {assessment.composite_level === 'HIGH' ? <ShieldAlert className="w-3 h-3 text-rose-400" /> : <AlertTriangle className="w-3 h-3" />}
          Gate: WET-LAB / OECD VALIDATION REQUIRED · EXP_ID: {ledger.experiment_id}
        </div>
      </div>
    </div>
  );
};
