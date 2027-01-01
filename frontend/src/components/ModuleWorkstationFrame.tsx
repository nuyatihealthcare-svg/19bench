import React from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FlaskConical,
  FolderKanban,
  Menu,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import type { ModuleMeta } from '../types/experiment';
import type { ModuleThemeConfig } from '../data/moduleThemeConfigs';

interface ModuleWorkstationFrameProps {
  config: ModuleThemeConfig;
  meta: ModuleMeta;
  researcherName: string;
  manualId: string;
  experimentId: string;
  experimentsList: Array<{ experiment_id: string }>;
  syncStatus: 'local' | 'synced';
  activeStep: number;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onGoLanding: () => void;
  onGoManuals: () => void;
  onSelectExperiment: (expId: string) => void;
  onLoadSample: () => void;
  onExportPDF: () => void;
  onExportJSON: () => void;
  onExportWord: () => void;
  onOpenPasses: () => void;
  passesLabel?: string;
  onOpenGuide: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  children: React.ReactNode;
}

export const ModuleWorkstationFrame: React.FC<ModuleWorkstationFrameProps> = ({
  config,
  meta,
  researcherName,
  manualId,
  experimentId,
  experimentsList,
  syncStatus,
  activeStep,
  menuOpen,
  onToggleMenu,
  onGoLanding,
  onGoManuals,
  onSelectExperiment,
  onLoadSample,
  onExportPDF,
  onExportJSON,
  onExportWord,
  onOpenPasses,
  passesLabel,
  onOpenGuide,
  onPrevStep,
  onNextStep,
  children,
}) => {
  const cssVars = {
    '--mod-module-accent': config.moduleAccent,
    '--mod-readout-tint': config.readoutTint,
    '--mod-grid-density': config.gridDensity,
  } as React.CSSProperties;

  return (
    <div
      className="bench-module-surface min-h-screen flex flex-col"
      data-module={config.moduleNumber}
      style={cssVars}
    >
      {/* 1. Classic 90s Workstation Title Bar (28px) */}
      <div className="sticky top-0 z-30">
        <div
          className="h-7 px-2.5 flex items-center justify-between gap-3 border-b"
          style={{
            background: 'linear-gradient(90deg, #1b2d42 0%, #162230 55%, #121b24 100%)',
            borderColor: '#0a0f14',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-4 h-4 object-contain shrink-0 cursor-pointer"
              onClick={onGoLanding}
              title="Back to 19Bench Intro"
            />
            <span className="ws-title-font text-[11px] text-[#e6ecf2] truncate">
              19Bench · {researcherName} — [Manual: {manualId} | Experiment: {experimentId} | Module {config.moduleNumber}: {meta.shortTitle}]
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            <span className="ws-win-ctrl" title="Minimize">_</span>
            <span className="ws-win-ctrl" title="Maximize">□</span>
            <button
              type="button"
              onClick={onGoManuals}
              className="ws-win-ctrl hover:bg-rose-900/60 hover:text-white cursor-pointer"
              title="Return to Manuals Hub"
            >
              ×
            </button>
          </div>
        </div>

        {/* 2. Classic Workstation Menu Strip (24px) */}
        <div className="h-6 px-2 flex items-center justify-between bg-[#19222c] border-b border-[#0a0f14]">
          <div className="flex items-center gap-0.5 overflow-x-auto">
            <button type="button" onClick={onToggleMenu} className="ws-menu-item inline-flex items-center gap-1">
              {menuOpen ? <X className="w-3 h-3" /> : <Menu className="w-3 h-3" />}
              View
            </button>
            <button type="button" onClick={onGoManuals} className="ws-menu-item">Manuals</button>
            <button type="button" onClick={onLoadSample} className="ws-menu-item">Tools</button>
            <button type="button" onClick={onExportPDF} className="ws-menu-item">Export</button>
            <button type="button" onClick={onOpenPasses} className="ws-menu-item">Passes</button>
            <button type="button" onClick={onOpenGuide} className="ws-menu-item">Help</button>
          </div>
          <span className="hidden md:inline ws-mono text-[10px] text-[#7f91a3] pr-1">
            {config.moduleCode} · {config.complianceGate}
          </span>
        </div>

        {/* 3. Beveled Icon Toolbar Strip */}
        <div className="px-3 py-1.5 bg-[#1d2732] border-b border-[#0a0f14] flex flex-wrap items-center justify-between gap-2" style={{ boxShadow: 'inset 0 1px 0 #344354' }}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoLanding}
              className="flex items-center gap-2 pr-2.5 border-r border-[#2f3c4a] hover:opacity-90 transition"
              title="Back to 19Bench Intro"
            >
              <div className="text-left">
                <div className="ws-title-font text-[12px] text-[#e6ecf2] leading-none">
                  19Bench <span className="text-[#7f91a3] font-normal">· {researcherName}</span>
                </div>
                <div className="ws-mono text-[9.5px] leading-tight mt-0.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: syncStatus === 'synced' ? '#29c47f' : '#29c47f' }} />
                  <span className={syncStatus === 'synced' ? 'text-[#29c47f]' : 'text-[#29c47f]'}>
                    {syncStatus === 'synced' ? 'SQLITE SYNCED [ONLINE]' : 'LOCAL LEDGER [ONLINE]'}
                  </span>
                </div>
              </div>
            </button>

            <button type="button" onClick={onGoManuals} className="ws-btn px-2.5 py-1 inline-flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-[#F5A623]" /> Manuals Hub
            </button>

            {experimentsList.length > 0 && (
              <select
                value={experimentId}
                onChange={(e) => onSelectExperiment(e.target.value)}
                className="ws-select px-2 py-1 text-[11px] max-w-[185px]"
                title="Switch Active Experiment"
              >
                {experimentsList.map((exp) => (
                  <option key={exp.experiment_id} value={exp.experiment_id}>
                    {exp.experiment_id}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={onLoadSample} className="ws-btn px-2.5 py-1 inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-[#F5A623]" /> Load Sample
            </button>
            <button type="button" onClick={onExportPDF} className="ws-btn px-2.5 py-1 inline-flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5 text-[#7ae5ee]" /> Result PDF
            </button>
            <button type="button" onClick={onExportJSON} className="ws-btn px-2 py-1 inline-flex items-center gap-1">
              <Download className="w-3.5 h-3.5 text-[#9fb3c8]" /> JSON
            </button>
            <button type="button" onClick={onExportWord} className="ws-btn px-2 py-1 inline-flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-[#7ae5ee]" /> Word
            </button>
            <button type="button" onClick={onOpenPasses} className="ws-btn-amber px-2.5 py-1 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> {passesLabel || 'Passes'}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Main Workstation Content Area */}
      <main className="flex-1 px-2.5 py-2 sm:px-3 md:pl-16 overflow-x-hidden">
        <div className="max-w-[1460px] mx-auto space-y-2">
          {/* Telemetry Module Title Strip */}
          <div className="ws-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <h1 className="ws-title-font text-sm sm:text-[15px] text-[#e4ebf2] truncate mr-1">
                {meta.title}
              </h1>
              <span className="ws-tag text-[#72dce5] border-[#19515a] bg-[#0B2A30]">
                [ {config.phaseTag} ]
              </span>
              <span className="ws-tag">
                [ {meta.computeBadge || 'DETERMINISTIC'} ]
              </span>
              <span className="ws-tag text-[#F5A623] border-[#6b4d16] bg-[#241a09]">
                [ {config.complianceGate} ]
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenGuide}
              className="ws-btn px-2.5 py-1 inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#F5A623]" />
              {activeStep === 1 ? 'Module 1 Guidebook' : 'Formula & Guideline'}
            </button>
          </div>

          {/* Active Module Surface */}
          <div className="ws-content-slot ws-panel p-2.5 sm:p-3">
            {children}
          </div>

          {/* Workstation Stepper Footer */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              disabled={activeStep === 1}
              onClick={onPrevStep}
              className="ws-btn px-3 py-1.5 inline-flex items-center gap-1 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous Step
            </button>
            <span className="ws-mono text-[11px] text-[#7f91a3]">
              Step {String(activeStep).padStart(2, '0')} / 19 · {config.primaryReadoutLabel}
            </span>
            <button
              type="button"
              disabled={activeStep === 19}
              onClick={onNextStep}
              className="ws-btn-amber px-3.5 py-1.5 inline-flex items-center gap-1 disabled:opacity-40"
            >
              Next Step <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </main>

      {/* 5. Slim Hardware Bottom Status Bar */}
      <footer className="ws-statusbar mt-2 flex flex-wrap items-center justify-between">
        <div className="flex flex-wrap items-center">
          <span className="ws-status-cell">For Help, press Guidebook</span>
          <span className="ws-status-cell">
            Engine:{' '}
            <span className="text-[#29c47f] font-semibold">ACTIVE</span>{' '}
            <span className="text-[#bcc8d4]">({config.engineLabel})</span>
          </span>
          <span className="ws-status-cell hidden sm:inline-flex">
            Gate: <span className="text-[#F5A623]">{config.complianceGate}</span>
          </span>
          <span className="ws-status-cell hidden md:inline-flex">
            EXP_ID: <span className="text-[#e6ecf2]">{experimentId}</span>
          </span>
        </div>
        <div className="hidden sm:flex items-center">
          <span className="px-2 py-0.5 border-l border-[#2f3c4a] text-[#7f91a3]">NUM</span>
          <span className="px-2 py-0.5 border-l border-[#2f3c4a] text-[#7f91a3]">CAPS</span>
          <span className="px-2 py-0.5 border-l border-[#2f3c4a] text-[#7f91a3]">SCRL</span>
        </div>
      </footer>
    </div>
  );
};
