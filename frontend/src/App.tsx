import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileText,
  FlaskConical,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';
import { MODULES_META } from './data/moduleMeta';
import { createEmptyLedger, SAMPLE_CURCUMIN_LEDGER } from './data/sampleData';
import type { ExperimentLedger } from './types/experiment';
import { FormulaDrawer } from './components/FormulaDrawer';
import { PricingModal } from './components/PricingModal';
import { LandingHero } from './components/LandingHero';
import { exportLedgerJSON, exportWordHtmlReport } from './utils/exporters';
import {
  Module1ProblemScope,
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

const STORAGE_KEY = 'app19_ledger_v1';

export function App() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [ledger, setLedger] = useState<ExperimentLedger>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return SAMPLE_CURCUMIN_LEDGER;
  });
  const [showLanding, setShowLanding] = useState(true);
  const [researcherName, setResearcherName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('19bench_researcher');
      return saved ? JSON.parse(saved).name : '';
    } catch {
      return '';
    }
  });
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'synced'>('local');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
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
    setLedger((prev) => ({
      ...updater(prev),
      updated_at: new Date().toISOString(),
    }));
  };

  const currentMeta = MODULES_META[activeStep - 1];

  const renderModule = () => {
    switch (activeStep) {
      case 1: return <Module1ProblemScope ledger={ledger} updateLedger={updateLedger} />;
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

  if (showLanding) {
    return (
      <LandingHero
        onEnterLab={(withSample, name) => {
          if (withSample) setLedger(SAMPLE_CURCUMIN_LEDGER);
          if (name) setResearcherName(name);
          setShowLanding(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#101820] text-[#F0F5F7] relative">
      {/* Slow animated high-blend color mesh + subtle grain */}
      <div className="lab-mesh-bg" />
      <div className="lab-grain-overlay" />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 lab-glass px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-1.5 rounded-lg border border-[#7394AC]/30 text-[#B8D0DE]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            onClick={() => setShowLanding(true)}
            title="Back to 19Bench Intro"
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition"
          >
            <div className="w-9 h-9 rounded-xl bg-white/95 p-1 flex items-center justify-center shadow-[0_4px_18px_rgba(249,115,22,0.5),inset_0_1px_1px_rgba(255,255,255,0.9)] ring-1 ring-[#f97316]/40">
              <img src="/logo-19bench.png" alt="19Bench" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight tracking-tight text-[#e7d3b5]">
                19Bench <span className="text-[#8b9bb4] font-normal">· {researcherName || 'Formulation AI'}</span>
              </div>
              <div className="text-[11px] text-[#8b9bb4] flex items-center gap-1.5">
                <Database className="w-3 h-3 text-[#38bdf8]" />
                <span className="font-mono text-[#cbd5e1]">{ledger.experiment_id}</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] ${syncStatus === 'synced' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-[#0ea5e9]/15 text-[#bae6fd]'}`}>
                  {syncStatus === 'synced' ? 'SQLite Synced' : 'Local Ledger'}
                </span>
              </div>
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setLedger(SAMPLE_CURCUMIN_LEDGER)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f97316]/20 text-[#fed7aa] border border-[#f97316]/40 text-xs font-semibold hover:bg-[#f97316]/35 transition"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#fb923c]" /> Load Sample Data
          </button>
          <button
            onClick={() => setLedger(createEmptyLedger(`EXP-2026-${Math.floor(100 + Math.random() * 900)}`))}
            className="px-3 py-1.5 rounded-lg border border-[#e7d3b5]/20 text-[#cbd5e1] text-xs font-medium hover:bg-white/5 transition"
          >
            New Experiment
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
            <FileText className="w-3.5 h-3.5" /> Report
          </button>
          <button
            onClick={() => setPricingOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-semibold hover:from-[#f97316] hover:to-[#fbbf24] shadow-[0_0_16px_rgba(249,115,22,0.4)] transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#fef3c7]" /> Passes
          </button>
        </div>
      </header>

      <div className="flex flex-1 max-w-[1600px] w-full mx-auto relative z-10">
        {/* Left 19-Step Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block w-72 shrink-0 lab-glass border-r border-[#B8D0DE]/10 p-3 overflow-y-auto max-h-[calc(100vh-57px)] sticky top-[57px]`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#7394AC] px-2 mb-2">
            19-Step Ascending Workflow
          </div>
          <nav className="space-y-1">
            {MODULES_META.map((m) => {
              const active = m.id === activeStep;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setActiveStep(m.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 transition ${
                    active
                      ? 'bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white font-semibold shadow-[0_4px_16px_rgba(249,115,22,0.4)]'
                      : 'text-[#cbd5e1] hover:bg-white/5 hover:text-[#e7d3b5]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-[#354B60]/60 text-[#B8D0DE]'
                    }`}
                  >
                    {m.id}
                  </span>
                  <span className="truncate">{m.shortTitle}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
          <div className="max-w-5xl mx-auto space-y-5">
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
                <BookOpen className="w-4 h-4 text-[#3781fc]" /> Show Formula &amp; Guideline
              </button>
            </div>

            {/* Active Module Content */}
            <div className="lab-glass-card rounded-2xl p-4 sm:p-6">
              {renderModule()}
            </div>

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
                Step {activeStep} of 19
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
