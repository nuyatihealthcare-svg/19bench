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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-extrabold text-sm">
              19
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">19 · Formulation Workbench</div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Database className="w-3 h-3" />
                <span className="font-mono">{ledger.experiment_id}</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] ${syncStatus === 'synced' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {syncStatus === 'synced' ? 'SQLite Synced' : 'Local Ledger'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setLedger(SAMPLE_CURCUMIN_LEDGER)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
          >
            <FlaskConical className="w-3.5 h-3.5" /> Load Sample Data
          </button>
          <button
            onClick={() => setLedger(createEmptyLedger(`EXP-2026-${Math.floor(100 + Math.random() * 900)}`))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
          >
            New Experiment
          </button>
          <button
            onClick={() => exportLedgerJSON(ledger)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            onClick={() => exportWordHtmlReport(ledger)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
          >
            <FileText className="w-3.5 h-3.5" /> Report
          </button>
          <button
            onClick={() => setPricingOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" /> Passes
          </button>
        </div>
      </header>

      <div className="flex flex-1 max-w-[1600px] w-full mx-auto">
        {/* Left 19-Step Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block w-72 shrink-0 bg-white border-r border-slate-200 p-3 overflow-y-auto max-h-[calc(100vh-57px)] sticky top-[57px]`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-2">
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
                      ? 'bg-sky-600 text-white font-semibold shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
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
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    {currentMeta.phase}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {currentMeta.computeBadge}
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-1.5">{currentMeta.title}</h1>
              </div>

              <button
                onClick={() => setFormulaOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800"
              >
                <BookOpen className="w-4 h-4 text-sky-600" /> Show Formula &amp; Guideline
              </button>
            </div>

            {/* Active Module Content */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs">
              {renderModule()}
            </div>

            {/* Stepper Footer */}
            <div className="flex items-center justify-between pt-2">
              <button
                disabled={activeStep === 1}
                onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" /> Previous Step
              </button>
              <span className="text-xs text-slate-500 font-medium">
                Step {activeStep} of 19
              </span>
              <button
                disabled={activeStep === 19}
                onClick={() => setActiveStep((s) => Math.min(19, s + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold disabled:opacity-40 hover:bg-slate-800"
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
