import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FileText,
  FolderArchive,
  GraduationCap,
  ImagePlus,
  Palette,
  Plus,
  Presentation,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type { ExperimentLedger, QuoteNote } from '../../types/experiment';
import type { M19Tab, M19UiTheme, Module19Assessment } from '../../types/module19';
import {
  buildDossierLatex,
  buildDossierMarkdown,
  buildDossierWordHtml,
  buildProposalMarkdown,
  buildProposalWordHtml,
  computeM19MasterHash,
  computeM19Readiness,
  createInitialModule19Assessment,
  exportDossierToPptx,
  exportFullBundleZip,
  generateM19ProposalSections,
  generateM19Snippets,
  generateM19VivaQuestions,
} from './dossierEngine';

interface Props {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const Module19DossierWorkbench: React.FC<Props> = ({ ledger, updateLedger }) => {
  const [toast, setToast] = useState<string | null>(null);
  const [newText, setNewText] = useState('');
  const [newCat, setNewCat] = useState<QuoteNote['category']>('Manuscript');
  const [newStep, setNewStep] = useState(19);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<'ALL' | QuoteNote['category']>('ALL');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const assessment: Module19Assessment = useMemo(
    () => ledger.module19_assessment ?? createInitialModule19Assessment(),
    [ledger]
  );

  const notes = ledger.m19 || [];
  const snippets = useMemo(() => generateM19Snippets(ledger), [ledger]);
  const proposal = useMemo(() => generateM19ProposalSections(ledger, assessment), [ledger, assessment]);
  const viva = useMemo(() => generateM19VivaQuestions(ledger), [ledger]);
  const readiness = useMemo(() => computeM19Readiness(ledger), [ledger]);
  const masterHash = useMemo(() => computeM19MasterHash(ledger, notes), [ledger, notes]);

  const handleExportPptx = () => {
    flash('Generating 8-slide PowerPoint (.pptx) with embedded charts...');
    void exportDossierToPptx(ledger, assessment, snippets, proposal, viva, readiness, masterHash)
      .then(() => flash('Downloaded 8-slide PowerPoint deck (.pptx)!'))
      .catch((err) => flash(`PPTX export failed: ${err instanceof Error ? err.message : 'unknown error'}`));
  };

  const handleExportZip = () => {
    flash('Packaging full submission bundle (.zip)...');
    void exportFullBundleZip(ledger, assessment, snippets, proposal, viva, readiness, masterHash)
      .then(() => flash('Downloaded complete Full Bundle (.zip)!'))
      .catch((err) => flash(`ZIP export failed: ${err instanceof Error ? err.message : 'unknown error'}`));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      flash('Logo too large (max 1.5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      commit({
        ...assessment,
        brandingLogoDataUrl: String(reader.result || ''),
        brandingLogoName: file.name,
      });
      flash(`Uploaded cover logo: ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  const readyCount = readiness.filter((r) => r.populated).length;
  const readyPct = Math.round((readyCount / readiness.length) * 100);

  const commit = (next: Module19Assessment) => {
    updateLedger((prev) => ({
      ...prev,
      module19_assessment: { ...next, updatedAt: new Date().toISOString() },
    }));
  };

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const addNote = (text = newText, category: QuoteNote['category'] = newCat, stepId = newStep) => {
    if (!text.trim()) return;
    updateLedger((prev) => ({
      ...prev,
      m19: [
        {
          id: `NOTE-${Date.now().toString(36)}`,
          stepId,
          category,
          text: text.trim(),
          timestamp: new Date().toISOString(),
        },
        ...(prev.m19 || []),
      ],
    }));
    if (text === newText) setNewText('');
    flash(`Added ${category} note (Step ${stepId}).`);
  };

  const togglePin = (id: string) => {
    const pinned = assessment.pinnedNoteIds.includes(id)
      ? assessment.pinnedNoteIds.filter((x) => x !== id)
      : [...assessment.pinnedNoteIds, id];
    commit({ ...assessment, pinnedNoteIds: pinned });
  };

  const deleteNote = (id: string) => {
    updateLedger((prev) => ({
      ...prev,
      m19: (prev.m19 || []).filter((n) => n.id !== id),
      module19_assessment: {
        ...assessment,
        pinnedNoteIds: assessment.pinnedNoteIds.filter((x) => x !== id),
      },
    }));
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => (filterCat === 'ALL' ? true : n.category === filterCat))
      .filter((n) => (!q ? true : n.text.toLowerCase().includes(q) || `step ${n.stepId}`.includes(q)))
      .sort((a, b) => {
        const pa = assessment.pinnedNoteIds.includes(a.id) ? 1 : 0;
        const pb = assessment.pinnedNoteIds.includes(b.id) ? 1 : 0;
        if (pa !== pb) return pb - pa;
        return b.timestamp.localeCompare(a.timestamp);
      });
  }, [notes, search, filterCat, assessment.pinnedNoteIds]);

  return (
    <div className="space-y-4" data-m17-theme={assessment.uiTheme}>
      {/* Header Banner */}
      <div className="m17-card rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">MODULE 19 / 19 · CAPSTONE</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">{readyCount}/19 Ready ({readyPct}%)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 text-slate-700">{masterHash}</span>
          </div>
          <h2 className="text-lg font-bold mt-1">Manuscript Framing, Viva Defense & Audit Dossier Hub</h2>
          <p className="text-xs m17-muted">
            Auto-drafted manuscript sections · Context-aware Viva Q&A · Pinned audit trail · Full Word / Markdown / LaTeX / JSON Dossier
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="m17-subcard inline-flex items-center gap-1 px-2 py-1 rounded-lg border">
            <Palette className="w-3.5 h-3.5 m17-muted" />
            {([['paper', 'Paper'], ['dark', 'Dark'], ['contrast', 'Contrast']] as Array<[M19UiTheme, string]>).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => commit({ ...assessment, uiTheme: id })}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  assessment.uiTheme === id ? 'bg-sky-600 text-white' : 'm17-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            onClick={handleExportZip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <FolderArchive className="w-3.5 h-3.5" /> Full Bundle (.zip)
          </button>
          <button
            onClick={handleExportPptx}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700"
          >
            <Presentation className="w-3.5 h-3.5" /> Export PPT (.pptx)
          </button>
          <button
            onClick={() => {
              const html = buildDossierWordHtml(ledger, assessment, snippets, viva, readiness, masterHash);
              downloadBlob(new Blob([html], { type: 'application/msword' }), `${ledger.experiment_id}_final_dossier.doc`);
              flash('Downloaded complete Word dossier (.doc)!');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700"
          >
            <Download className="w-3.5 h-3.5" /> Dossier (.doc)
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800">
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'snippets', label: 'Manuscript Snippets', icon: Sparkles },
          { id: 'proposal', label: 'Proposal Draft', icon: ClipboardList },
          { id: 'viva', label: `Viva & Reviewer Q&A (${viva.length})`, icon: GraduationCap },
          { id: 'notes', label: `Notes & Audit Trail (${notes.length})`, icon: Edit3 },
          { id: 'export', label: `Readiness (${readyCount}/19) & Export`, icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = assessment.activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => commit({ ...assessment, activeTab: t.id as M19Tab })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MANUSCRIPT SNIPPETS */}
      {assessment.activeTab === 'snippets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {snippets.map((s) => (
            <div key={s.id} className="m17-card rounded-xl border p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 mb-1">
                    {s.gateTag}
                  </span>
                  <h3 className="text-sm font-bold">{s.title}</h3>
                  <p className="text-[11px] m17-muted">{s.subtitle}</p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    onClick={() => { navigator.clipboard?.writeText(s.body); flash(`Copied ${s.title}.`); }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                  <button
                    onClick={() => addNote(s.body, 'Manuscript', 19)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Save Note
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed m17-paper-surface p-3.5 rounded-lg">{s.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB: PROJECT PROPOSAL DRAFT */}
      {assessment.activeTab === 'proposal' && (
        <div className="space-y-4">
          <div className="m17-card rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 font-semibold">
                <span className="m17-muted">Timeline (Weeks):</span>
                <input
                  type="number"
                  min={4}
                  max={156}
                  className="w-16 px-2 py-1 border rounded text-xs"
                  value={assessment.proposalDurationWeeks ?? 24}
                  onChange={(e) => commit({ ...assessment, proposalDurationWeeks: Math.max(4, Number(e.target.value) || 24) })}
                />
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold flex-1 min-w-[240px]">
                <span className="m17-muted">Budget / Resources:</span>
                <input
                  className="flex-1 px-2 py-1 border rounded text-xs"
                  value={assessment.proposalBudgetNote ?? ''}
                  onChange={(e) => commit({ ...assessment, proposalBudgetNote: e.target.value })}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => {
                  const html = buildProposalWordHtml(ledger, assessment, proposal, masterHash);
                  downloadBlob(new Blob([html], { type: 'application/msword' }), `${ledger.experiment_id}_project_proposal.doc`);
                  flash('Downloaded Project Proposal (.doc)!');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-sky-600 text-white font-semibold"
              >
                <FileText className="w-3.5 h-3.5" /> Proposal (.doc)
              </button>
              <button
                onClick={() => {
                  const md = buildProposalMarkdown(ledger, assessment, proposal, masterHash);
                  downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${ledger.experiment_id}_project_proposal.md`);
                  flash('Downloaded Project Proposal (.md)!');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-800 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Markdown (.md)
              </button>
              <button
                onClick={handleExportPptx}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-600 text-white font-semibold"
              >
                <Presentation className="w-3.5 h-3.5" /> Export PPT (.pptx)
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {proposal.map((sec) => {
              const val = assessment.proposalOverrides?.[sec.id] ?? sec.defaultBody;
              return (
                <div key={sec.id} className="m17-card rounded-xl border p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">{sec.title}</h3>
                      <p className="text-[11px] m17-muted">{sec.subtitle}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => { navigator.clipboard?.writeText(val); flash(`Copied ${sec.title}.`); }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-[11px] font-semibold"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                      <button
                        onClick={() => addNote(`[${sec.title}] ${val}`, 'Manuscript', 19)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold"
                      >
                        <Plus className="w-3 h-3" /> Save Note
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="w-full h-28 p-2.5 border rounded text-xs leading-relaxed"
                    value={val}
                    onChange={(e) =>
                      commit({
                        ...assessment,
                        proposalOverrides: { ...(assessment.proposalOverrides || {}), [sec.id]: e.target.value },
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: VIVA & REVIEWER Q&A */}
      {assessment.activeTab === 'viva' && (
        <div className="space-y-3">
          {viva.map((v) => {
            const val = assessment.vivaAnswers[v.id] ?? v.suggestedAnswer;
            return (
              <div key={v.id} className="m17-card rounded-xl border p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">{v.topic}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-100 text-slate-700">{v.trigger}</span>
                  </div>
                  <button
                    onClick={() => addNote(`Q: ${v.question} | A: ${val}`, 'Viva', 19)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 text-white text-[11px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Save to Viva Notes
                  </button>
                </div>
                <div className="text-xs font-bold">{v.question}</div>
                <textarea
                  className="w-full h-20 p-2 border rounded text-xs leading-relaxed"
                  value={val}
                  onChange={(e) => commit({ ...assessment, vivaAnswers: { ...assessment.vivaAnswers, [v.id]: e.target.value } })}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: NOTES & AUDIT TRAIL */}
      {assessment.activeTab === 'notes' && (
        <div className="space-y-4">
          {/* Add Note */}
          <div className="m17-card rounded-xl border p-3 flex flex-wrap gap-2 items-center">
            <select
              className="px-2.5 py-1.5 border rounded text-xs font-semibold"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as QuoteNote['category'])}
            >
              <option value="Manuscript">Manuscript</option>
              <option value="Viva">Viva Defense</option>
              <option value="Observation">Observation</option>
              <option value="Audit">Audit</option>
            </select>
            <select
              className="px-2 py-1.5 border rounded text-xs"
              value={newStep}
              onChange={(e) => setNewStep(Number(e.target.value))}
            >
              {Array.from({ length: 19 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>Step {n}</option>
              ))}
            </select>
            <input
              className="flex-1 min-w-[220px] px-3 py-1.5 border rounded text-xs"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }}
              placeholder="Add viva quote, manuscript phrasing, or audit observation..."
            />
            <button onClick={() => addNote()} className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-semibold">
              <Plus className="w-3.5 h-3.5" /> Add Note
            </button>
          </div>

          {/* Search & Filter */}
          <div className="m17-card rounded-xl border p-3 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 m17-muted" />
              <input
                className="w-full pl-8 pr-2.5 py-1 border rounded text-xs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes or Step #..."
              />
            </div>
            {(['ALL', 'Manuscript', 'Viva', 'Observation', 'Audit'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setFilterCat(c)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                  filterCat === c ? 'bg-slate-900 text-white border-slate-900' : 'm17-subcard'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Notes List */}
          <div className="space-y-2">
            {filteredNotes.length === 0 ? (
              <div className="m17-card rounded-xl border p-8 text-center text-xs m17-muted">
                No matching notes yet. Save a snippet, Viva answer, or add a custom note above.
              </div>
            ) : (
              filteredNotes.map((n) => {
                const pinned = assessment.pinnedNoteIds.includes(n.id);
                const isEditing = editingNoteId === n.id;
                return (
                  <div key={n.id} className="m17-card rounded-xl border p-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                          {n.category} · Step {n.stepId}
                        </span>
                        <span className="text-[10px] font-mono m17-muted">{n.timestamp.slice(0, 10)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => togglePin(n.id)}
                          title={pinned ? 'Unpin note' : 'Pin key quote'}
                          className={`p-1 rounded border ${pinned ? 'bg-amber-100 border-amber-400 text-amber-700' : 'border-slate-300 bg-white text-slate-600'}`}
                        >
                          <Star className="w-3.5 h-3.5" fill={pinned ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          onClick={() => setEditingNoteId(isEditing ? null : n.id)}
                          className="p-1 rounded border border-slate-300 bg-white text-slate-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteNote(n.id)}
                          className="p-1 rounded border border-rose-200 bg-white text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {isEditing ? (
                      <textarea
                        className="w-full h-20 p-2 border rounded text-xs"
                        value={n.text}
                        onChange={(e) => {
                          const txt = e.target.value;
                          updateLedger((prev) => ({
                            ...prev,
                            m19: (prev.m19 || []).map((x) => (x.id === n.id ? { ...x, text: txt } : x)),
                          }));
                        }}
                      />
                    ) : (
                      <p className="text-xs leading-relaxed">{n.text}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: READINESS & DOSSIER EXPORT */}
      {assessment.activeTab === 'export' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-4">
            <div className="m17-card rounded-xl border p-4 space-y-3">
              <h3 className="text-sm font-bold">Dossier Metadata</h3>
              <div>
                <label className="block text-[11px] font-semibold m17-muted mb-0.5">Author / Researcher</label>
                <input className="w-full px-2.5 py-1.5 border rounded text-xs" value={assessment.authorName} onChange={(e) => commit({ ...assessment, authorName: e.target.value })} placeholder="Dr. / M.Pharm Researcher" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold m17-muted mb-0.5">Institution / Company</label>
                <input className="w-full px-2.5 py-1.5 border rounded text-xs" value={assessment.institution} onChange={(e) => commit({ ...assessment, institution: e.target.value })} placeholder="Department / R&D Lab" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold m17-muted mb-0.5">Target Journal / Submission</label>
                <input className="w-full px-2.5 py-1.5 border rounded text-xs" value={assessment.targetJournal} onChange={(e) => commit({ ...assessment, targetJournal: e.target.value })} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold m17-muted mb-0.5">Cover Tagline (PPTX / Word / LaTeX)</label>
                <input
                  className="w-full px-2.5 py-1.5 border rounded text-xs"
                  value={assessment.brandingTagline ?? ''}
                  onChange={(e) => commit({ ...assessment, brandingTagline: e.target.value })}
                  placeholder="Optional subtitle or department tagline"
                />
              </div>
              <div className="pt-1 space-y-2">
                <label className="block text-[11px] font-semibold m17-muted">University / Company Cover Logo</label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-800 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                    <ImagePlus className="w-3.5 h-3.5" /> Upload Logo
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={handleLogoUpload} />
                  </label>
                  {assessment.brandingLogoDataUrl && (
                    <button
                      onClick={() => commit({ ...assessment, brandingLogoDataUrl: undefined, brandingLogoName: undefined })}
                      className="px-2 py-1 rounded border border-rose-200 bg-white text-rose-600 text-[11px] font-semibold"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {assessment.brandingLogoDataUrl && (
                  <div className="p-2 rounded border border-slate-200 bg-white inline-flex items-center gap-2">
                    <img src={assessment.brandingLogoDataUrl} alt="Logo preview" className="h-9 max-w-[140px] object-contain" />
                    <span className="text-[10px] font-mono text-slate-600 truncate max-w-[120px]">{assessment.brandingLogoName || 'logo.png'}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="m17-card rounded-xl border p-4 space-y-2.5">
              <h3 className="text-sm font-bold">Final Dossier Exports</h3>
              <p className="text-[11px] font-mono m17-muted">Master Hash: {masterHash}</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleExportZip}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <FolderArchive className="w-3.5 h-3.5" /> Export Full Bundle (.zip · PPTX+DOC+XLSX+PNG)
                </button>
                <button
                  onClick={handleExportPptx}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                >
                  <Presentation className="w-3.5 h-3.5" /> PowerPoint Deck (.pptx · Embedded Charts)
                </button>
                <button
                  onClick={() => {
                    const html = buildDossierWordHtml(ledger, assessment, snippets, viva, readiness, masterHash);
                    downloadBlob(new Blob([html], { type: 'application/msword' }), `${ledger.experiment_id}_final_dossier.doc`);
                    flash('Exported Word dossier (.doc).');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold"
                >
                  <FileText className="w-3.5 h-3.5" /> Word (.doc)
                </button>
                <button
                  onClick={() => {
                    const md = buildDossierMarkdown(ledger, assessment, snippets, viva, readiness, masterHash);
                    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${ledger.experiment_id}_final_dossier.md`);
                    flash('Exported Markdown dossier (.md).');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Markdown (.md)
                </button>
                <button
                  onClick={() => {
                    const tex = buildDossierLatex(ledger, assessment, snippets, masterHash);
                    downloadBlob(new Blob([tex], { type: 'application/x-tex;charset=utf-8' }), `${ledger.experiment_id}_final_dossier.tex`);
                    flash('Exported LaTeX skeleton (.tex).');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold"
                >
                  <FileCode2 className="w-3.5 h-3.5" /> LaTeX (.tex)
                </button>
                <button
                  onClick={() => {
                    downloadBlob(
                      new Blob([JSON.stringify({ masterHash, assessment, ledger }, null, 2)], { type: 'application/json' }),
                      `${ledger.experiment_id}_full_audit_backup.json`
                    );
                    flash('Exported full JSON audit backup.');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Audit JSON
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 m17-card rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">19-Module Suite Readiness Matrix</h3>
              <span className="text-xs font-bold text-emerald-700">{readyCount} / 19 ({readyPct}%)</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${readyPct}%` }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-96 overflow-y-auto">
              {readiness.map((r) => (
                <div key={r.stepId} className="m17-subcard p-2 rounded-lg border flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {r.populated ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold truncate">M{r.stepId}. {r.label}</div>
                      <div className="text-[10px] m17-muted truncate">{r.phase} · {r.detail}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
