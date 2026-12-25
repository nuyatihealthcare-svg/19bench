import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  FlaskConical,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  User,
  LogOut,
} from 'lucide-react';
import type { ExperimentLedger, LabManual, ResearcherProfile } from '../types/experiment';
import { exportAcademicResultPDF, exportManualCompiledPDF } from '../utils/exporters';

interface ManualsHubProps {
  manuals: LabManual[];
  activeManualId: string;
  researcher: ResearcherProfile | null;
  onSelectManual: (manualId: string) => void;
  onCreateManual: (title: string, description: string) => void;
  onDeleteManual: (manualId: string) => void;
  onCreateExperiment: (
    manualId: string,
    expId: string,
    title: string,
    description: string,
    moleculeName: string
  ) => void;
  onOpenExperiment: (manualId: string, expId: string, step?: number) => void;
  onDeleteExperiment: (manualId: string, expId: string) => void;
  onLoadSampleExperiment: (manualId: string) => void;
  onBackToLanding: () => void;
}

function countCompletedModules(exp: ExperimentLedger): number {
  let c = 0;
  if (exp.m1.problemStatement.trim()) c++;
  if (exp.m2.smiles.trim()) c++;
  if (exp.m3.length) c++;
  if (exp.m4.length) c++;
  if (exp.m5.entries.length) c++;
  if (exp.m6.length) c++;
  if (exp.m7.runs.length) c++;
  if (exp.m8.drugMassMg > 0) c++;
  if (exp.m9.length) c++;
  if (exp.m10.notes.trim() || exp.m9.length >= 2) c++;
  if (exp.m11.points.length) c++;
  if (exp.m12.points.length) c++;
  if (exp.m13.diametersNm.length) c++;
  if (exp.m14.timepoints.length) c++;
  if (exp.m15.tabletHardnessN > 0) c++;
  if (exp.m16.doseMg > 0) c++;
  if (exp.m17.title.trim()) c++;
  if (exp.m18.caption.trim()) c++;
  if (exp.m19.length) c++;
  return c;
}

export const ManualsHub: React.FC<ManualsHubProps> = ({
  manuals,
  activeManualId,
  researcher,
  onSelectManual,
  onCreateManual,
  onDeleteManual,
  onCreateExperiment,
  onOpenExperiment,
  onDeleteExperiment,
  onLoadSampleExperiment,
  onBackToLanding,
}) => {
  const [search, setSearch] = useState('');
  const [showNewManual, setShowNewManual] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualDesc, setManualDesc] = useState('');

  const [showNewExp, setShowNewExp] = useState(false);
  const [expId, setExpId] = useState(`EXP-2026-${Math.floor(100 + Math.random() * 900)}`);
  const [expTitle, setExpTitle] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expMolecule, setExpMolecule] = useState('');

  const selectedManual = manuals.find((m) => m.id === activeManualId) || manuals[0] || null;

  const filteredExperiments = (selectedManual?.experiments || []).filter(
    (e) =>
      e.experiment_id.toLowerCase().includes(search.toLowerCase()) ||
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      (e.molecule_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    onCreateManual(manualTitle.trim(), manualDesc.trim() || 'Formulation & analytical research manual.');
    setManualTitle('');
    setManualDesc('');
    setShowNewManual(false);
  };

  const submitExperiment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManual || !expId.trim() || !expTitle.trim()) return;
    onCreateExperiment(
      selectedManual.id,
      expId.trim().toUpperCase(),
      expTitle.trim(),
      expDesc.trim(),
      expMolecule.trim()
    );
    setExpId(`EXP-2026-${Math.floor(100 + Math.random() * 900)}`);
    setExpTitle('');
    setExpDesc('');
    setExpMolecule('');
    setShowNewExp(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#05080f] text-slate-50 relative overflow-x-hidden">
      <div className="template-bg-flow" />

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 lab-glass px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToLanding}
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition"
            title="Back to 19Bench Home"
          >
            <img
              src="/logo-19bench.png"
              alt="19Bench"
              className="w-9 h-9 object-contain drop-shadow-[0_0_14px_rgba(245,158,11,0.5)]"
            />
            <div>
              <div className="text-sm font-display font-extrabold tracking-tight text-white">
                19Bench <span className="text-amber-400 font-semibold">· Lab Manuals Hub</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Endless Manuals &amp; Experiment Ledgers → 19 Unlocked Modules
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-3">
          {researcher && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <User className="w-3.5 h-3.5 text-amber-400" />
              <div>
                <span className="font-semibold text-white">{researcher.name}</span>
                {researcher.institute && (
                  <span className="text-slate-400 ml-1.5">· {researcher.institute}</span>
                )}
              </div>
            </div>
          )}
          <button
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-slate-300 hover:bg-white/5 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Home
          </button>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl w-full mx-auto px-5 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
        {/* Left: Manuals List */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold uppercase tracking-wider text-amber-400">
              Your Lab Manuals ({manuals.length})
            </h2>
            <button
              onClick={() => setShowNewManual(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-bold shadow-[0_0_16px_rgba(249,115,22,0.35)] hover:from-[#f97316] hover:to-[#fbbf24] transition"
            >
              <FolderPlus className="w-3.5 h-3.5" /> New Manual
            </button>
          </div>

          <div className="space-y-2.5">
            {manuals.map((m) => {
              const active = selectedManual?.id === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => onSelectManual(m.id)}
                  className={`cursor-pointer rounded-2xl p-4 border transition ${
                    active
                      ? 'bg-[#0D1424]/85 border-amber-400/50 shadow-[0_0_24px_rgba(245,158,11,0.18)]'
                      : 'lab-glass-card hover:border-amber-400/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-amber-400">{m.id}</span>
                      <h3 className="text-sm font-bold text-white truncate mt-0.5">{m.title}</h3>
                    </div>
                    {manuals.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteManual(m.id);
                        }}
                        className="p-1 text-slate-500 hover:text-rose-400 transition"
                        title="Delete Manual"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2 mt-1">{m.description}</p>
                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-white/10 text-[11px]">
                    <span className="text-slate-300 font-medium">
                      {m.experiments.length} Experiment{m.experiments.length === 1 ? '' : 's'}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        exportManualCompiledPDF(m, researcher);
                      }}
                      className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-semibold"
                    >
                      <FileText className="w-3 h-3" /> Manual PDF
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right: Experiments inside Selected Manual */}
        <section className="lg:col-span-8 space-y-5">
          {selectedManual ? (
            <>
              <div className="lab-glass-card rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <div className="inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-mono text-amber-300">{selectedManual.id}</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-display font-extrabold text-white">
                    {selectedManual.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {selectedManual.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => exportManualCompiledPDF(selectedManual, researcher)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-sky-400" /> Export Compiled PDF
                  </button>
                  <button
                    onClick={() => {
                      setExpId(`EXP-2026-${Math.floor(100 + Math.random() * 900)}`);
                      setShowNewExp(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-bold shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:from-[#f97316] hover:to-[#fbbf24] transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Experiment
                  </button>
                </div>
              </div>

              {/* Search & Quick Sample */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border"
                    placeholder="Search experiments by ID, title, or molecule..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => onLoadSampleExperiment(selectedManual.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f97316]/15 border border-[#f97316]/35 text-[#fed7aa] text-xs font-semibold hover:bg-[#f97316]/25 transition"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-amber-400" /> Add Demo Curcumin Experiment
                </button>
              </div>

              {/* Experiment Cards */}
              {filteredExperiments.length === 0 ? (
                <div className="lab-glass-card rounded-2xl p-8 text-center space-y-3">
                  <FlaskConical className="w-8 h-8 text-amber-400 mx-auto" />
                  <div className="text-sm font-bold text-white">No experiments yet in this manual</div>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Create an Experiment ID to unlock all 19 formulation &amp; analytical tools and automatically save results for your Academic PDF.
                  </p>
                  <button
                    onClick={() => setShowNewExp(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create First Experiment
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredExperiments.map((exp) => {
                    const completed = countCompletedModules(exp);
                    return (
                      <div
                        key={exp.experiment_id}
                        className="lab-glass-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                              {exp.experiment_id}
                            </span>
                            <span className="text-[10px] font-mono text-amber-300">
                              {completed}/19 modules
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-white leading-snug">{exp.title}</h3>
                          <p className="text-xs text-slate-400 line-clamp-2">
                            {exp.description || exp.m1.problemStatement || 'Ready for data entry across all 19 modules.'}
                          </p>
                          {exp.molecule_name && (
                            <div className="text-[11px] text-sky-300">
                              Active: <span className="font-semibold">{exp.molecule_name}</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-white/10">
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#ea580c] to-[#f59e0b] rounded-full transition-all"
                              style={{ width: `${Math.min(100, Math.round((completed / 19) * 100))}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              onClick={() => onOpenExperiment(selectedManual.id, exp.experiment_id, 1)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-bold hover:from-[#f97316] hover:to-[#fbbf24] transition"
                            >
                              Open 19 Features <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => exportAcademicResultPDF(exp, selectedManual, researcher)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/10"
                              title="Download Academic Result PDF"
                            >
                              <FileText className="w-3.5 h-3.5 text-sky-400" /> PDF
                            </button>
                            <button
                              onClick={() => onDeleteExperiment(selectedManual.id, exp.experiment_id)}
                              className="p-1.5 rounded-lg border border-white/10 text-slate-500 hover:text-rose-400 hover:border-rose-500/30"
                              title="Delete Experiment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>

      {/* Create New Manual Modal */}
      {showNewManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form onSubmit={submitManual} className="lab-glass-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-display font-bold text-white">Create Lab Manual</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Manual Title *</label>
              <input
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="e.g., Polymeric Nanoparticles Thesis"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description / Scope</label>
              <textarea
                rows={3}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="Describe the research objective of this manual..."
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewManual(false)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-bold"
              >
                Create Manual
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create New Experiment Modal */}
      {showNewExp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form onSubmit={submitExperiment} className="lab-glass-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-display font-bold text-white">Create New Experiment</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Experiment ID *</label>
              <input
                className="w-full px-3 py-2 rounded-lg text-sm font-mono border"
                value={expId}
                onChange={(e) => setExpId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Experiment Title *</label>
              <input
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="e.g., Quercetin Nanoemulsion Optimization"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Active / Molecule Name</label>
              <input
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="e.g., Quercetin"
                value={expMolecule}
                onChange={(e) => setExpMolecule(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Description / Objective</label>
              <textarea
                rows={3}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="Brief objective stored in your Academic Result PDF..."
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewExp(false)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-bold"
              >
                Create &amp; Open 19 Features
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
