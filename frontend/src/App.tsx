import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { MODULES_META } from './data/moduleMeta';
import { getModuleThemeConfig } from './data/moduleThemeConfigs';
import {
  createDefaultManuals,
  createEmptyLedger,
  SAMPLE_CURCUMIN_LEDGER,
} from './data/sampleData';
import type { ExperimentLedger, LabManual, ResearcherProfile } from './types/experiment';
import { FormulaDrawer } from './components/FormulaDrawer';
import { PricingModal } from './components/PricingModal';
import { formatRemainingShort, loadStoredPassState, type PassState } from './services/passService';
import {
  clearStoredAuth,
  fetchSession,
  loadStoredAuth,
  type AuthSession,
} from './services/authService';
import { SmartHoverGuide } from './components/SmartHoverGuide';
import { LandingHero } from './components/LandingHero';
import { ManualsHub } from './components/ManualsHub';
import { ModuleWorkstationFrame } from './components/ModuleWorkstationFrame';
import {
  exportAcademicResultPDF,
  exportLedgerJSON,
  exportWordHtmlReport,
} from './utils/exporters';
import { Module1ScopeValidator } from './modules/Module1ScopeValidator';
import { Module2MolecularWorkbench } from './modules/Module2MolecularWorkbench';
import { Module3DockingWorkbench } from './modules/m03-docking/Module3DockingWorkbench';
import { Module4ToxicityWorkbench } from './modules/m04-toxicity/Module4ToxicityWorkbench';
import { Module5SolubilityWorkbench } from './modules/m05-solubility/Module5SolubilityWorkbench';
import { Module6CompatibilityWorkbench } from './modules/m06-compatibility/Module6CompatibilityWorkbench';
import { Module7DoeWorkbench } from './modules/m07-doe/Module7DoeWorkbench';
import { Module8NanoWorkbench } from './modules/m08-nano/Module8NanoWorkbench';
import { Module9UvVisWorkbench } from './modules/m09-uvvis/Module9UvVisWorkbench';
import { Module10NmrWorkbench } from './modules/m10-nmr/Module10NmrWorkbench';
import { Module11FtirWorkbench } from './modules/m11-ftir/Module11FtirWorkbench';
import { Module12DscWorkbench } from './modules/m12-dsc/Module12DscWorkbench';
import { Module13ParticleWorkbench } from './modules/m13-particle/Module13ParticleWorkbench';
import { Module14DisintegRxWorkbench } from './modules/m14-disintegrx/Module14DisintegRxWorkbench';
import { Module15BridgeWorkbench } from './modules/m15-bridge/Module15BridgeWorkbench';
import { Module16DissolutionWorkbench } from './modules/m16-dissolution/Module16DissolutionWorkbench';
import { Module17ChartsWorkbench } from './modules/m17-charts/Module17ChartsWorkbench';
import { Module18TablesWorkbench } from './modules/m18-tables/Module18TablesWorkbench';
import { Module19DossierWorkbench } from './modules/m19-dossier/Module19DossierWorkbench';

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

  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadStoredAuth());
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [passState, setPassState] = useState<PassState>(() => loadStoredPassState());

  useEffect(() => {
    const existing = loadStoredAuth();
    if (!existing) return;
    let active = true;
    fetchSession(existing.token).then((res) => {
      if (!active) return;
      if (res.ok && res.session) {
        setAuthSession(res.session);
        if (res.pass) setPassState(res.pass);
      } else {
        clearStoredAuth();
        setAuthSession(null);
        setView('landing');
      }
    });
    return () => {
      active = false;
    };
  }, []);
  const passChipLabel =
    passState.status === 'active'
      ? `Pass · ${formatRemainingShort(passState.remainingSec)}`
      : passState.status === 'trial'
      ? `Trial · ${formatRemainingShort(passState.remainingSec)}`
      : passState.status === 'expired'
      ? 'Expired'
      : 'Passes';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'synced'>('local');

  const activeManual = manuals.find((m) => m.id === activeManualId) || manuals[0];
  const ledger =
    activeManual?.experiments.find((e) => e.experiment_id === activeExpId) ||
    activeManual?.experiments[0] ||
    SAMPLE_CURCUMIN_LEDGER;

  // Persist manuals ledger locally (quota-safe so reload never crashes)
  useEffect(() => {
    try {
      localStorage.setItem(MANUALS_STORAGE_KEY, JSON.stringify(manuals));
    } catch {
      // ignore storage quota errors
    }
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

  // Sync active experiment to optional FastAPI backend (debounced)
  useEffect(() => {
    if (!ledger) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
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
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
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
      case 2:
        return (
          <Module2MolecularWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 3:
        return (
          <Module3DockingWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 4:
        return (
          <Module4ToxicityWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 5:
        return (
          <Module5SolubilityWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 6:
        return (
          <Module6CompatibilityWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 7:
        return (
          <Module7DoeWorkbench
            ledger={ledger}
            manualId={activeManual?.id || 'MAN-2026-01'}
            updateLedger={updateLedger}
          />
        );
      case 8: return <Module8NanoWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 9: return <Module9UvVisWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 10: return <Module10NmrWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 11: return <Module11FtirWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 12: return <Module12DscWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 13: return <Module13ParticleWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 14: return <Module14DisintegRxWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 15: return <Module15BridgeWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 16: return <Module16DissolutionWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 17: return <Module17ChartsWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 18: return <Module18TablesWorkbench ledger={ledger} updateLedger={updateLedger} />;
      case 19: return <Module19DossierWorkbench ledger={ledger} updateLedger={updateLedger} />;
      default: return null;
    }
  };

  if (view === 'landing' || !authSession?.user?.emailVerified) {
    return (
      <LandingHero
        onAuthenticated={(session, pass) => {
          setAuthSession(session);
          setResearcher({
            name: session.user.name,
            email: session.user.email,
            phone: session.user.phone || '',
            institute: session.user.institute || '',
            designation:
              session.user.designation ||
              (session.user.accountType === 'institution' ? 'Institutional Lab' : 'Researcher'),
            signedInAt: new Date().toISOString(),
          });
          if (pass) setPassState(pass);
          setView('manuals');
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

  const activeThemeConfig = getModuleThemeConfig(activeStep);

  return (
    <>
      <ModuleWorkstationFrame
        config={activeThemeConfig}
        meta={currentMeta}
        researcherName={researcher?.name || 'Formulation AI'}
        manualId={activeManual?.id || 'MAN-2026-01'}
        experimentId={ledger.experiment_id}
        experimentsList={activeManual?.experiments || []}
        syncStatus={syncStatus}
        activeStep={activeStep}
        menuOpen={mobileMenuOpen}
        onToggleMenu={() => setMobileMenuOpen((v) => !v)}
        onGoLanding={() => setView('landing')}
        onGoManuals={() => setView('manuals')}
        onSelectExperiment={(expId) => setActiveExpId(expId)}
        onExportPDF={() => {
          if (passState.status === 'expired') {
            setPricingOpen(true);
            return;
          }
          exportAcademicResultPDF(ledger, activeManual, researcher);
        }}
        onExportJSON={() => {
          if (passState.status === 'expired') {
            setPricingOpen(true);
            return;
          }
          exportLedgerJSON(ledger);
        }}
        onExportWord={() => {
          if (passState.status === 'expired') {
            setPricingOpen(true);
            return;
          }
          exportWordHtmlReport(ledger);
        }}
        onOpenPasses={() => setPricingOpen(true)}
        passesLabel={passChipLabel}
        onOpenGuide={() => setFormulaOpen(true)}
        onPrevStep={() => setActiveStep((s) => Math.max(1, s - 1))}
        onNextStep={() => setActiveStep((s) => Math.min(19, s + 1))}
      >
        {renderModule()}
      </ModuleWorkstationFrame>

      {/* Ultra-Bright Orange Glowing Circular 19Bench Logo Trigger + Step Index */}
      <button
        type="button"
        onClick={() => setMobileMenuOpen(true)}
        aria-label="Open 19-Step Workflow Overlay"
        title="Open 19-Step Workflow (All Modules)"
        className={`hidden md:flex fixed left-0 top-[88px] bottom-0 w-14 z-30 ws-calibrated-rail flex-col items-center justify-start pt-4 group cursor-pointer ${
          mobileMenuOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div
          className="flex flex-col items-center gap-1.5"
          style={{
            marginTop: `${Math.min(62, Math.max(0, (activeStep - 1) * 3.2))}vh`,
          }}
        >
          <span
            className="w-11 h-11 rounded-full flex items-center justify-center border-2 border-[#ffb347] focus-orb-pulse group-hover:scale-110 transition-transform duration-200"
            style={{
              background: 'radial-gradient(circle at 35% 30%, #ffbe3b 0%, #ff7a00 55%, #d94e00 100%)',
            }}
          >
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-8 h-8 object-contain drop-shadow-[0_0_8px_rgba(255,245,200,0.9)]"
            />
          </span>
          <span
            className="px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-tight rounded-[2px] border border-[#ff9d1a] bg-[#2a1400] text-[#ffb84d] group-hover:bg-[#ff7a00] group-hover:text-[#101316] transition-colors"
            style={{
              boxShadow: '0 0 12px rgba(255, 122, 0, 0.75)',
            }}
          >
            {String(activeStep).padStart(2, '0')}/19
          </span>
        </div>
      </button>

      {/* Focus Mode Slide-In 19-Step Overlay Backdrop */}
      <div
        onClick={() => setMobileMenuOpen(false)}
        className={`fixed inset-0 z-40 bg-black/60 transition-opacity duration-200 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Focus Mode Slide-In 19-Step Workstation Overlay Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#172029] border-r border-[#3d4d5e] flex flex-col transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace" }}
      >
        <div
          className="px-3 py-2.5 border-b border-[#0a0f14] flex items-center justify-between gap-2"
          style={{ background: 'linear-gradient(90deg, #1b2d42 0%, #15202c 100%)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-6 h-6 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-[#F5A623] truncate">
                {activeManual?.title || 'Lab Manual'}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#e6ecf2]">
                19-Step Workflow
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1 text-[#9fb3c8] hover:text-white hover:bg-[#2a3847] border border-transparent hover:border-[#3d4d5e] transition"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto glass-scroll">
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
                className={`w-full text-left px-2 py-1.5 text-[11px] flex items-center justify-between gap-2 border transition ${
                  active
                    ? 'bg-[#F5A623] text-[#121518] border-[#ffd27d] font-bold'
                    : 'bg-transparent text-[#c8d4e0] border-transparent hover:bg-[#222e3b] hover:border-[#3d4d5e]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-5 h-5 flex items-center justify-center text-[10px] font-bold shrink-0 border ${
                      active
                        ? 'bg-[#121518]/15 border-[#121518]/25 text-[#121518]'
                        : 'bg-[#0f161d] border-[#2f3c4a] text-[#8ea4ba]'
                    }`}
                  >
                    {String(m.id).padStart(2, '0')}
                  </span>
                  <span className="truncate">{m.shortTitle}</span>
                </div>
                {populated && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      active ? 'bg-[#121518]' : 'bg-[#29c47f]'
                    }`}
                    title="Data recorded in active Experiment_ID"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-3 py-1.5 bg-[#121920] border-t border-[#2f3c4a] text-[10px] text-[#7f91a3] flex items-center justify-between">
          <span>FOCUS MODE</span>
          <span>ESC: CLOSE</span>
        </div>
      </aside>

      <FormulaDrawer open={formulaOpen} onClose={() => setFormulaOpen(false)} meta={currentMeta} />
      <PricingModal open={pricingOpen} onClose={() => setPricingOpen(false)} onPassUpdated={(st) => setPassState(st)} />
      <SmartHoverGuide />
    </>
  );
}

export default App;
