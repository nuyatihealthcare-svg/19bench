import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileText,
  FlaskConical,
  FolderKanban,
  Menu,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import { MODULES_META } from './data/moduleMeta';
import {
  createDefaultManuals,
  createEmptyLedger,
  SAMPLE_CURCUMIN_LEDGER,
} from './data/sampleData';
import type { ExperimentLedger, LabManual, ResearcherProfile } from './types/experiment';
import { FormulaDrawer } from './components/FormulaDrawer';
import { PricingModal } from './components/PricingModal';
import { LandingHero } from './components/LandingHero';
import { ManualsHub } from './components/ManualsHub';
import {
  exportAcademicResultPDF,
  exportLedgerJSON,
  exportWordHtmlReport,
} from './utils/exporters';
import { Module1ScopeValidator } from './modules/Module1ScopeValidator';
import {
  Module2SmilesViewer,
  Module3Docking,
  Module4Toxicity,
  Module5Solubility,
  Module6Compatibility,
  Module7DoeAnalyzer,
} from './modules/Modules1to7';
import {
  Module8NanoBatch,
  Module9Calibration,
  Module10Diagnostics,
  Module11Ftir,
  Module12Dsc,
  Module13ParticleSize,
  Module14Dissolution,
} from './modules/Modules8to14';
import {
  Module15DisintegrationSim,
  Module16DissolutionSim,
  Module17OriginChart,
  Module18TablesBuilder,
  Module19QuotesNotes,
} from './modules/Modules15to19';

const MANUALS_STORAGE_KEY = '19bench_manuals_v1';
const RESEARCHER_STORAGE_KEY = '19bench_researcher';

function isModulePopulated(exp: ExperimentLedger, stepId: number): boolean {
  switch (stepId) {
    case 1: return Boolean(exp.m1.problemStatement.trim());
    case 2: return Boolean(exp.m2.smiles.trim());
    case 3: return exp.m3.length > 0;
    case 4: return exp.m4.length > 0;
    case 5: return exp.m5.entries.length > 0;
    case 6: return exp.m6.length > 0;
    case 7: return exp.m7.runs.length > 0;
    case 8: return exp.m8.drugMassMg > 0;
    case 9: return exp.m9.length > 0;
    case 10: return Boolean(exp.m10.notes.trim()) || exp.m9.length >= 2;
    case 11: return exp.m11.points.length > 0;
    case 12: return exp.m12.points.length > 0;
    case 13: return exp.m13.diametersNm.length > 0;
    case 14: return exp.m14.timepoints.length > 0;
    case 15: return exp.m15.tabletHardnessN > 0;
    case 16: return exp.m16.doseMg > 0;
    case 17: return Boolean(exp.m17.title.trim());
    case 18: return Boolean(exp.m18.caption.trim());
    case 19: return exp.m19.length > 0;
    default: return false;
  }
}

export function App() {
  const [view, setView] = useState<'landing' | 'manuals' | 'workbench'>('landing');
  const [activeStep, setActiveStep] = useState<number>(1);
  const [manuals, setManuals] = useState<LabManual[]>(() => {
    try {
      const saved = localStorage.getItem(MANUALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return createDefaultManuals();
  });

  const [activeManualId, setActiveManualId] = useState<string>(
    () => manuals[0]?.id || 'MAN-2026-01'
  );
  const [activeExpId, setActiveExpId] = useState<string>(
    () => manuals[0]?.experiments[0]?.experiment_id || SAMPLE_CURCUMIN_LEDGER.experiment_id
  );

  const [researcher, setResearcher] = useState<ResearcherProfile | null>(() => {
    try {
      const saved = localStorage.getItem(RESEARCHER_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [formulaOpen, setFormulaOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'synced'>('local');

  const activeManual = manuals.find((m) => m.id === activeManualId) || manuals[0];
  const ledger =
    activeManual?.experiments.find((e) => e.experiment_id === activeExpId) ||
    activeManual?.experiments[0] ||
    SAMPLE_CURCUMIN_LEDGER;

  // Persist manuals ledger locally
  useEffect(() => {
    localStorage.setItem(MANUALS_STORAGE_KEY, JSON.stringify(manuals));
  }, [manuals]);

  // Close Focus Mode 19-step overlay on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  // Sync active experiment to optional FastAPI backend
  useEffect(() => {
    if (!ledger) return;
    const controller = new AbortController();
    fetch(`/api/experiments/${encodeURIComponent(ledger.experiment_id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment_id: ledger.experiment_id,
        title: ledger.title,
        molecule_name: ledger.molecule_name,
        payload: ledger,
      }),
      signal: controller.signal,
    })
      .then((res) => {
        if (res.ok) setSyncStatus('synced');
      })
      .catch(() => setSyncStatus('local'));
    return () => controller.abort();
  }, [ledger]);

  const updateLedger = (updater: (prev: ExperimentLedger) => ExperimentLedger) => {
    const now = new Date().toISOString();
    setManuals((prevManuals) =>
      prevManuals.map((m) => {
        if (m.id !== activeManual.id) return m;
        return {
          ...m,
          updated_at: now,
          experiments: m.experiments.map((e) => {
            if (e.experiment_id !== ledger.experiment_id) return e;
            return { ...updater(e), updated_at: now };
          }),
        };
      })
    );
  };

  const handleCreateManual = (title: string, description: string) => {
    const now = new Date().toISOString();
    const id = `MAN-2026-${String(manuals.length + 1).padStart(2, '0')}`;
    const newManual: LabManual = {
      id,
      title,
      description,
      created_at: now,
      updated_at: now,
      experiments: [],
    };
    setManuals((prev) => [newManual, ...prev]);
    setActiveManualId(id);
  };

  const handleDeleteManual = (manualId: string) => {
    setManuals((prev) => {
      const next = prev.filter((m) => m.id !== manualId);
      if (next.length === 0) return createDefaultManuals();
      if (activeManualId === manualId) {
        setActiveManualId(next[0].id);
        setActiveExpId(next[0].experiments[0]?.experiment_id || '');
      }
      return next;
    });
  };

  const handleCreateExperiment = (
    manualId: string,
    expId: string,
    title: string,
    description: string,
    moleculeName: string
  ) => {
    const newExp = createEmptyLedger(expId, title, description, moleculeName, manualId);
    const now = new Date().toISOString();
    setManuals((prev) =>
      prev.map((m) =>
        m.id === manualId
          ? { ...m, updated_at: now, experiments: [newExp, ...m.experiments] }
          : m
      )
    );
    setActiveManualId(manualId);
    setActiveExpId(newExp.experiment_id);
    setActiveStep(1);
    setView('workbench');
  };

  const handleDeleteExperiment = (manualId: string, expId: string) => {
    setManuals((prev) =>
      prev.map((m) => {
        if (m.id !== manualId) return m;
        const remaining = m.experiments.filter((e) => e.experiment_id !== expId);
        return { ...m, updated_at: new Date().toISOString(), experiments: remaining };
      })
    );
  };

  const handleLoadSampleIntoManual = (manualId: string) => {
    const sampleId = `EXP-2026-CUR-${Math.floor(10 + Math.random() * 89)}`;
    const sampleCopy: ExperimentLedger = {
      ...SAMPLE_CURCUMIN_LEDGER,
      experiment_id: sampleId,
      manual_id: manualId,
      description:
        'Demo Curcumin-loaded Solid Lipid Nanoparticle dataset pre-populated across all 19 formulation & analytical modules.',
      updated_at: new Date().toISOString(),
    };
    setManuals((prev) =>
      prev.map((m) =>
        m.id === manualId
          ? { ...m, updated_at: sampleCopy.updated_at, experiments: [sampleCopy, ...m.experiments] }
          : m
      )
    );
    setActiveManualId(manualId);
    setActiveExpId(sampleId);
  };

  const handleOpenExperiment = (manualId: string, expId: string, step = 1) => {
    setActiveManualId(manualId);
    setActiveExpId(expId);
    setActiveStep(step);
    setView('workbench');
  };

  const currentMeta = MODULES_META[activeStep - 1];

  const renderModule = () => {
    switch (activeStep) {
      case 1:
        return (
          <Module1ScopeValidator
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
            onJumpToStep={(step) => setActiveStep(step)}
          />
        );
      case 2: return <Module2SmilesViewer ledger={ledger} updateLedger={updateLedger} />;
      case 3: return <Module3Docking ledger={ledger} updateLedger={updateLedger} />;
      case 4: return <Module4Toxicity ledger={ledger} updateLedger={updateLedger} />;
      case 5: return <Module5Solubility ledger={ledger} updateLedger={updateLedger} />;
      case 6: return <Module6Compatibility ledger={ledger} updateLedger={updateLedger} />;
      case 7: return <Module7DoeAnalyzer ledger={ledger} updateLedger={updateLedger} />;
      case 8: return <Module8NanoBatch ledger={ledger} updateLedger={updateLedger} />;
      case 9: return <Module9Calibration ledger={ledger} updateLedger={updateLedger} />;
      case 10: return <Module10Diagnostics ledger={ledger} updateLedger={updateLedger} />;
      case 11: return <Module11Ftir ledger={ledger} updateLedger={updateLedger} />;
      case 12: return <Module12Dsc ledger={ledger} updateLedger={updateLedger} />;
      case 13: return <Module13ParticleSize ledger={ledger} updateLedger={updateLedger} />;
      case 14: return <Module14Dissolution ledger={ledger} updateLedger={updateLedger} />;
      case 15: return <Module15DisintegrationSim ledger={ledger} updateLedger={updateLedger} />;
      case 16: return <Module16DissolutionSim ledger={ledger} updateLedger={updateLedger} />;
      case 17: return <Module17OriginChart ledger={ledger} updateLedger={updateLedger} />;
      case 18: return <Module18TablesBuilder ledger={ledger} updateLedger={updateLedger} />;
      case 19: return <Module19QuotesNotes ledger={ledger} updateLedger={updateLedger} />;
      default: return null;
    }
  };

  if (view === 'landing') {
    return (
      <LandingHero
        onEnterLab={(_withSample, name, initialStep) => {
          if (name) {
            try {
              const saved = localStorage.getItem(RESEARCHER_STORAGE_KEY);
              if (saved) setResearcher(JSON.parse(saved));
            } catch {
              // ignore
            }
          }
          // After Researcher Sign In (no specific step clicked), land on Lab Manuals Hub
          if (name && !initialStep) {
            setView('manuals');
            return;
          }
          if (initialStep) {
            setActiveStep(initialStep);
            setView('workbench');
          } else {
            setView('manuals');
          }
        }}
      />
    );
  }

  if (view === 'manuals') {
    return (
      <ManualsHub
        manuals={manuals}
        activeManualId={activeManualId}
        researcher={researcher}
        onSelectManual={setActiveManualId}
        onCreateManual={handleCreateManual}
        onDeleteManual={handleDeleteManual}
        onCreateExperiment={handleCreateExperiment}
        onOpenExperiment={handleOpenExperiment}
        onDeleteExperiment={handleDeleteExperiment}
        onLoadSampleExperiment={handleLoadSampleIntoManual}
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#05080f] text-slate-50 relative">
      {/* Animated color template background */}
      <div className="template-bg-flow" />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#070B14]/92 backdrop-blur-xl border-b border-white/10 shadow-[0_8px_28px_rgba(0,0,0,0.45)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg border border-white/10 text-slate-300 hover:border-amber-400/40 hover:text-amber-200 transition"
            title="Toggle 19-Step Workflow Drawer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            onClick={() => setView('landing')}
            title="Back to 19Bench Intro"
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition"
          >
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-8 h-8 object-contain drop-shadow-[0_0_12px_rgba(245,158,11,0.45)]"
            />
            <div>
              <div className="text-sm font-bold leading-tight tracking-tight text-[#e7d3b5]">
                19Bench <span className="text-[#8b9bb4] font-normal">· {researcher?.name || 'Formulation AI'}</span>
              </div>
              <div className="text-[11px] text-[#8b9bb4] flex items-center gap-1.5">
                <Database className="w-3 h-3 text-[#38bdf8]" />
                <span className="font-mono text-[#cbd5e1]">{ledger.experiment_id}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] ${
                    syncStatus === 'synced'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-[#0ea5e9]/15 text-[#bae6fd]'
                  }`}
                >
                  {syncStatus === 'synced' ? 'SQLite Synced' : 'Local Ledger'}
                </span>
              </div>
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setView('manuals')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs font-semibold text-[#e7d3b5] hover:bg-white/10 transition"
          >
            <FolderKanban className="w-3.5 h-3.5 text-amber-400" /> Manuals Hub
          </button>

          {activeManual && activeManual.experiments.length > 0 && (
            <select
              value={ledger.experiment_id}
              onChange={(e) => setActiveExpId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-mono border max-w-[180px]"
              title="Switch Active Experiment"
            >
              {activeManual.experiments.map((exp) => (
                <option key={exp.experiment_id} value={exp.experiment_id}>
                  {exp.experiment_id}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() =>
              updateLedger(() => ({
                ...SAMPLE_CURCUMIN_LEDGER,
                experiment_id: ledger.experiment_id,
                manual_id: activeManual?.id,
                title: ledger.title,
                description: ledger.description,
              }))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f97316]/20 text-[#fed7aa] border border-[#f97316]/40 text-xs font-semibold hover:bg-[#f97316]/35 transition"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#fb923c]" /> Load Sample
          </button>

          <button
            onClick={() => exportAcademicResultPDF(ledger, activeManual, researcher)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-semibold hover:bg-sky-500/30 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Result PDF
          </button>

          <button
            onClick={() => exportLedgerJSON(ledger)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e7d3b5]/20 text-[#cbd5e1] text-xs font-medium hover:bg-white/5 transition"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>

          <button
            onClick={() => exportWordHtmlReport(ledger)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e7d3b5]/20 text-[#cbd5e1] text-xs font-medium hover:bg-white/5 transition"
          >
            <FileText className="w-3.5 h-3.5" /> Word
          </button>

          <button
            onClick={() => setPricingOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-semibold hover:from-[#f97316] hover:to-[#fbbf24] shadow-[0_0_16px_rgba(249,115,22,0.4)] transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#fef3c7]" /> Passes
          </button>
        </div>
      </header>

      {/* Glowing Dynamic Transparent 19Bench Floating Overlay Trigger (Left Edge) */}
      <button
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        aria-label="Open 19-Step Workflow Overlay"
        title="Open 19-Step Workflow Overlay"
        className={`hidden md:flex fixed left-3 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-1.5 px-2 py-3 rounded-2xl bg-[#070B14]/55 backdrop-blur-xl border border-amber-400/35 text-amber-200 shadow-[0_0_26px_rgba(245,158,11,0.28)] hover:border-amber-300/75 hover:bg-[#0D1424]/80 hover:shadow-[0_0_36px_rgba(245,158,11,0.5)] hover:translate-x-0.5 transition-all duration-300 group focus-orb-pulse ${
          mobileMenuOpen ? 'opacity-0 pointer-events-none -translate-x-4' : 'opacity-100'
        }`}
      >
        <img
          src="/logo-19bench.png"
          alt="19Bench"
          className="w-8 h-8 object-contain drop-shadow-[0_0_14px_rgba(245,158,11,0.65)] group-hover:scale-110 transition-transform duration-300"
        />
        <span className="text-[9px] font-mono font-bold tracking-wider text-amber-300/95">
          {String(activeStep).padStart(2, '0')}/19
        </span>
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-pulse" />
      </button>

      {/* Focus Mode Slide-In 19-Step Overlay Backdrop */}
      <div
        onClick={() => setMobileMenuOpen(false)}
        className={`fixed inset-0 z-40 bg-black/55 backdrop-blur-[3px] transition-opacity duration-300 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Focus Mode Slide-In 19-Step Translucent Glass Overlay Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#070B14]/90 backdrop-blur-2xl border-r border-white/15 shadow-[12px_0_48px_rgba(0,0,0,0.65)] flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-7 h-7 object-contain drop-shadow-[0_0_12px_rgba(245,158,11,0.55)] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400 truncate">
                {activeManual?.title || 'Lab Manual'}
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mt-0.5">
                19-Step Workflow
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto glass-scroll">
          {MODULES_META.map((m) => {
            const active = m.id === activeStep;
            const populated = isModulePopulated(ledger, m.id);
            return (
              <button
                key={m.id}
                onClick={() => {
                  setActiveStep(m.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                  active
                    ? 'bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white font-semibold shadow-[0_4px_16px_rgba(249,115,22,0.4)]'
                    : 'text-[#cbd5e1] hover:bg-white/5 hover:text-[#e7d3b5]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-[#354B60]/60 text-[#B8D0DE]'
                    }`}
                  >
                    {m.id}
                  </span>
                  <span className="truncate">{m.shortTitle}</span>
                </div>
                {populated && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      active ? 'bg-white' : 'bg-emerald-400'
                    }`}
                    title="Data recorded in active Experiment_ID"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-2.5 border-t border-white/10 text-[10px] font-mono text-slate-500 flex items-center justify-between">
          <span>Focus Mode Active</span>
          <span>ESC to close</span>
        </div>
      </aside>

      <div className="flex flex-1 w-full mx-auto relative z-10">
        {/* Main Full-Width Focus Workspace */}
        <main className="flex-1 p-4 sm:p-6 md:pl-20 overflow-x-hidden">
          <div className="max-w-7xl mx-auto space-y-5">
            {/* Module Header */}
            <div className="lab-glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#1951fc]/25 text-[#cbe9fd] border border-[#3781fc]/40">
                    {currentMeta.phase}
                  </span>
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#354B60]/50 text-[#B8D0DE] border border-[#7394AC]/25">
                    {currentMeta.computeBadge}
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-[#F0F5F7] mt-1.5 tracking-tight">
                  {currentMeta.title}
                </h1>
              </div>

              <button
                onClick={() => setFormulaOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#7394AC]/35 bg-[#354B60]/40 hover:bg-[#354B60]/70 text-xs font-semibold text-[#F0F5F7] transition"
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                {activeStep === 1 ? 'Module 1 Guidebook' : 'Show Formula & Guideline'}
              </button>
            </div>

            {/* Active Module Content */}
            <div className="lab-glass-card rounded-2xl p-4 sm:p-6">{renderModule()}</div>

            {/* Stepper Footer */}
            <div className="flex items-center justify-between pt-2">
              <button
                disabled={activeStep === 1}
                onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#7394AC]/30 bg-[#101820]/70 text-xs font-semibold text-[#B8D0DE] disabled:opacity-40 hover:bg-[#354B60]/50 transition"
              >
                <ChevronLeft className="w-4 h-4" /> Previous Step
              </button>
              <span className="text-xs text-[#7394AC] font-medium">
                Step {activeStep} of 19 · {ledger.experiment_id}
              </span>
              <button
                disabled={activeStep === 19}
                onClick={() => setActiveStep((s) => Math.min(19, s + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-semibold disabled:opacity-40 hover:from-[#f97316] hover:to-[#fbbf24] shadow-[0_0_16px_rgba(249,115,22,0.35)] transition"
              >
                Next Step <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>
      </div>

      <FormulaDrawer open={formulaOpen} onClose={() => setFormulaOpen(false)} meta={currentMeta} />
      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} />
    </div>
  );
}

export default App;
