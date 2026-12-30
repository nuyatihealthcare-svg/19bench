import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Atom,
  Beaker,
  BookOpen,
  Calculator,
  Copy,
  Download,
  ExternalLink,
  Factory,
  FlaskConical,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { ExperimentLedger } from '../../types/experiment';
import type {
  Module8Assessment,
  NanoApiProfile,
  NanoCarrierType,
  NanoDosageForm,
  NanoDosingFrequency,
  NanoExcipient,
  NanoFormulationVariant,
  NanoPatientGroup,
  NanoReleaseGoal,
  NanoRoute,
  NanoTargetSite,
} from '../../types/module8';
import {
  buildApiFromLedger,
  calcAreaToVolume,
  calcArrheniusK,
  calcDaviesHlb,
  calcDlPct,
  calcEePct,
  calcF2Similarity,
  calcOsmolarity,
  calcPdi,
  calcSsa,
  calcT90,
  calcYieldPct,
  CARRIER_META,
  computeGapAnalysis,
  createInitialModule8Assessment,
  EVALUATION_TEST_MATRIX,
  EXCIPIENT_PRESETS,
  exportNanoBmrCsv,
  fitReleaseKinetics,
  formatScaledMass,
  formatScaledVol,
  PRACTICAL_PITFALLS,
  recommendCarriers,
  simulateVariant,
  toLegacyNanoBatch,
} from './nanoEngine';
import { buildScholarSearchUrl, fetchNanoLiterature } from './NanoLiteratureClient';
import { buildApiFromModule2Mol, fetchApiFromPubChem, inferBarrierTriggers } from './NanoApiLookup';
import { NanoCarrier3D } from './NanoCarrier3D';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

type M8Tab = 'gap' | 'carrier' | 'builder' | 'visuals' | 'formulas' | 'scaleup';

const ROUTES: Array<{ value: NanoRoute; label: string }> = [
  { value: 'ORAL', label: 'Oral' },
  { value: 'IV_PARENTERAL', label: 'IV / Parenteral' },
  { value: 'OCULAR', label: 'Ocular' },
  { value: 'TOPICAL_TRANSDERMAL', label: 'Topical / Transdermal' },
  { value: 'PULMONARY', label: 'Pulmonary' },
  { value: 'NASAL', label: 'Nasal' },
];

const CARRIERS = Object.keys(CARRIER_META) as NanoCarrierType[];

const ROLE_LABELS: Record<NanoExcipient['role'], string> = {
  CORE_LIPID: 'Core Lipid',
  LIQUID_LIPID: 'Liquid Lipid / Oil',
  POLYMER: 'Polymer',
  SURFACTANT: 'Surfactant',
  CO_SURFACTANT: 'Co-Surfactant',
  SOLVENT: 'Solvent',
  CRYOPROTECTANT: 'Cryoprotectant',
  BUFFER: 'Buffer / Vehicle',
  STEALTH_PEG: 'PEG Stealth',
  TARGETING_LIGAND: 'Targeting Ligand',
};

function downloadSvgAsPng(svgId: string, title: string, filename: string) {
  const el = document.getElementById(svgId);
  if (!el) return;
  const clone = el.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = clone.viewBox?.baseVal;
  const w = vb && vb.width > 0 ? vb.width : 360;
  const h = vb && vb.height > 0 ? vb.height : 190;
  clone.setAttribute('width', String(w * 2));
  clone.setAttribute('height', String(h * 2));
  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w * 2;
    canvas.height = h * 2 + 34;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillText(title, 16, 24);
      ctx.drawImage(img, 0, 34, w * 2, h * 2);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

export const Module8NanoWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const assessment = useMemo<Module8Assessment>(() => {
    if (ledger.module8_assessment?.api && ledger.module8_assessment?.variants?.length) {
      return ledger.module8_assessment;
    }
    return createInitialModule8Assessment(ledger);
  }, [ledger]);

  const [tab, setTab] = useState<M8Tab>('gap');
  const [litLoading, setLitLoading] = useState(false);
  const [litStatus, setLitStatus] = useState<string | null>(null);
  const [scaleMult, setScaleMult] = useState(100);
  const [apiSearchText, setApiSearchText] = useState(assessment.api.name);
  const [apiLookupLoading, setApiLookupLoading] = useState(false);
  const [apiLookupMsg, setApiLookupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [exSearch, setExSearch] = useState('');
  const [exLiveLoading, setExLiveLoading] = useState(false);
  const [exLiveMsg, setExLiveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingCarrierSwap, setPendingCarrierSwap] = useState<NanoCarrierType | null>(null);
  const [showAllCarriers, setShowAllCarriers] = useState(false);

  // Formula calculator interactive inputs
  const [cSd, setCSd] = useState(28);
  const [cMean, setCMean] = useState(140);
  const [cRho, setCRho] = useState(1.1);
  const [cWTotal, setCWTotal] = useState(100);
  const [cWFree, setCWFree] = useState(12);
  const [cWCarrier, setCWCarrier] = useState(400);
  const [cWRec, setCWRec] = useState(440);
  const [cHlbHyd, setCHlbHyd] = useState(12.5);
  const [cHlbLip, setCHlbLip] = useState(4.75);
  const [cConc, setCConc] = useState(9.0);
  const [cMw, setCMw] = useState(58.44);
  const [cIons, setCIons] = useState(2);
  const [cF2Ref, setCF2Ref] = useState('0,18,35,52,68,82,92');
  const [cF2Test, setCF2Test] = useState('0,15,31,49,64,79,89');
  const [cArrA, setCArrA] = useState(1e8);
  const [cArrEa, setCArrEa] = useState(65);
  const [cArrT, setCArrT] = useState(25);

  const activeVariant =
    assessment.variants.find((v) => v.id === assessment.activeVariantId) || assessment.variants[0];
  const topRec = assessment.recommendations[0];

  const commit = (next: Module8Assessment) => {
    const active = next.variants.find((v) => v.id === next.activeVariantId) || next.variants[0];
    updateLedger((prev) => ({
      ...prev,
      module8_assessment: { ...next, updatedAt: new Date().toISOString() },
      m8: active ? toLegacyNanoBatch(active) : prev.m8,
    }));
  };

  const updateApi = (patch: Partial<NanoApiProfile>) => {
    const api = { ...assessment.api, ...patch };
    const gapReport = computeGapAnalysis(api);
    const recommendations = recommendCarriers(api, gapReport);
    commit({ ...assessment, api, gapReport, recommendations });
  };

  const syncFromLedger = () => {
    const api = buildApiFromLedger(ledger, assessment.api);
    const inferred = inferBarrierTriggers(api);
    const merged = { ...api, ...inferred };
    setApiSearchText(merged.name);
    const gapReport = computeGapAnalysis(merged);
    const recommendations = recommendCarriers(merged, gapReport);
    commit({ ...assessment, api: merged, gapReport, recommendations });
    setApiLookupMsg({ ok: true, text: `Loaded "${merged.name}" from active ledger (M1/M2/M5) and auto-detected barriers.` });
  };

  const handleFetchByName = async () => {
    setApiLookupLoading(true);
    setApiLookupMsg(null);
    const res = await fetchApiFromPubChem(apiSearchText || assessment.api.name, assessment.api, 'name');
    setApiLookupLoading(false);
    if (res.ok && res.patch) {
      updateApi(res.patch);
      setApiSearchText(res.patch.name || apiSearchText);
    }
    setApiLookupMsg({ ok: res.ok, text: res.message });
  };

  const handleFetchBySmiles = async () => {
    setApiLookupLoading(true);
    setApiLookupMsg(null);
    const res = await fetchApiFromPubChem(assessment.api.smiles, assessment.api, 'smiles');
    setApiLookupLoading(false);
    if (res.ok && res.patch) {
      updateApi(res.patch);
      setApiSearchText(res.patch.name || apiSearchText);
    }
    setApiLookupMsg({ ok: res.ok, text: res.message });
  };

  const handleLoadLigand = (molId: string) => {
    if (!molId) return;
    if (molId === '__LEDGER__') {
      syncFromLedger();
      return;
    }
    const mol = ledger.module2_molecules?.find((m) => m.mol_id === molId);
    if (!mol) return;
    const patch = buildApiFromModule2Mol(mol, assessment.api);
    updateApi(patch);
    setApiSearchText(patch.name || mol.mol_id);
    setApiLookupMsg({
      ok: true,
      text: `Loaded ligand ${mol.mol_id} (${patch.name}) — auto-filled MW ${patch.mw} Da, logP ${patch.logP}, est. solubility ${patch.solubilityMgMl} mg/mL, and ADME barrier triggers.`,
    });
  };

  const handleAutoDetectTriggers = () => {
    const triggers = inferBarrierTriggers(assessment.api);
    updateApi(triggers);
    setApiLookupMsg({
      ok: true,
      text: `Re-evaluated Active Barrier & Risk Triggers for ${assessment.api.name} (${assessment.api.route.replace(/_/g, ' ')}, dose ${assessment.api.doseMg} mg).`,
    });
  };

  const runLiteratureFetch = async (carrierOverride?: NanoCarrierType) => {
    const carrier = carrierOverride || topRec?.carrier || activeVariant.carrier;
    setLitLoading(true);
    setLitStatus(null);
    const refs = await fetchNanoLiterature(assessment.api.name, carrier);
    setLitLoading(false);
    if (refs.length > 0) {
      commit({
        ...assessment,
        literature: refs,
        literatureQuery: `${assessment.api.name} + ${carrier}`,
      });
      setLitStatus(`Fetched ${refs.length} peer-reviewed records from Europe PMC / PubMed.`);
    } else {
      setLitStatus('No direct indexed hit returned (or offline). Use the direct PubMed link below.');
    }
  };

  const createVariantFromCarrier = (carrier: NanoCarrierType) => {
    const nextIdx = assessment.variants.length + 1;
    const id = `N${nextIdx}`;
    const meta = CARRIER_META[carrier];
    const nv = simulateVariant({
      id,
      label: `${meta.short} Variant ${nextIdx}`,
      carrier,
      route: assessment.api.route,
      apiMassMg: assessment.api.doseMg,
      aqueousVolumeMl: 20,
      overagePct: 5,
      processLossPct: 4,
      scaleFactor: 10,
      excipients: meta.defaultExcipients.map((e, i) => ({ ...e, id: `ex_${id}_${i}` })),
      pegylated: carrier === 'LIPOSOME' || carrier === 'LNP',
      targeted: assessment.api.eprOrActiveTarget,
    });
    commit({ ...assessment, variants: [...assessment.variants, nv], activeVariantId: id });
    setTab('builder');
  };

  const duplicateVariant = (src: NanoFormulationVariant) => {
    const id = `N${assessment.variants.length + 1}`;
    const copy = simulateVariant({
      ...JSON.parse(JSON.stringify(src)),
      id,
      label: `${src.label} (Copy)`,
    });
    commit({ ...assessment, variants: [...assessment.variants, copy], activeVariantId: id });
  };

  const updateVariant = (mutator: (v: NanoFormulationVariant) => NanoFormulationVariant) => {
    const variants = assessment.variants.map((v) => {
      if (v.id !== activeVariant.id) return v;
      const changed = mutator(v);
      return simulateVariant(changed);
    });
    commit({ ...assessment, variants });
  };

  const deleteVariant = (id: string) => {
    if (assessment.variants.length <= 1) return;
    const remaining = assessment.variants.filter((v) => v.id !== id);
    commit({
      ...assessment,
      variants: remaining,
      activeVariantId: assessment.activeVariantId === id ? remaining[0].id : assessment.activeVariantId,
      lockedVariantId: assessment.lockedVariantId === id ? undefined : assessment.lockedVariantId,
    });
  };

  const loadCarrierDefaults = (carrierOverride?: NanoCarrierType) => {
    const target = carrierOverride || activeVariant.carrier;
    const defaults = CARRIER_META[target].defaultExcipients.map((e, i) => ({
      ...e,
      id: `ex_${activeVariant.id}_${target}_${Date.now()}_${i}`,
    }));
    updateVariant((v) => ({ ...v, carrier: target, excipients: defaults }));
    setPendingCarrierSwap(null);
    setExLiveMsg({
      ok: true,
      text: `Loaded ${defaults.length} recommended default excipients for ${CARRIER_META[target].label}.`,
    });
  };

  const addPresetExcipient = (preset: { name: string; role: NanoExcipient['role']; massMg: number; hlb?: number; notes?: string }) => {
    updateVariant((v) => ({
      ...v,
      excipients: [
        ...v.excipients,
        {
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: preset.name,
          role: preset.role,
          massMg: preset.massMg,
          hlb: preset.hlb,
          notes: preset.notes,
        },
      ],
    }));
    setExSearch('');
    setExLiveMsg({ ok: true, text: `Added "${preset.name}" (${preset.role}${preset.hlb != null ? `, HLB ${preset.hlb}` : ''}).` });
  };

  const handleLiveFindExcipient = async () => {
    const q = exSearch.trim();
    if (!q) return;
    setExLiveLoading(true);
    setExLiveMsg(null);
    try {
      const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/Title,XLogP,MolecularWeight/JSON`;
      const res = await fetch(url);
      if (!res.ok) {
        setExLiveMsg({ ok: false, text: `No exact PubChem match for "${q}". Pick a preset below or click + Add Excipient.` });
        setExLiveLoading(false);
        return;
      }
      const data = await res.json();
      const prop = data?.PropertyTable?.Properties?.[0];
      const title = prop?.Title || q;
      const xlogp = Number(prop?.XLogP);
      // Rough Davies-inspired HLB hint from XLogP (clamped 1..20)
      const estHlb = Number.isFinite(xlogp) ? Number(Math.max(1, Math.min(20, 14 - xlogp * 1.4)).toFixed(1)) : 12;
      const role: NanoExcipient['role'] = Number.isFinite(xlogp) && xlogp >= 4 ? 'LIQUID_LIPID' : 'SURFACTANT';
      addPresetExcipient({ name: title, role, massMg: 50, hlb: estHlb, notes: `PubChem live (CID ${prop?.CID ?? '—'}, est. HLB)` });
      setExLiveMsg({ ok: true, text: `Added "${title}" from PubChem (CID ${prop?.CID ?? '—'}) · est. HLB ${estHlb}. Verify HLB/role for your grade.` });
    } catch {
      setExLiveMsg({ ok: false, text: 'Could not reach PubChem right now. Select from the curated presets below.' });
    }
    setExLiveLoading(false);
  };

  const toggleLock = () => {
    const nextLock = assessment.lockedVariantId === activeVariant.id ? undefined : activeVariant.id;
    commit({ ...assessment, lockedVariantId: nextLock });
  };

  const downloadBmrCsv = () => {
    const csv = exportNanoBmrCsv(activeVariant, scaleMult);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeVariant.id}_${activeVariant.carrier}_BMR_${scaleMult}x.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Formula calculator outputs
  const fPdi = calcPdi(cSd, cMean);
  const fSsa = calcSsa(cRho, cMean);
  const fAv = calcAreaToVolume(cMean / 2);
  const fEe = calcEePct(cWTotal, cWFree);
  const fEnt = Math.max(0, cWTotal - cWFree);
  const fDl = calcDlPct(fEnt, cWCarrier);
  const fYield = calcYieldPct(cWRec, cWTotal, cWCarrier);
  const fHlb = calcDaviesHlb(cHlbHyd, cHlbLip);
  const fOsm = calcOsmolarity(cConc, cMw, cIons);
  const f2RefArr = cF2Ref.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
  const f2TestArr = cF2Test.split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
  const f2Val = calcF2Similarity(f2RefArr, f2TestArr);
  const fArrK = calcArrheniusK(cArrA, cArrEa, cArrT);
  const fT90 = calcT90(fArrK);

  const gap = assessment.gapReport;

  return (
    <div data-module="08" className="min-h-screen bg-[#070B0F] text-slate-100 p-4 md:p-5 space-y-4 font-sans">
      {/* Header + KPI Telemetry */}
      <div className="bg-[#0C131A] border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2 py-1 rounded bg-[#F5A623]/15 border border-[#F5A623]/40 text-[#F5A623] font-mono text-xs font-semibold">
              08/19
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
                Nanotechnology Formula, Gap Engine &amp; Batch Workbench
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                  8-DOMAIN + 3D + BMR
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Gated nanocarrier necessity analysis, PubMed/Europe PMC evidence, N1/N2/N3 builder, 3D rotating carrier, CQA formulas &amp; commercial scale-up
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={toggleLock}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                assessment.lockedVariantId === activeVariant.id
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#F5A623]/15 border-[#F5A623]/40 text-[#F5A623] hover:bg-[#F5A623]/25'
              }`}
            >
              {assessment.lockedVariantId === activeVariant.id ? (
                <>
                  <Lock className="w-3.5 h-3.5" /> Locked ({activeVariant.id})
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5" /> Lock {activeVariant.id}
                </>
              )}
            </button>
          </div>
        </div>

        {/* KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 font-mono text-center">
          {[
            { k: 'BCS Class', v: `Class ${gap.bcsClass}`, c: gap.bcsClass === 'I' ? 'text-emerald-300' : 'text-amber-300' },
            { k: 'D₀ Ratio', v: gap.doRatio > 999 ? '>999' : String(gap.doRatio), c: gap.doRatio > 10 ? 'text-rose-300' : 'text-cyan-300' },
            { k: 'Nano Score', v: `${gap.weightedScore}/100`, c: gap.weightedScore >= 55 ? 'text-amber-300' : 'text-sky-300' },
            { k: 'Best Carrier', v: topRec ? CARRIER_META[topRec.carrier].short : '—', c: 'text-emerald-300' },
            { k: `${activeVariant.id} EE%`, v: `${(activeVariant.wetLabEePct ?? activeVariant.predictedEePct).toFixed(1)}%`, c: 'text-emerald-300' },
            { k: `${activeVariant.id} DL%`, v: `${activeVariant.predictedDlPct.toFixed(1)}%`, c: 'text-cyan-300' },
            { k: 'Size (nm)', v: `${activeVariant.wetLabSizeNm ?? activeVariant.predictedSizeNm}`, c: 'text-amber-200' },
            { k: 'PDI', v: `${activeVariant.wetLabPdi ?? activeVariant.predictedPdi}`, c: (activeVariant.wetLabPdi ?? activeVariant.predictedPdi) <= 0.3 ? 'text-emerald-300' : 'text-rose-300' },
          ].map((m) => (
            <div key={m.k} className="bg-[#0B2A30] border border-cyan-900/60 rounded-lg px-2 py-1.5">
              <div className="text-[9px] text-cyan-400/80 uppercase">{m.k}</div>
              <div className={`text-xs font-bold ${m.c}`}>{m.v}</div>
            </div>
          ))}
        </div>

        {/* Variant Switcher Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          <span className="text-[11px] font-mono text-slate-400">Variants:</span>
          {assessment.variants.map((v) => (
            <div
              key={v.id}
              onClick={() => commit({ ...assessment, activeVariantId: v.id })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition ${
                v.id === activeVariant.id
                  ? 'bg-[#0B2A30] border-[#F5A623] text-amber-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <span className="font-mono font-bold">{v.id}</span>
              <span className="text-[11px] opacity-85">{v.label}</span>
              {assessment.lockedVariantId === v.id && <Lock className="w-3 h-3 text-emerald-400" />}
              {assessment.variants.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteVariant(v.id);
                  }}
                  className="opacity-40 hover:opacity-100 hover:text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => duplicateVariant(activeVariant)}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] flex items-center gap-1"
          >
            <Copy className="w-3 h-3" /> Clone {activeVariant.id}
          </button>
        </div>
      </div>

      {/* 6-Tab Navigation */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['gap', '1. API & 8-Domain Gap', ShieldAlert],
          ['carrier', '2. Carrier AI & Literature', BookOpen],
          ['builder', '3. N1/N2/N3 Builder', FlaskConical],
          ['visuals', '4. 3D Carrier & Graphs', Atom],
          ['formulas', '5. Formula & CQA Calc', Calculator],
          ['scaleup', '6. Scale-Up & BMR', Factory],
        ] as Array<[M8Tab, string, React.FC<{ className?: string }>]>).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition ${
              tab === id
                ? 'bg-[#F5A623]/15 border-[#F5A623]/60 text-[#F5A623]'
                : 'bg-[#0C131A] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: API INPUT + 8-DOMAIN GAP ENGINE */}
      {tab === 'gap' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left: Guided API Sourcing -> Route & Dose -> Properties & Barriers */}
          <div className="xl:col-span-5 bg-[#0C131A] border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <Beaker className="w-4 h-4" /> Step 1 · Source API &amp; Auto-Fill
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-300 truncate max-w-[180px]">
                {assessment.api.sourceLabel}
              </span>
            </div>

            {/* Live Search by API Name */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">
                  Search API Name (Live PubChem Auto-Fill)
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={apiSearchText}
                    onChange={(e) => setApiSearchText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleFetchByName();
                    }}
                    placeholder="e.g., Paclitaxel, Curcumin, Ibuprofen, Ritonavir…"
                    className="flex-1 bg-slate-950 border border-slate-700 focus:border-[#F5A623] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button
                    onClick={() => void handleFetchByName()}
                    disabled={apiLookupLoading}
                    className="px-3 py-1.5 rounded-lg bg-[#F5A623] hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs flex items-center gap-1 shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" /> {apiLookupLoading ? 'Finding…' : 'Find & Fill'}
                  </button>
                </div>
              </div>

              {/* Paste Canonical SMILES */}
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">
                  Or Paste Canonical SMILES
                </label>
                <div className="flex gap-1.5">
                  <input
                    value={assessment.api.smiles}
                    onChange={(e) => updateApi({ smiles: e.target.value })}
                    placeholder="Paste SMILES string…"
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-cyan-200 outline-none"
                  />
                  <button
                    onClick={() => void handleFetchBySmiles()}
                    disabled={apiLookupLoading}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-mono text-cyan-300 shrink-0"
                  >
                    Resolve
                  </button>
                </div>
              </div>

              {/* Load Ligand from Earlier Modules (L1, L2, ...) */}
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">
                  Or Load Ligand from Earlier Modules (M1 / M2 / M5)
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    handleLoadLigand(e.target.value);
                    e.target.value = '';
                  }}
                  className="w-full bg-slate-950 border border-cyan-700/60 rounded-lg px-2.5 py-1.5 text-xs text-cyan-200"
                >
                  <option value="">Select a saved ligand or active ledger…</option>
                  <option value="__LEDGER__">Active Ledger — {ledger.molecule_name || 'Current API'} (M1 / M2 / M5)</option>
                  {(ledger.module2_molecules || []).map((mol) => (
                    <option key={mol.mol_id} value={mol.mol_id}>
                      {mol.mol_id} — {mol.identity?.common_name || mol.identity?.iupac_name || 'Ligand'} (MW {mol.props?.mw?.toFixed(1) ?? '—'})
                    </option>
                  ))}
                </select>
              </div>

              {apiLookupMsg && (
                <div
                  className={`rounded-lg px-2.5 py-2 text-[11px] border ${
                    apiLookupMsg.ok
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-500/10 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {apiLookupMsg.text}
                </div>
              )}
            </div>

            {/* Step 2: Clinical & Dosage Design Context */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-[11px] font-mono uppercase text-amber-300 font-semibold">
                Step 2 · Route, Dose &amp; Target Product Profile
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#0B2A30]/50 border border-cyan-800/60 rounded-lg p-2.5">
                <div>
                  <label className="text-[10.5px] font-mono text-cyan-300 block mb-1">Route of Admin.</label>
                  <select
                    value={assessment.api.route}
                    onChange={(e) => {
                      const nextRoute = e.target.value as NanoRoute;
                      const triggers = inferBarrierTriggers({ ...assessment.api, route: nextRoute });
                      updateApi({ route: nextRoute, ...triggers });
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    {ROUTES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-cyan-300 block mb-1">Target Dose (mg)</label>
                  <input
                    type="number"
                    step="any"
                    value={assessment.api.doseMg}
                    onChange={(e) => updateApi({ doseMg: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-amber-200"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-cyan-300 block mb-1">Release Profile</label>
                  <select
                    value={assessment.api.releaseGoal ?? 'SUSTAINED_12_24H'}
                    onChange={(e) => updateApi({ releaseGoal: e.target.value as NanoReleaseGoal })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    <option value="IMMEDIATE">Immediate Release</option>
                    <option value="SUSTAINED_12_24H">Sustained (12–24 h)</option>
                    <option value="PULSATILE">Pulsatile</option>
                    <option value="SITE_TRIGGERED">Site / pH-Triggered</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-cyan-300 block mb-1">Target Site / Organ</label>
                  <select
                    value={assessment.api.targetSite ?? 'SYSTEMIC'}
                    onChange={(e) => updateApi({ targetSite: e.target.value as NanoTargetSite })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    <option value="SYSTEMIC">Systemic</option>
                    <option value="BRAIN_BBB">Brain (BBB)</option>
                    <option value="TUMOR">Tumor / Inflamed</option>
                    <option value="LIVER_RES">Liver / RES</option>
                    <option value="OCULAR">Ocular</option>
                    <option value="SKIN">Skin / Dermal</option>
                    <option value="LUNG">Lung / Pulmonary</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-slate-300 block mb-1">Dosing Frequency</label>
                  <select
                    value={assessment.api.dosingFrequency ?? 'BID'}
                    onChange={(e) => updateApi({ dosingFrequency: e.target.value as NanoDosingFrequency })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    <option value="SINGLE">Single Dose</option>
                    <option value="QD">Once Daily (QD)</option>
                    <option value="BID">Twice Daily (BID)</option>
                    <option value="TID">Three Times Daily (TID)</option>
                    <option value="WEEKLY">Weekly / Depot</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-slate-300 block mb-1">Patient Group</label>
                  <select
                    value={assessment.api.patientGroup ?? 'ADULT'}
                    onChange={(e) => updateApi({ patientGroup: e.target.value as NanoPatientGroup })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    <option value="ADULT">Adult</option>
                    <option value="PEDIATRIC">Pediatric</option>
                    <option value="GERIATRIC">Geriatric</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-slate-300 block mb-1">Target pH</label>
                  <select
                    value={String(assessment.api.targetPh ?? 6.8)}
                    onChange={(e) => updateApi({ targetPh: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono"
                  >
                    <option value="1.2">1.2 — Gastric</option>
                    <option value="5.5">5.5 — Tumor / Skin</option>
                    <option value="6.8">6.8 — Intestinal</option>
                    <option value="7.4">7.4 — Blood / Ocular</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-mono text-slate-300 block mb-1">Final Dosage Form</label>
                  <select
                    value={assessment.api.dosageForm ?? 'CAPSULE_TABLET'}
                    onChange={(e) => updateApi({ dosageForm: e.target.value as NanoDosageForm })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                  >
                    <option value="NANOSUSPENSION">Nanosuspension</option>
                    <option value="LYOPHILIZED_CAKE">Lyophilized Cake</option>
                    <option value="CAPSULE_TABLET">Capsule / Tablet</option>
                    <option value="GEL_CREAM">Gel / Cream</option>
                    <option value="EYE_DROPS">Eye Drops</option>
                    <option value="INHALER">Inhaler</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Auto-Filled Physicochemical Properties */}
            <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-800">
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Permeability</label>
                <select
                  value={assessment.api.permeabilityClass}
                  onChange={(e) => updateApi({ permeabilityClass: e.target.value as 'HIGH' | 'LOW' })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="HIGH">High Permeability</option>
                  <option value="LOW">Low Permeability</option>
                </select>
              </div>
              {[
                { label: 'MW (Da)', k: 'mw' as const },
                { label: 'logP', k: 'logP' as const },
                { label: 'Solubility (mg/mL)', k: 'solubilityMgMl' as const },
                { label: 'Melting Pt (°C)', k: 'meltingPointC' as const },
                { label: 'Half-life t½ (h)', k: 'tHalfHr' as const },
              ].map((f) => (
                <div key={f.k}>
                  <label className="text-[10.5px] font-mono text-slate-400 block mb-1">{f.label}</label>
                  <input
                    type="number"
                    step="any"
                    value={assessment.api[f.k]}
                    onChange={(e) => updateApi({ [f.k]: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono"
                  />
                </div>
              ))}
            </div>

            {/* Step 3: Active Barrier & Risk Triggers */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-mono uppercase text-cyan-300">
                  Step 3 · Active Barrier &amp; Risk Triggers
                </div>
                <button
                  onClick={handleAutoDetectTriggers}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono text-amber-300 flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> Auto-Detect
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {([
                  ['effluxSubstrate', 'P-gp / BCRP / MRP efflux'],
                  ['firstPassHigh', 'High first-pass metabolism'],
                  ['bbbOrTissueBarrier', 'BBB / ocular / mucus barrier'],
                  ['intracellularTarget', 'Intracellular / endosomal'],
                  ['chemicalLabile', 'Chemical / enzymatic lability'],
                  ['cmaxToxicity', 'Cmax toxicity / narrow TI'],
                  ['eprOrActiveTarget', 'EPR / active targeting'],
                  ['resUptakeDesired', 'RES / macrophage targeting'],
                  ['foodEffectHigh', 'High food-effect swing'],
                  ['polymorphRisk', 'Polymorph / amorphous risk'],
                  ['excipientIncompat', 'Solubilizer incompatibility'],
                  ['coDeliveryNeeded', 'Co-delivery / bioenhancer'],
                  ['lowDosePotency', 'High-potency micro-dose'],
                  ['sterileRequired', 'Sterile / aseptic required'],
                ] as Array<[keyof NanoApiProfile, string]>).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded px-2 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(assessment.api[k])}
                      onChange={(e) => updateApi({ [k]: e.target.checked })}
                      className="accent-[#F5A623]"
                    />
                    <span className="truncate">{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Right: 8-Domain Gap Severity Breakdown */}
          <div className="xl:col-span-7 space-y-4">
            {/* 8-Domain Gap Bars */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <h3 className="text-sm font-bold">8-Domain Gap Severity Breakdown</h3>
              <div className="space-y-2">
                {gap.domains.map((d) => (
                  <div key={d.id} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span>{d.domain} <span className="font-normal text-slate-500">({d.weight}% wt)</span></span>
                      <span className={d.status === 'CRITICAL' ? 'text-rose-700' : d.status === 'ELEVATED' ? 'text-amber-700' : 'text-emerald-700'}>
                        {d.score}/100 · {d.status}
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-200 rounded overflow-hidden">
                      <div
                        className={`h-full ${d.status === 'CRITICAL' ? 'bg-rose-500' : d.status === 'ELEVATED' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${d.score}%` }}
                      />
                    </div>
                    <div className="text-[10.5px] text-slate-600">{d.drivers.join(' · ')}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5" style={{ color: '#0F172A' }}>
                  <strong>D₀ = Dose / (Sol × 250 mL)</strong> = {assessment.api.doseMg} / ({assessment.api.solubilityMgMl} × 250) = <strong>{gap.doRatio}</strong> · BCS <strong>Class {gap.bcsClass}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('carrier')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#F5A623] hover:bg-amber-400 text-black font-semibold text-xs"
                >
                  Next Step → 2. Carrier AI &amp; Literature
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CARRIER AI & LIVE LITERATURE */}
      {tab === 'carrier' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {(showAllCarriers ? assessment.recommendations : assessment.recommendations.slice(0, 3)).map((rec, idx) => (
              <div
                key={rec.carrier}
                className={`m7-white-box rounded-xl border p-4 space-y-2.5 ${idx === 0 ? 'border-emerald-500 ring-1 ring-emerald-400' : 'border-slate-300'}`}
                style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold flex items-center gap-2">
                      {idx === 0 && <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />}
                      <span>#{idx + 1} {rec.label}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">{rec.primaryMethod}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-mono text-xs font-bold shrink-0">
                    {rec.score}%
                  </span>
                </div>
                <p className="text-xs text-slate-700">{rec.rationale}</p>
                <div className="grid grid-cols-4 gap-1.5 text-[10.5px] font-mono text-center bg-slate-50 border border-slate-200 rounded p-2">
                  <div><span className="text-slate-500 block">Size</span><strong>{rec.targetSizeNm} nm</strong></div>
                  <div><span className="text-slate-500 block">PDI</span><strong>{rec.targetPdi}</strong></div>
                  <div><span className="text-slate-500 block">EE%</span><strong>{rec.expectedEePct}%</strong></div>
                  <div><span className="text-slate-500 block">DL%</span><strong>{rec.expectedDlPct}%</strong></div>
                </div>
                <details className="text-xs">
                  <summary className="cursor-pointer font-semibold text-sky-700">Step-by-Step SOP ({rec.processSteps.length} steps)</summary>
                  <ol className="list-decimal list-inside space-y-1 mt-1.5 text-[11px] text-slate-700">
                    {rec.processSteps.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                </details>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => createVariantFromCarrier(rec.carrier)}
                    className="px-3 py-1.5 rounded-lg bg-[#F5A623] text-black font-semibold text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create N{assessment.variants.length + 1}
                  </button>
                  <button
                    onClick={() => void runLiteratureFetch(rec.carrier)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs flex items-center gap-1"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Literature
                  </button>
                </div>
              </div>
            ))}
          </div>

          {assessment.recommendations.length > 3 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllCarriers((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-cyan-300"
              >
                {showAllCarriers ? 'Hide Alternatives (Show Top 3)' : `Show ${assessment.recommendations.length - 3} More Alternative Carriers`}
              </button>
            </div>
          )}

          {/* Live Literature Evidence Panel */}
          <div className="bg-[#0C131A] border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                  <BookOpen className="w-4 h-4" /> Real-World Evidence (Europe PMC / PubMed)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Live open-access citations for <strong>{assessment.api.name}</strong> + recommended nanocarrier.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void runLiteratureFetch()}
                  disabled={litLoading}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {litLoading ? 'Searching…' : 'Fetch Live References'}
                </button>
                {assessment.literature.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const txt = assessment.literature
                        .map((r, i) => `${i + 1}. ${r.authors} (${r.year}). ${r.title} ${r.journal}. ${r.url}`)
                        .join('\n\n');
                      const url = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8;' }));
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${assessment.api.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_references.txt`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-xs flex items-center gap-1 text-emerald-300"
                  >
                    <Download className="w-3 h-3" /> Export Refs
                  </button>
                )}
                <a
                  href={buildScholarSearchUrl(assessment.api.name, topRec?.carrier || activeVariant.carrier)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-xs flex items-center gap-1 text-amber-300"
                >
                  Open PubMed <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
            {litStatus && <div className="text-xs font-mono text-emerald-300">{litStatus}</div>}
            {assessment.literature.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {assessment.literature.map((ref) => (
                  <a
                    key={ref.id}
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg p-3 space-y-1 transition"
                  >
                    <div className="text-xs font-semibold text-white leading-snug">{ref.title}</div>
                    <div className="text-[10.5px] text-slate-400">{ref.authors}</div>
                    <div className="text-[10px] font-mono text-cyan-300 flex items-center justify-between">
                      <span>{ref.journal} ({ref.year})</span>
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/20">{ref.source}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: N1/N2/N3 BUILDER */}
      {tab === 'builder' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 bg-[#0C131A] border border-slate-800 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Variant Label</label>
                <input
                  value={activeVariant.label}
                  onChange={(e) => updateVariant((v) => ({ ...v, label: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Nanocarrier</label>
                <select
                  value={activeVariant.carrier}
                  onChange={(e) => {
                    const nextCarrier = e.target.value as NanoCarrierType;
                    updateVariant((v) => ({ ...v, carrier: nextCarrier }));
                    setPendingCarrierSwap(nextCarrier);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-amber-300"
                >
                  {CARRIERS.map((c) => <option key={c} value={c}>{CARRIER_META[c].label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">API Mass (mg)</label>
                <input
                  type="number"
                  value={activeVariant.apiMassMg}
                  onChange={(e) => updateVariant((v) => ({ ...v, apiMassMg: Number(e.target.value) }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Aqueous Vol (mL)</label>
                <input
                  type="number"
                  value={activeVariant.aqueousVolumeMl}
                  onChange={(e) => updateVariant((v) => ({ ...v, aqueousVolumeMl: Number(e.target.value) }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Overage (%)</label>
                <input
                  type="number"
                  value={activeVariant.overagePct}
                  onChange={(e) => updateVariant((v) => ({ ...v, overagePct: Number(e.target.value) }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-mono text-slate-400 block mb-1">Process Loss (%)</label>
                <input
                  type="number"
                  value={activeVariant.processLossPct}
                  onChange={(e) => updateVariant((v) => ({ ...v, processLossPct: Number(e.target.value) }))}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <label className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 cursor-pointer">
                <input type="checkbox" checked={activeVariant.pegylated} onChange={(e) => updateVariant((v) => ({ ...v, pegylated: e.target.checked }))} className="accent-emerald-400" />
                PEGylated Stealth Corona
              </label>
              <label className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 cursor-pointer">
                <input type="checkbox" checked={activeVariant.targeted} onChange={(e) => updateVariant((v) => ({ ...v, targeted: e.target.checked }))} className="accent-rose-400" />
                Active Targeting Ligands
              </label>
            </div>

            {/* Carrier-switch prompt banner */}
            {pendingCarrierSwap && (
              <div className="bg-amber-500/15 border border-amber-500/50 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-amber-200">
                  Switched to <strong>{CARRIER_META[pendingCarrierSwap].label}</strong>. Replace current excipients with recommended defaults?
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => loadCarrierDefaults(pendingCarrierSwap)}
                    className="px-2.5 py-1 rounded bg-[#F5A623] text-black font-semibold text-[11px]"
                  >
                    Load {CARRIER_META[pendingCarrierSwap].short} Defaults
                  </button>
                  <button
                    onClick={() => setPendingCarrierSwap(null)}
                    className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[11px]"
                  >
                    Keep Current
                  </button>
                </div>
              </div>
            )}

            {/* Editable Excipients Table */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono uppercase text-cyan-300">
                  Excipients ({activeVariant.excipients.length})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => loadCarrierDefaults()}
                    className="px-2.5 py-1 rounded bg-sky-900/60 hover:bg-sky-800/80 border border-sky-600/60 text-sky-200 text-[11px] flex items-center gap-1"
                    title={`Replace list with recommended defaults for ${CARRIER_META[activeVariant.carrier].label}`}
                  >
                    <RefreshCw className="w-3 h-3" /> Load Carrier Defaults
                  </button>
                  <button
                    onClick={() =>
                      updateVariant((v) => ({
                        ...v,
                        excipients: [
                          ...v.excipients,
                          { id: `ex_${Date.now()}`, name: 'New Excipient', role: 'SURFACTANT', massMg: 50, hlb: 12 },
                        ],
                      }))
                    }
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Excipient
                  </button>
                </div>
              </div>

              {/* Live Excipient Finder & Curated Presets */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-2">
                <div className="flex gap-1.5">
                  <input
                    value={exSearch}
                    onChange={(e) => setExSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleLiveFindExcipient();
                    }}
                    placeholder="Find excipient preset or PubChem live (e.g., Tween 80, Poloxamer, PLGA, Compritol, Trehalose)…"
                    className="flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded px-2.5 py-1 text-[11px] outline-none"
                  />
                  <button
                    onClick={() => void handleLiveFindExcipient()}
                    disabled={exLiveLoading || !exSearch.trim()}
                    className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0"
                  >
                    <Search className="w-3 h-3" /> {exLiveLoading ? 'Finding…' : 'Find Live'}
                  </button>
                </div>
                {exLiveMsg && (
                  <div className={`text-[10.5px] font-mono ${exLiveMsg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {exLiveMsg.text}
                  </div>
                )}
                {(() => {
                  const q = exSearch.trim().toLowerCase();
                  const filtered = q
                    ? EXCIPIENT_PRESETS.filter(
                        (p) =>
                          p.name.toLowerCase().includes(q) ||
                          p.role.toLowerCase().includes(q) ||
                          p.notes.toLowerCase().includes(q)
                      ).slice(0, 8)
                    : EXCIPIENT_PRESETS.slice(0, 6);
                  if (!filtered.length) return null;
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {filtered.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          onClick={() => addPresetExcipient(p)}
                          className="px-2 py-0.5 rounded bg-slate-900 hover:bg-[#0B2A30] border border-slate-700 hover:border-cyan-500/70 text-[10px] font-mono text-slate-200 transition"
                          title={`${p.role} · ${p.massMg} mg${p.hlb != null ? ` · HLB ${p.hlb}` : ''} — ${p.notes}`}
                        >
                          + {p.name} {p.hlb != null ? <span className="text-amber-300">(HLB {p.hlb})</span> : ''}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Column Headers */}
              <div className="grid grid-cols-12 gap-1.5 px-1.5 text-[10px] font-mono uppercase text-slate-400">
                <div className="col-span-5">Excipient Name</div>
                <div className="col-span-3">Role</div>
                <div className="col-span-2 text-right">Mass (mg)</div>
                <div className="col-span-1 text-right">HLB</div>
                <div className="col-span-1 text-center" />
              </div>

              <div className="space-y-1.5">
                {activeVariant.excipients.map((ex) => (
                  <div key={ex.id} className="grid grid-cols-12 gap-1.5 items-center bg-slate-900 border border-slate-800 rounded-lg p-1.5 text-xs">
                    <input
                      value={ex.name}
                      onChange={(e) => updateVariant((v) => ({ ...v, excipients: v.excipients.map((x) => (x.id === ex.id ? { ...x, name: e.target.value } : x)) }))}
                      className="col-span-5 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px]"
                    />
                    <select
                      value={ex.role}
                      onChange={(e) => updateVariant((v) => ({ ...v, excipients: v.excipients.map((x) => (x.id === ex.id ? { ...x, role: e.target.value as NanoExcipient['role'] } : x)) }))}
                      className="col-span-3 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10.5px] font-sans text-cyan-200"
                    >
                      {(Object.keys(ROLE_LABELS) as Array<NanoExcipient['role']>).map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={ex.massMg}
                      onChange={(e) => updateVariant((v) => ({ ...v, excipients: v.excipients.map((x) => (x.id === ex.id ? { ...x, massMg: Number(e.target.value) } : x)) }))}
                      className="col-span-2 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[11px] font-mono text-right"
                      title="Mass (mg)"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={ex.hlb ?? ''}
                      placeholder="HLB"
                      onChange={(e) => updateVariant((v) => ({ ...v, excipients: v.excipients.map((x) => (x.id === ex.id ? { ...x, hlb: e.target.value === '' ? undefined : Number(e.target.value) } : x)) }))}
                      className="col-span-1 bg-slate-950 border border-slate-800 rounded px-1 py-1 text-[10px] font-mono text-right"
                      title="HLB value"
                    />
                    <button
                      onClick={() => updateVariant((v) => ({ ...v, excipients: v.excipients.filter((x) => x.id !== ex.id) }))}
                      className="col-span-1 text-slate-500 hover:text-rose-400 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Simulated CQAs + Live Risk Flags + Optional Verified Wet-Lab Override */}
          <div className="xl:col-span-5 space-y-4">
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold">{activeVariant.id} Simulated CQAs</h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-900">ESTIMATED</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Size</span><strong>{activeVariant.predictedSizeNm} nm</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>PDI</span><strong>{activeVariant.predictedPdi}</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Zeta (ζ)</span><strong>{activeVariant.predictedZetaMv} mV</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>%EE</span><strong>{activeVariant.predictedEePct}%</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>%DL</span><strong>{activeVariant.predictedDlPct}%</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Yield</span><strong>{activeVariant.predictedYieldPct}%</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>HLB_mix</span><strong>{activeVariant.blendHlb}</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Solids %</span><strong>{activeVariant.solidsPct}%</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Carrier:API</span><strong>{activeVariant.lipidToDrug}:1</strong></div>
                <div className="p-2 bg-slate-50 rounded border border-slate-200 flex justify-between"><span>Risk Score</span><strong>{activeVariant.riskScore}/100</strong></div>
              </div>
              {(() => {
                const flags: string[] = [];
                if (activeVariant.predictedPdi > 0.3) flags.push(`PDI ${activeVariant.predictedPdi} > 0.30 — adjust surfactant ratio or homogenization.`);
                if (activeVariant.lipidToDrug < 1 && activeVariant.carrier !== 'NANOCRYSTAL') flags.push(`Carrier:API ratio (${activeVariant.lipidToDrug}:1) < 1 — risk of drug expulsion.`);
                if (activeVariant.solidsPct > 8) flags.push(`High solids loading (${activeVariant.solidsPct}%) — viscosity & aggregation risk.`);
                if (activeVariant.blendHlb < 6 && activeVariant.carrier === 'NANOEMULSION') flags.push(`Low HLB_mix (${activeVariant.blendHlb}) for O/W nanoemulsion (target ~10–15).`);
                if (activeVariant.predictedSizeNm > 250 && activeVariant.route === 'IV_PARENTERAL') flags.push(`Size ${activeVariant.predictedSizeNm} nm exceeds typical IV limit (<220 nm).`);
                if (!flags.length) return null;
                return (
                  <div className="text-[11px] rounded-lg border border-amber-400 bg-amber-50 text-amber-950 px-3 py-2 space-y-0.5">
                    {flags.map((fl, i) => <div key={i}>⚠ {fl}</div>)}
                  </div>
                );
              })()}
            </div>

            <div className="bg-[#0C131A] border border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-mono uppercase text-emerald-300">Verified Wet-Lab Measurements (Optional)</h3>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {([
                  { label: 'Measured EE%', k: 'wetLabEePct' as const, sim: activeVariant.predictedEePct },
                  { label: 'Measured Size (nm)', k: 'wetLabSizeNm' as const, sim: activeVariant.predictedSizeNm },
                  { label: 'Measured PDI', k: 'wetLabPdi' as const, sim: activeVariant.predictedPdi },
                  { label: 'Measured Zeta (mV)', k: 'wetLabZetaMv' as const, sim: activeVariant.predictedZetaMv },
                ]).map((f) => {
                  const obs = activeVariant[f.k];
                  const errPct = obs != null && Math.abs(obs) > 1e-6 ? (((obs - f.sim) / Math.abs(obs)) * 100) : null;
                  return (
                    <div key={f.k}>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-mono text-slate-400">{f.label}</label>
                        {errPct != null && (
                          <span className={`text-[9.5px] font-mono px-1 rounded ${Math.abs(errPct) <= 15 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                            {errPct >= 0 ? '+' : ''}{errPct.toFixed(1)}% vs sim
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        step="any"
                        value={obs ?? ''}
                        placeholder="Enter lab value"
                        onChange={(e) => updateVariant((v) => ({ ...v, [f.k]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 font-mono text-emerald-300"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: 3D ROTATING CARRIER & COMPARATIVE GRAPHS */}
      {tab === 'visuals' && (() => {
        const seriesPalette = ['#0284c7', '#e11d48', '#16a34a', '#d97706', '#7c3aed'];
        const dashPatterns: Array<string | undefined> = [undefined, '7,4', '2,3', '9,3,2,3', '5,2'];
        const kineticRows = assessment.variants.map((v, idx) => ({
          variant: v,
          color: seriesPalette[idx % seriesPalette.length],
          dash: dashPatterns[idx % dashPatterns.length],
          idx,
          fit: fitReleaseKinetics(v.releaseProfile),
        }));
        const plotLeft = 58;
        const plotTop = 32;
        const plotW = 376;
        const plotH = 186;
        const plotBottom = plotTop + plotH;
        const plotRight = plotLeft + plotW;
        const xForHr = (hr: number) => plotLeft + (hr / 24) * plotW;
        const yForPct = (pct: number) => plotBottom - (pct / 100) * plotH;

        const overlapPairs: string[] = [];
        for (let i = 0; i < assessment.variants.length; i++) {
          for (let j = i + 1; j < assessment.variants.length; j++) {
            const a = assessment.variants[i];
            const b = assessment.variants[j];
            if (
              a.releaseProfile.length === b.releaseProfile.length &&
              a.releaseProfile.every((p, k) => Math.abs(p.pct - b.releaseProfile[k].pct) < 0.15)
            ) {
              overlapPairs.push(`${a.id} & ${b.id}`);
            }
          }
        }

        const renderMarker = (
          shapeIdx: number,
          cx: number,
          cy: number,
          color: string,
          isActive: boolean,
          title: string
        ) => {
          const r = isActive ? 3.8 : 3.0;
          const type = shapeIdx % 4;
          if (type === 0) {
            return (
              <circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke={color} strokeWidth={1.6}>
                <title>{title}</title>
              </circle>
            );
          }
          if (type === 1) {
            return (
              <rect
                x={cx - r}
                y={cy - r}
                width={r * 2}
                height={r * 2}
                fill="#FFFFFF"
                stroke={color}
                strokeWidth={1.6}
              >
                <title>{title}</title>
              </rect>
            );
          }
          if (type === 2) {
            const pts = `${cx},${cy - r - 0.8} ${cx + r + 0.8},${cy} ${cx},${cy + r + 0.8} ${cx - r - 0.8},${cy}`;
            return (
              <polygon points={pts} fill={color} stroke="#FFFFFF" strokeWidth={0.8}>
                <title>{title}</title>
              </polygon>
            );
          }
          const pts = `${cx},${cy - r - 0.9} ${cx + r + 0.7},${cy + r - 0.2} ${cx - r - 0.7},${cy + r - 0.2}`;
          return (
            <polygon points={pts} fill="#FFFFFF" stroke={color} strokeWidth={1.6}>
              <title>{title}</title>
            </polygon>
          );
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Atom className="w-4 h-4 text-sky-600" /> 3D {CARRIER_META[activeVariant.carrier].label} ({activeVariant.id})
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-slate-300" style={{ backgroundColor: '#F1F5F9', color: '#0F172A' }}>
                  {activeVariant.wetLabSizeNm ?? activeVariant.predictedSizeNm} nm · EE {activeVariant.wetLabEePct ?? activeVariant.predictedEePct}%{activeVariant.wetLabEePct != null || activeVariant.wetLabSizeNm != null ? ' *lab' : ''}
                </span>
              </div>
              <NanoCarrier3D variant={activeVariant} />
            </div>

            <div className="lg:col-span-7 space-y-4">
              {/* Publication-Grade Simulated 24h Release Curve */}
              <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                      <Activity className="w-4 h-4 text-emerald-600" /> Simulated 24 h Release Profile Comparison
                    </h3>
                    <p className="text-[10.5px]" style={{ color: '#475569' }}>
                      Distinct line dashes &amp; markers keep overlapping curves distinguishable · Hover points for values
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSvgAsPng('m8-release-svg', `${assessment.api.name} — 24h Release Comparison`, `${activeVariant.id}_release_profile.png`)}
                    className="px-2.5 py-1 rounded text-[10px] font-mono flex items-center gap-1 shrink-0 cursor-pointer"
                    style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  >
                    <Download className="w-3 h-3" /> PNG
                  </button>
                </div>

                <div className="rounded-lg border border-slate-200 overflow-hidden" style={{ backgroundColor: '#FFFFFF' }}>
                  <svg
                    id="m8-release-svg"
                    viewBox="0 0 460 270"
                    className="w-full h-auto block"
                    style={{ backgroundColor: '#FFFFFF', minHeight: 230 }}
                  >
                    {/* Explicit solid white backdrop inside SVG to defeat dark global SVG rules */}
                    <rect x="0" y="0" width="460" height="270" fill="#FFFFFF" />
                    <text x="246" y="18" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                      {assessment.api.name} — Cumulative Drug Release (24 h)
                    </text>

                    {/* Plot area */}
                    <rect x={plotLeft} y={plotTop} width={plotW} height={plotH} fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />

                    {/* Y gridlines, ticks & labels */}
                    {[0, 20, 40, 60, 80, 100].map((yVal) => {
                      const yy = yForPct(yVal);
                      return (
                        <g key={yVal}>
                          {yVal > 0 && yVal < 100 && (
                            <line x1={plotLeft} y1={yy} x2={plotRight} y2={yy} stroke="#E2E8F0" strokeWidth="0.9" strokeDasharray="3,3" />
                          )}
                          <line x1={plotLeft - 4} y1={yy} x2={plotLeft} y2={yy} stroke="#0F172A" strokeWidth="1.1" />
                          <text x={plotLeft - 7} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="#0F172A" fontFamily="ui-monospace, monospace">
                            {yVal}%
                          </text>
                        </g>
                      );
                    })}

                    {/* X gridlines, ticks & labels */}
                    {[0, 4, 8, 12, 16, 20, 24].map((t) => {
                      const xx = xForHr(t);
                      return (
                        <g key={t}>
                          {t > 0 && t < 24 && (
                            <line x1={xx} y1={plotTop} x2={xx} y2={plotBottom} stroke="#F1F5F9" strokeWidth="0.9" />
                          )}
                          <line x1={xx} y1={plotBottom} x2={xx} y2={plotBottom + 4} stroke="#0F172A" strokeWidth="1.1" />
                          <text x={xx} y={plotBottom + 15} textAnchor="middle" fontSize="9.5" fill="#0F172A" fontFamily="ui-monospace, monospace">
                            {t}h
                          </text>
                        </g>
                      );
                    })}

                    {/* Reference 60% Korsmeyer–Peppas validity cutoff */}
                    <line
                      x1={plotLeft}
                      y1={yForPct(60)}
                      x2={plotRight}
                      y2={yForPct(60)}
                      stroke="#94A3B8"
                      strokeWidth="1"
                      strokeDasharray="5,4"
                    />
                    <text x={plotRight - 4} y={yForPct(60) - 4} textAnchor="end" fontSize="7.8" fill="#475569" fontFamily="system-ui, sans-serif">
                      KP model limit (≤ 60%)
                    </text>

                    {/* Series paths & markers */}
                    {kineticRows.map(({ variant: v, color, dash, idx }) => {
                      const isActive = v.id === activeVariant.id;
                      const d = v.releaseProfile
                        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForHr(p.hr).toFixed(2)} ${yForPct(p.pct).toFixed(2)}`)
                        .join(' ');
                      return (
                        <g key={v.id}>
                          <path
                            d={d}
                            fill="none"
                            stroke={color}
                            strokeWidth={isActive ? 2.6 : 1.9}
                            strokeDasharray={dash}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                          {v.releaseProfile.map((p) => (
                            <g key={`${v.id}-${p.hr}`}>
                              {renderMarker(
                                idx,
                                xForHr(p.hr),
                                yForPct(p.pct),
                                color,
                                isActive,
                                `${v.id} (${CARRIER_META[v.carrier].short}) — ${p.hr} h: ${p.pct.toFixed(1)}%`
                              )}
                            </g>
                          ))}
                        </g>
                      );
                    })}

                    {/* Axis titles */}
                    <text x={plotLeft + plotW / 2} y="254" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#0F172A" fontFamily="system-ui, sans-serif">
                      Time (hours)
                    </text>
                    <text
                      transform={`translate(16 ${plotTop + plotH / 2}) rotate(-90)`}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="bold"
                      fill="#0F172A"
                      fontFamily="system-ui, sans-serif"
                    >
                      Cumulative Drug Release (%)
                    </text>
                  </svg>
                </div>

                {/* Interactive Legend with best-fit model & R² */}
                <div className="flex flex-wrap gap-2 text-[10.5px] font-mono">
                  {kineticRows.map(({ variant: v, color, dash, fit }) => (
                    <span
                      key={v.id}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: v.id === activeVariant.id ? '#F0F9FF' : '#F8FAFC',
                        borderColor: v.id === activeVariant.id ? color : '#CBD5E1',
                        color: '#0F172A',
                      }}
                    >
                      <svg width="22" height="10" className="shrink-0">
                        <rect x="0" y="0" width="22" height="10" fill="transparent" />
                        <line x1="0" y1="5" x2="22" y2="5" stroke={color} strokeWidth="2.4" strokeDasharray={dash} />
                      </svg>
                      <strong>{v.id}</strong> ({CARRIER_META[v.carrier].short}) · {fit.bestModel} R²={fit.bestR2.toFixed(3)}
                    </span>
                  ))}
                </div>

                {overlapPairs.length > 0 && (
                  <div
                    className="text-[10.5px] rounded-md border px-2.5 py-1.5"
                    style={{ backgroundColor: '#FFFBEB', borderColor: '#F59E0B', color: '#78350F' }}
                  >
                    <strong>Note on overlapping curves:</strong> {overlapPairs.join(', ')} share nearly identical simulated release profiles (same carrier matrix &amp; similar drug-loading). Dashed lines and distinct markers are overlaid so both curves remain visible.
                  </div>
                )}
              </div>

              {/* Variant Comparison Table + Plain-English Winner Summary */}
              <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
                <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                  <Layers className="w-4 h-4 text-sky-600" /> Side-by-Side Variant Comparison
                </h3>
                <div className="overflow-x-auto border border-slate-300 rounded">
                  <table className="w-full text-[11px] font-mono">
                    <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                      <tr>
                        <th className="px-2 py-1.5 text-left">ID</th>
                        <th className="px-2 py-1.5 text-left">Carrier</th>
                        <th className="px-1.5 py-1.5 text-right">Size</th>
                        <th className="px-1.5 py-1.5 text-right">PDI</th>
                        <th className="px-1.5 py-1.5 text-right">EE%</th>
                        <th className="px-1.5 py-1.5 text-right">DL%</th>
                        <th className="px-1.5 py-1.5 text-right">Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assessment.variants.map((v) => (
                        <tr
                          key={v.id}
                          className="border-t border-slate-200"
                          style={{
                            backgroundColor: v.id === activeVariant.id ? '#E0F2FE' : '#FFFFFF',
                            color: '#0F172A',
                            fontWeight: v.id === activeVariant.id ? 600 : 400,
                          }}
                        >
                          <td className="px-2 py-1">{v.id}</td>
                          <td className="px-2 py-1">{CARRIER_META[v.carrier].short}</td>
                          <td className="px-1.5 py-1 text-right">{v.wetLabSizeNm ?? v.predictedSizeNm}{v.wetLabSizeNm != null ? '*' : ''}</td>
                          <td className="px-1.5 py-1 text-right">{v.wetLabPdi ?? v.predictedPdi}{v.wetLabPdi != null ? '*' : ''}</td>
                          <td className="px-1.5 py-1 text-right">{v.wetLabEePct ?? v.predictedEePct}%{v.wetLabEePct != null ? '*' : ''}</td>
                          <td className="px-1.5 py-1 text-right">{v.predictedDlPct}%</td>
                          <td className="px-1.5 py-1 text-right">{v.riskScore}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {(() => {
                  const bestRisk = [...assessment.variants].sort((a, b) => a.riskScore - b.riskScore)[0];
                  const bestEe = [...assessment.variants].sort((a, b) => (b.wetLabEePct ?? b.predictedEePct) - (a.wetLabEePct ?? a.predictedEePct))[0];
                  const smallest = [...assessment.variants].sort((a, b) => (a.wetLabSizeNm ?? a.predictedSizeNm) - (b.wetLabSizeNm ?? b.predictedSizeNm))[0];
                  return (
                    <div
                      className="text-[11px] rounded-lg border px-3 py-2 leading-relaxed"
                      style={{ backgroundColor: '#F8FAFC', color: '#0F172A', borderColor: '#CBD5E1' }}
                    >
                      <strong>Comparison Conclusion:</strong>{' '}
                      Lowest formulation risk is <strong>{bestRisk.id} ({bestRisk.riskScore}/100)</strong>, highest entrapment efficiency is <strong>{bestEe.id} ({bestEe.wetLabEePct ?? bestEe.predictedEePct}%)</strong>, and smallest particle size is <strong>{smallest.id} ({smallest.wetLabSizeNm ?? smallest.predictedSizeNm} nm)</strong>.
                      {assessment.variants.some((v) => v.wetLabEePct != null || v.wetLabSizeNm != null || v.wetLabPdi != null) && ' Values marked * are verified wet-lab measurements.'}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* FULL-WIDTH: Automatic OLS Release Kinetics Regression (R²) & Mechanism Interpretation */}
            <div className="lg:col-span-12 m7-white-box rounded-xl border border-slate-300 p-4 space-y-3" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#0F172A' }}>
                    <Calculator className="w-4 h-4 text-sky-600" /> Release Kinetics Regression (R²) &amp; Mechanism Interpretation
                  </h3>
                  <p className="text-[11px]" style={{ color: '#475569' }}>
                    Ordinary least-squares (OLS) fits computed automatically across Zero-Order, First-Order, Higuchi, and Korsmeyer–Peppas (initial ≤ 60% release window)
                  </p>
                </div>
                <span
                  className="text-[10px] font-mono px-2.5 py-1 rounded border"
                  style={{ backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }}
                >
                  n ≤ 0.45: Fickian · 0.45–0.89: Anomalous · ~0.89: Case-II · &gt;0.94: Super Case-II
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded">
                <table className="w-full text-[11px] font-mono">
                  <thead style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
                    <tr>
                      <th className="px-2.5 py-2 text-left">Variant</th>
                      <th className="px-2 py-2 text-left">Carrier</th>
                      <th className="px-2 py-2 text-right">Zero-Order R² (K₀)</th>
                      <th className="px-2 py-2 text-right">First-Order R² (K₁)</th>
                      <th className="px-2 py-2 text-right">Higuchi R² (K_H)</th>
                      <th className="px-2 py-2 text-right">Korsmeyer–Peppas R² (n)</th>
                      <th className="px-2.5 py-2 text-left">Best-Fit Model</th>
                      <th className="px-2.5 py-2 text-left">Release Mechanism</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kineticRows.map(({ variant: v, color, fit }) => (
                      <tr
                        key={v.id}
                        className="border-t border-slate-200"
                        style={{
                          backgroundColor: v.id === activeVariant.id ? '#E0F2FE' : '#FFFFFF',
                          color: '#0F172A',
                        }}
                      >
                        <td className="px-2.5 py-1.5 font-bold whitespace-nowrap">
                          <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ backgroundColor: color }} />
                          {v.id}
                        </td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{CARRIER_META[v.carrier].short}</td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          <span style={{ fontWeight: fit.bestModel === 'Zero-Order' ? 700 : 400 }}>{fit.zeroOrderR2.toFixed(4)}</span>{' '}
                          <span style={{ color: '#64748B' }}>({fit.zeroOrderK.toFixed(2)})</span>
                        </td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          <span style={{ fontWeight: fit.bestModel === 'First-Order' ? 700 : 400 }}>{fit.firstOrderR2.toFixed(4)}</span>{' '}
                          <span style={{ color: '#64748B' }}>({fit.firstOrderK.toFixed(3)})</span>
                        </td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          <span style={{ fontWeight: fit.bestModel === 'Higuchi' ? 700 : 400 }}>{fit.higuchiR2.toFixed(4)}</span>{' '}
                          <span style={{ color: '#64748B' }}>({fit.higuchiK.toFixed(2)})</span>
                        </td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          <span style={{ fontWeight: fit.bestModel === 'Korsmeyer–Peppas' ? 700 : 400 }}>{fit.peppasR2.toFixed(4)}</span>{' '}
                          <span style={{ color: '#64748B' }}>(n={fit.peppasN.toFixed(2)})</span>
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          <span
                            className="px-2 py-0.5 rounded font-semibold"
                            style={{ backgroundColor: '#DCFCE7', color: '#166534' }}
                          >
                            {fit.bestModel} ({fit.bestR2.toFixed(3)})
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5">{fit.mechanism}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className="text-[11px] rounded-lg border px-3.5 py-2.5 leading-relaxed space-y-1.5"
                style={{ backgroundColor: '#F8FAFC', color: '#0F172A', borderColor: '#CBD5E1' }}
              >
                <div className="font-bold" style={{ color: '#0F172A' }}>
                  Release Kinetics Interpretation (Plain English)
                </div>
                {kineticRows.map(({ variant: v, fit }) => (
                  <p key={v.id} style={{ color: '#0F172A' }}>
                    <strong>{v.id} ({CARRIER_META[v.carrier].short}):</strong> Best described by <strong>{fit.bestModel}</strong> kinetics (<strong>R² = {fit.bestR2.toFixed(4)}</strong>), indicating <strong>{fit.mechanism.toLowerCase()}</strong> (Korsmeyer–Peppas exponent <strong>n = {fit.peppasN.toFixed(3)}</strong>).{' '}
                    {fit.peppasN <= 0.45
                      ? 'Drug exits mainly by passive concentration-gradient diffusion through the carrier matrix.'
                      : fit.peppasN < 0.89
                        ? 'Release is governed jointly by matrix diffusion and gradual carrier erosion/relaxation.'
                        : 'Release is dominated by carrier swelling, polymer relaxation, or erosion, producing near-constant delivery.'}
                  </p>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 5: FORMULA & CQA EVALUATION CALCULATOR */}
      {tab === 'formulas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0C131A] border border-slate-800 rounded-xl px-4 py-2.5 text-xs">
            <span className="text-slate-200">
              Interactive Nanotechnology Formula Calculators — pull live values from your active formulation variant to skip manual re-typing.
            </span>
            <button
              type="button"
              onClick={() => {
                const carrierMass = activeVariant.excipients
                  .filter((e) => e.role === 'CORE_LIPID' || e.role === 'LIQUID_LIPID' || e.role === 'POLYMER')
                  .reduce((s, e) => s + e.massMg, 0);
                const meanSize = activeVariant.wetLabSizeNm ?? activeVariant.predictedSizeNm;
                const pdi = activeVariant.wetLabPdi ?? activeVariant.predictedPdi;
                const ee = activeVariant.wetLabEePct ?? activeVariant.predictedEePct;
                setCMean(Number(meanSize.toFixed(1)));
                setCSd(Number((Math.sqrt(Math.max(0.001, pdi)) * meanSize).toFixed(1)));
                setCWTotal(activeVariant.apiMassMg);
                setCWFree(Number(((activeVariant.apiMassMg * (100 - ee)) / 100).toFixed(2)));
                setCWCarrier(Number(carrierMass.toFixed(1)));
                setCWRec(Number((((activeVariant.apiMassMg + carrierMass) * activeVariant.predictedYieldPct) / 100).toFixed(1)));
                setCF2Ref(activeVariant.releaseProfile.map((p) => p.pct).join(','));
              }}
              className="px-3 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              style={{ backgroundColor: '#F5A623', color: '#000000' }}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Load from {activeVariant.id} ({CARRIER_META[activeVariant.carrier].short})
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* 1. Particle / PDI / SSA / A:V */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div>
                <h3 className="text-xs font-bold uppercase text-sky-800">1. PDI, Specific Surface Area (SSA) &amp; A/V Ratio</h3>
                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                  Measures particle size uniformity (from DLS) and available surface area for faster dissolution.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                <label className="space-y-0.5">
                  <span className="font-semibold block">SD, σ (nm)</span>
                  <input type="number" value={cSd} onChange={(e) => setCSd(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">DLS peak std. dev.</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Mean, d (nm)</span>
                  <input type="number" value={cMean} onChange={(e) => setCMean(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Z-avg diameter</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Density, ρ</span>
                  <input type="number" step="0.1" value={cRho} onChange={(e) => setCRho(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">g/cm³ (lipid ≈ 1.0)</span>
                </label>
              </div>
              <div className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                <div>PDI = (σ/d)² = <strong>{fPdi.toFixed(4)}</strong> <span className="text-[10px] font-sans text-slate-600">{fPdi < 0.3 ? '· ✓ narrow (<0.30)' : '· ⚠ broad (>0.30)'}</span></div>
                <div>SSA = 6/(ρ·d_µm) = <strong>{fSsa.toFixed(2)} m²/g</strong></div>
                <div>A/V = 3/r = <strong>{fAv.toFixed(4)} nm⁻¹</strong> <span className="text-[10px] font-sans text-slate-500">(r = d/2)</span></div>
              </div>
              <div className="text-[10px] text-slate-600 bg-sky-50 border border-sky-200 rounded px-2.5 py-1.5 leading-snug">
                <strong>What to enter:</strong> Take <strong>Mean (d)</strong> and <strong>SD (σ)</strong> from your DLS Z-average report. Typical true density <strong>ρ</strong>: SLN/NLC ≈ <code>0.95–1.1</code>, PLGA ≈ <code>1.25–1.34</code>, nanocrystals ≈ <code>1.2–1.5</code> g/cm³.
              </div>
            </div>

            {/* 2. EE%, DL%, Yield% */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div>
                <h3 className="text-xs font-bold uppercase text-emerald-800">2. %EE, %DL &amp; Process %Yield</h3>
                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                  Quantifies how much API was successfully trapped inside the carrier and recovered after processing.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <label className="space-y-0.5">
                  <span className="font-semibold block">W_total (mg)</span>
                  <input type="number" value={cWTotal} onChange={(e) => setCWTotal(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Total API weighed into batch</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">W_free (mg)</span>
                  <input type="number" value={cWFree} onChange={(e) => setCWFree(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Unentrapped API (supernatant)</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">W_carrier (mg)</span>
                  <input type="number" value={cWCarrier} onChange={(e) => setCWCarrier(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Total lipid / polymer mass</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">W_recov (mg)</span>
                  <input type="number" value={cWRec} onChange={(e) => setCWRec(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Final dried/collected mass</span>
                </label>
              </div>
              <div className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                <div>%EE = (W_tot−W_free)/W_tot×100 = <strong>{fEe.toFixed(2)}%</strong></div>
                <div>%DL = W_ent/(W_car+W_ent)×100 = <strong>{fDl.toFixed(2)}%</strong></div>
                <div>%Yield = W_rec/(W_tot+W_car)×100 = <strong>{fYield.toFixed(2)}%</strong></div>
              </div>
              <div className="text-[10px] text-slate-600 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 leading-snug">
                <strong>What to enter:</strong> Measure <strong>W_free</strong> by HPLC/UV after ultrafiltration or centrifugation (run blank membrane controls!). Typical target: <strong>%EE ≥ 70%</strong>, <strong>%DL 5–15%</strong>, <strong>%Yield ≥ 80%</strong>.
              </div>
            </div>

            {/* 3. Davies HLB & Osmolarity */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div>
                <h3 className="text-xs font-bold uppercase text-amber-800">3. Davies HLB &amp; Osmolarity</h3>
                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                  Predicts surfactant emulsion behavior (W/O vs O/W) and isotonicity for IV / ocular / nasal dosing.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <label className="space-y-0.5">
                  <span className="font-semibold block">Σ Hydrophilic</span>
                  <input type="number" step="0.1" value={cHlbHyd} onChange={(e) => setCHlbHyd(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Sum of polar group #s</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Σ Lipophilic</span>
                  <input type="number" step="0.1" value={cHlbLip} onChange={(e) => setCHlbLip(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Sum of –CH₂/–CH₃ #s</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Conc (g/L)</span>
                  <input type="number" value={cConc} onChange={(e) => setCConc(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1.5 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Saline = 9 g/L NaCl</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">MW / Ions (ν)</span>
                  <div className="flex gap-1"><input type="number" value={cMw} onChange={(e) => setCMw(Number(e.target.value))} className="w-2/3 border border-slate-300 rounded px-1 py-1" /><input type="number" value={cIons} onChange={(e) => setCIons(Number(e.target.value))} className="w-1/3 border border-slate-300 rounded px-1 py-1" /></div>
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">NaCl: 58.44, ν = 2</span>
                </label>
              </div>
              <div className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                <div>HLB = 7 + ΣH − ΣL = <strong>{fHlb.toFixed(2)}</strong> <span className="text-[10px] font-sans text-slate-600">{fHlb >= 8 && fHlb <= 16 ? '(O/W)' : fHlb < 7 ? '(W/O)' : '(solubilizer)'}</span></div>
                <div>Osm ≈ (C/MW)·ν·1000 = <strong>{fOsm.toFixed(1)} mOsm/L</strong></div>
              </div>
              <div className="text-[10px] text-slate-600 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 leading-snug">
                <strong>Guide:</strong> Davies group values: <code>–OH = +1.9</code>, <code>–O– = +1.3</code>, <code>–CH₂– = 0.475</code>. <strong>Isotonic</strong> blood/tear window is <strong>270–310 mOsm/L</strong> (non-electrolytes like mannitol use <code>ν = 1</code>).
              </div>
            </div>

            {/* 4. Similarity Factor f2 + Release Kinetics Reference */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5 md:col-span-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div>
                <h3 className="text-xs font-bold uppercase text-indigo-800">4. Release Similarity Factor (f₂) &amp; Kinetic Models</h3>
                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                  Compares two cumulative drug release curves (% dissolved at identical time points) — used by FDA/EMA to judge batch equivalence.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] font-mono">
                <label className="space-y-0.5">
                  <span className="font-semibold block">Reference Curve R_t (% released)</span>
                  <input value={cF2Ref} onChange={(e) => setCF2Ref(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block">Comma-separated % values (e.g., 0,18,35,52,68,82,92)</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Test Curve T_t (% released)</span>
                  <input value={cF2Test} onChange={(e) => setCF2Test(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block">Same # of time points as Reference (match order)</span>
                </label>
              </div>
              <div className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5">
                f₂ = 50·log₁₀[100 / √(1 + Σ(Rₜ−Tₜ)² / n)] = <strong>{f2Val.toFixed(2)}</strong> · {f2Val >= 50 ? '✅ Similar release profiles (f₂ ≥ 50)' : '⚠️ Dissimilar profiles (f₂ < 50)'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px] font-mono">
                <div className="bg-slate-50 border border-slate-200 rounded p-1.5"><strong>Zero-Order</strong><div className="text-slate-600">Qₜ = Q₀ + K₀t</div><div className="text-[9px] font-sans text-slate-500">Constant rate release</div></div>
                <div className="bg-slate-50 border border-slate-200 rounded p-1.5"><strong>First-Order</strong><div className="text-slate-600">ln Qₜ = ln Q₀ + K₁t</div><div className="text-[9px] font-sans text-slate-500">Conc.-dependent</div></div>
                <div className="bg-slate-50 border border-slate-200 rounded p-1.5"><strong>Higuchi</strong><div className="text-slate-600">Qₜ = K_H · √t</div><div className="text-[9px] font-sans text-slate-500">Matrix diffusion</div></div>
                <div className="bg-slate-50 border border-slate-200 rounded p-1.5"><strong>Korsmeyer–Peppas</strong><div className="text-slate-600">Mₜ/M∞ = K · tⁿ</div><div className="text-[9px] font-sans text-slate-500">Use first ≤60% release</div></div>
              </div>
            </div>

            {/* 5. Arrhenius & Shelf Life t90 */}
            <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2.5" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
              <div>
                <h3 className="text-xs font-bold uppercase text-rose-800">5. Arrhenius k &amp; Shelf Life (t₉₀)</h3>
                <p className="text-[10.5px] text-slate-600 mt-0.5 leading-snug">
                  Predicts degradation rate constant and time until 90% potency remains at a storage temperature.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                <label className="space-y-0.5">
                  <span className="font-semibold block">A (day⁻¹)</span>
                  <input type="number" value={cArrA} onChange={(e) => setCArrA(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Pre-exp. factor</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">Eₐ (kJ/mol)</span>
                  <input type="number" value={cArrEa} onChange={(e) => setCArrEa(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">Typical 50–90</span>
                </label>
                <label className="space-y-0.5">
                  <span className="font-semibold block">T (°C)</span>
                  <input type="number" value={cArrT} onChange={(e) => setCArrT(Number(e.target.value))} className="w-full border border-slate-300 rounded px-1 py-1" />
                  <span className="text-[9.5px] font-sans text-slate-500 block leading-tight">25°C / 40°C / 4°C</span>
                </label>
              </div>
              <div className="text-xs font-mono bg-slate-50 border border-slate-200 rounded p-2.5 space-y-1">
                <div>k = A·e^(−Eₐ/RT) = <strong>{fArrK.toExponential(3)} day⁻¹</strong></div>
                <div>t₉₀ = 0.105/k = <strong>{fT90 > 1e5 ? fT90.toExponential(2) : fT90.toFixed(1)} days</strong></div>
              </div>
              <div className="text-[10px] text-slate-600 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5 leading-snug">
                <strong>What to enter:</strong> Fit <strong>A</strong> and <strong>Eₐ</strong> from accelerated stability (e.g., 40 °C / 50 °C / 60 °C assay loss), then plug in <strong>T = 25 °C</strong> (room) or <strong>4 °C</strong> (fridge) to project <strong>t₉₀</strong>.
              </div>
            </div>
          </div>

          {/* 9-Category Evaluation Test Matrix */}
          <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-2" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
            <h3 className="text-sm font-bold">Core Evaluation Test Matrix (By Domain)</h3>
            <div className="overflow-x-auto border border-slate-300 rounded">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-1.5 text-left">Category</th>
                    <th className="px-2 py-1.5 text-left">Core Tests</th>
                    <th className="px-2 py-1.5 text-left">What You Are Checking</th>
                  </tr>
                </thead>
                <tbody>
                  {EVALUATION_TEST_MATRIX.map((row) => (
                    <tr key={row.category} className="border-t border-slate-200">
                      <td className="px-2 py-1.5 font-semibold">{row.category}</td>
                      <td className="px-2 py-1.5 font-mono text-[10.5px]">{row.tests}</td>
                      <td className="px-2 py-1.5 text-slate-700">{row.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4 Practical Pitfall Flags */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PRACTICAL_PITFALLS.map((p) => (
              <div key={p.title} className="bg-amber-500/10 border border-amber-500/40 rounded-xl p-3 flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-200">{p.title}</div>
                  <div className="text-slate-300 text-[11px] mt-0.5">{p.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: COMMERCIAL SCALE-UP & BMR */}
      {tab === 'scaleup' && (() => {
        const totalNonSolvent1x = activeVariant.apiMassMg + activeVariant.excipients.filter((e) => e.role !== 'SOLVENT' && e.role !== 'BUFFER').reduce((s, e) => s + e.massMg, 0);
        const recoveredMass = totalNonSolvent1x * scaleMult * (1 + activeVariant.overagePct / 100) * (activeVariant.predictedYieldPct / 100);
        const targetDoses = assessment.api.doseMg > 0 ? Math.floor((activeVariant.apiMassMg * scaleMult * (activeVariant.predictedYieldPct / 100)) / assessment.api.doseMg) : 0;
        const equipNote = scaleMult === 1
          ? 'Lab Bench (1×): Magnetic stirrer + probe sonicator / extrusion syringe (20–100 mL).'
          : scaleMult === 10
            ? 'Pilot Scale (10×): Rotor–stator homogenizer + bench HPH (500–800 bar) / TFF cartridge.'
            : 'Commercial / GMP Scale: Continuous microfluidic mixer or inline industrial HPH + automated SIP/CIP & 0.22 µm sterile filtration.';
        return (
        <div className="m7-white-box rounded-xl border border-slate-300 p-4 space-y-4" style={{ backgroundColor: '#FFFFFF', color: '#0F172A' }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold">Commercial Batch Manufacturing Scale-Up — {activeVariant.id} ({activeVariant.label})</h3>
              <p className="text-xs text-slate-600">Includes {activeVariant.overagePct}% overage &amp; {activeVariant.processLossPct}% process loss allowance.</p>
            </div>
            <div className="flex items-center gap-2">
              {[1, 10, 100, 1000].map((m) => (
                <button
                  key={m}
                  onClick={() => setScaleMult(m)}
                  className={`px-2.5 py-1 rounded text-xs font-mono border ${scaleMult === m ? 'bg-sky-600 text-white border-sky-700' : 'bg-slate-100 text-slate-800 border-slate-300'}`}
                >
                  {m}×
                </button>
              ))}
              <button
                onClick={downloadBmrCsv}
                className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export BMR (.csv)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-500 uppercase">Expected Recovered Mass</div>
              <div className="text-sm font-bold text-slate-900">{formatScaledMass(recoveredMass)} ({activeVariant.predictedYieldPct}% yield)</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
              <div className="text-[10px] text-emerald-700 uppercase">Est. Doses Produced</div>
              <div className="text-sm font-bold text-emerald-900">{targetDoses.toLocaleString()} doses (@ {assessment.api.doseMg} mg)</div>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5 font-sans">
              <div className="text-[10px] font-mono text-sky-700 uppercase">Equipment Tier</div>
              <div className="text-[11px] text-slate-800 mt-0.5">{equipNote}</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded">
            <table className="w-full text-[11.5px] font-mono">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-2.5 py-2 text-left">Ingredient</th>
                  <th className="px-2 py-2 text-left">Role</th>
                  <th className="px-2 py-2 text-right">Lab (1×)</th>
                  <th className="px-2 py-2 text-right">Pilot (10×)</th>
                  <th className="px-2 py-2 text-right">Scaled ({scaleMult}× + Overage)</th>
                  <th className="px-2 py-2 text-left">Notes</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-200 bg-amber-50 font-semibold">
                  <td className="px-2.5 py-1.5">{assessment.api.name} (API)</td>
                  <td className="px-2 py-1.5">API</td>
                  <td className="px-2 py-1.5 text-right">{formatScaledMass(activeVariant.apiMassMg)}</td>
                  <td className="px-2 py-1.5 text-right">{formatScaledMass(activeVariant.apiMassMg * 10)}</td>
                  <td className="px-2 py-1.5 text-right">{formatScaledMass(activeVariant.apiMassMg * scaleMult * (1 + activeVariant.overagePct / 100))}</td>
                  <td className="px-2 py-1.5 font-sans text-slate-600">Active pharmaceutical ingredient</td>
                </tr>
                {activeVariant.excipients.map((e) => (
                  <tr key={e.id} className="border-t border-slate-200">
                    <td className="px-2.5 py-1.5">{e.name}</td>
                    <td className="px-2 py-1.5 font-sans text-[11px]">{ROLE_LABELS[e.role]}</td>
                    <td className="px-2 py-1.5 text-right">{formatScaledMass(e.massMg)}</td>
                    <td className="px-2 py-1.5 text-right">{formatScaledMass(e.massMg * 10)}</td>
                    <td className="px-2 py-1.5 text-right">{formatScaledMass(e.massMg * scaleMult * (1 + activeVariant.overagePct / 100))}</td>
                    <td className="px-2 py-1.5 font-sans text-slate-600">{e.notes || '—'}</td>
                  </tr>
                ))}
                <tr className="border-t border-slate-200 bg-sky-50">
                  <td className="px-2.5 py-1.5 font-semibold">Aqueous Vehicle / Buffer</td>
                  <td className="px-2 py-1.5 font-sans text-[11px]">Vehicle</td>
                  <td className="px-2 py-1.5 text-right">{formatScaledVol(activeVariant.aqueousVolumeMl)}</td>
                  <td className="px-2 py-1.5 text-right">{formatScaledVol(activeVariant.aqueousVolumeMl * 10)}</td>
                  <td className="px-2 py-1.5 text-right font-semibold">{formatScaledVol(activeVariant.aqueousVolumeMl * scaleMult)}</td>
                  <td className="px-2 py-1.5 font-sans text-slate-600">QS to final batch volume</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}
    </div>
  );
};

export default Module8NanoWorkbench;
