import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  GitBranch,
  History,
  Lock,
  Network,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CandidateFields,
  CandidateProblemStatement,
  ExperimentLedger,
  Module1ScopeLedger,
  PaperReviewEntry,
  ScopeRevision,
  WebMapEdge,
} from '../types/experiment';
import {
  buildScholarQueryAndUrl,
  computeFieldDiffs,
  createInitialScopeLedger,
  extractReferenceFromFile,
  lookupDoiMetadata,
  rankLocalCandidates,
  runScopeValidation,
  SCOPE_SEED_PRESETS,
} from '../services/scopeEngine';

interface Module1ScopeValidatorProps {
  ledger: ExperimentLedger;
  manualId: string;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
  onJumpToStep?: (step: number) => void;
}

type InspectorTab = 'summary' | 'webmap' | 'scores';

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  api: { x: 105, y: 72 },
  indication: { x: 395, y: 72 },
  carrier: { x: 105, y: 185 },
  mechanism: { x: 395, y: 185 },
  cqa: { x: 105, y: 280 },
  assay: { x: 395, y: 280 },
};

function deltaBadge(val: number) {
  if (val > 0) return <span className="text-emerald-400 font-mono text-[10px]">+{val}</span>;
  if (val < 0) return <span className="text-rose-400 font-mono text-[10px]">{val}</span>;
  return <span className="text-slate-500 font-mono text-[10px]">0.0</span>;
}

// Deterministic infinite high-contrast color scheme via golden-angle hue spacing
function getPsColor(psId: string, fallbackIndex = 0) {
  const numMatch = psId.match(/\d+/);
  const idx = numMatch ? Math.max(0, Number(numMatch[0]) - 1) : fallbackIndex;
  const hue = Math.round((38 + idx * 137.508) % 360);
  return {
    hue,
    solid: `hsl(${hue} 86% 62%)`,
    text: `hsl(${hue} 92% 76%)`,
    bg: `hsla(${hue}, 85%, 56%, 0.14)`,
    bgStrong: `hsla(${hue}, 85%, 56%, 0.26)`,
    border: `hsla(${hue}, 86%, 62%, 0.55)`,
    borderActive: `hsla(${hue}, 90%, 66%, 0.9)`,
    fillBubble: `hsla(${hue}, 88%, 55%, 0.44)`,
    glow: `0 0 16px hsla(${hue}, 90%, 58%, 0.35)`,
  };
}

const RadialGauge: React.FC<{
  label: string;
  value: number;
  stroke: string;
  verdict: string;
  sub: React.ReactNode;
}> = ({ label, value, stroke, verdict, sub }) => {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 flex flex-col items-center text-center hover:border-amber-400/30 transition">
      <div className="relative w-20 h-20">
        <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
          <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-display font-extrabold text-white leading-none">{clamped}</span>
          <span className="text-[9px] font-mono text-slate-400">/100</span>
        </div>
      </div>
      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mt-1.5">{label}</div>
      <span
        className="mt-1 px-2 py-0.5 rounded-full text-[9px] font-semibold border"
        style={{
          color: stroke,
          borderColor: `${stroke}55`,
          backgroundColor: `${stroke}18`,
        }}
      >
        {verdict}
      </span>
      <div className="mt-1 text-[10px] text-slate-400">{sub}</div>
    </div>
  );
};

const ImpactBar: React.FC<{
  label: string;
  value: number;
  maxAbs: number;
  note: string;
}> = ({ label, value, maxAbs, note }) => {
  const pct = Math.min(100, (Math.abs(value) / Math.max(1, maxAbs)) * 100);
  const isPos = value > 0;
  const isNeg = value < 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-200 font-medium">{label}</span>
        <span
          className={`font-mono font-bold ${
            isPos ? 'text-emerald-300' : isNeg ? 'text-rose-300' : 'text-slate-400'
          }`}
        >
          {isPos ? `+${value}` : value}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isPos ? 'bg-emerald-400' : isNeg ? 'bg-rose-400' : 'bg-slate-500'
          }`}
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
      <div className="text-[10px] text-slate-400 leading-snug">{note}</div>
    </div>
  );
};

export const Module1ScopeValidator: React.FC<Module1ScopeValidatorProps> = ({
  ledger,
  manualId,
  updateLedger,
  onJumpToStep,
}) => {
  const scope: Module1ScopeLedger = useMemo(
    () => ledger.module_1_scope || createInitialScopeLedger(ledger),
    [ledger]
  );

  const activeCandidate: CandidateProblemStatement = useMemo(
    () =>
      scope.candidates.find((c) => c.ps_id === scope.active_ps_id) ||
      scope.candidates[0],
    [scope]
  );

  const activeRevision: ScopeRevision | null = useMemo(() => {
    if (!activeCandidate?.revisions?.length) return null;
    return (
      activeCandidate.revisions.find((r) => r.version === activeCandidate.active_version) ||
      activeCandidate.revisions[activeCandidate.revisions.length - 1]
    );
  }, [activeCandidate]);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('summary');
  const [validating, setValidating] = useState(false);
  const [parsingRef, setParsingRef] = useState(false);
  const [showFormula, setShowFormula] = useState(false);
  const [doiInput, setDoiInput] = useState('');
  const [selectedEdge, setSelectedEdge] = useState<WebMapEdge | null>(null);
  const [diffRevVersion, setDiffRevVersion] = useState<number | null>(null);
  const [copiedQuery, setCopiedQuery] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEdge(null);
    setDiffRevVersion(null);
    setDoiInput('');
    setStatusBanner(null);
  }, [manualId, ledger.experiment_id]);

  const ranked = useMemo(() => rankLocalCandidates(scope.candidates), [scope.candidates]);
  const bestProbable = ranked[0] || null;
  const fallbackLinks = useMemo(
    () => buildScholarQueryAndUrl(activeCandidate.fields),
    [activeCandidate.fields]
  );

  const commitScope = (nextScope: Module1ScopeLedger, syncPrimaryToM1 = false) => {
    updateLedger((prev) => {
      const updated: ExperimentLedger = { ...prev, module_1_scope: nextScope };
      if (syncPrimaryToM1) {
        const primary =
          nextScope.candidates.find((c) => c.ps_id === nextScope.locked_primary_ps_id) ||
          nextScope.candidates.find((c) => c.ps_id === nextScope.active_ps_id);
        const rev = primary?.revisions.find((r) => r.version === primary.active_version);
        if (primary) {
          updated.molecule_name = primary.fields.api_or_extract || updated.molecule_name;
          updated.m1 = {
            problemStatement: primary.fields.problem_text,
            targetDisease: primary.fields.target_indication,
            dosageForm: primary.fields.dosage_form_carrier,
            noveltyClaim: primary.fields.novelty_claim,
            referenceNotes: Object.entries(primary.fields.cqa_targets)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | '),
            uploadedRefNames: primary.fields.attached_refs.map((r) => r.name),
            noveltyScore: rev?.scores.novelty_index ?? 0,
            feasibilityScore: rev?.scores.feasibility_index ?? 0,
            framingFlags: rev?.web_map.absent_loops.length
              ? rev.web_map.absent_loops.slice(0, 3)
              : ['All core evidence loops linked in retrieved corpus'],
          };
        }
      }
      return updated;
    });
  };

  const updateActiveFields = (patch: Partial<CandidateFields>) => {
    const nextCandidates = scope.candidates.map((c) =>
      c.ps_id === activeCandidate.ps_id
        ? { ...c, fields: { ...c.fields, ...patch } }
        : c
    );
    commitScope({ ...scope, candidates: nextCandidates });
  };

  const updateCqa = (key: keyof CandidateFields['cqa_targets'], val: string) => {
    updateActiveFields({
      cqa_targets: { ...activeCandidate.fields.cqa_targets, [key]: val },
    });
  };

  const handleValidate = async (forceRefresh = false) => {
    setValidating(true);
    setSelectedEdge(null);
    setStatusBanner(null);
    try {
      const result = await runScopeValidation(
        manualId,
        ledger.experiment_id,
        activeCandidate.ps_id,
        activeCandidate.fields,
        activeRevision,
        forceRefresh
      );
      const nextVersion = activeCandidate.revisions.length
        ? Math.max(...activeCandidate.revisions.map((r) => r.version)) + 1
        : 1;
      const diffSummary = activeRevision
        ? `v${activeRevision.version} -> v${nextVersion}: ΔN ${result.scores.deltas_from_prev.novelty_delta >= 0 ? '+' : ''}${result.scores.deltas_from_prev.novelty_delta}, ΔF ${result.scores.deltas_from_prev.feasibility_delta >= 0 ? '+' : ''}${result.scores.deltas_from_prev.feasibility_delta}, +${result.scores.deltas_from_prev.new_papers_count} papers`
        : `Initial v1 validation (${result.papers.length} papers, ${result.cache_status})`;

      const newRev: ScopeRevision = {
        ...result,
        version: nextVersion,
        diff_summary: diffSummary,
        fields_snapshot: JSON.parse(JSON.stringify(activeCandidate.fields)),
        confidence_score: result.scores.confidence_score,
      };

      const nextCandidates: CandidateProblemStatement[] = scope.candidates.map((c) =>
        c.ps_id === activeCandidate.ps_id
          ? {
              ...c,
              active_version: nextVersion,
              status: (c.status === 'locked_primary' ? 'locked_primary' : 'validated') as CandidateProblemStatement['status'],
              revisions: [...c.revisions, newRev],
            }
          : c
      );
      commitScope({ ...scope, candidates: nextCandidates });
      setStatusBanner(`Saved snapshot ${activeCandidate.ps_id} v${nextVersion} (${result.cache_status})`);
    } finally {
      setValidating(false);
    }
  };

  const handleCreateCandidate = (cloneCurrent = false) => {
    const maxNum = scope.candidates.reduce((max, c) => {
      const m = c.ps_id.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const newId = `PS-${maxNum + 1}`;
    const baseFields: CandidateFields = cloneCurrent
      ? JSON.parse(JSON.stringify(activeCandidate.fields))
      : {
          target_indication: '',
          api_or_extract: '',
          dosage_form_carrier: '',
          problem_text: '',
          novelty_claim: '',
          cqa_targets: {
            particle_size_nm: '',
            entrapment_efficiency_pct: '',
            release_window: '',
            assay_endpoint: '',
          },
          attached_refs: [],
        };
    const nextCand: CandidateProblemStatement = {
      ps_id: newId,
      active_version: 1,
      status: 'draft',
      fields: baseFields,
      revisions: [],
    };
    commitScope({
      ...scope,
      active_ps_id: newId,
      candidates: [...scope.candidates, nextCand],
    });
    setSelectedEdge(null);
    setDiffRevVersion(null);
    setStatusBanner(`Created ${newId}${cloneCurrent ? ` (cloned from ${activeCandidate.ps_id})` : ''}`);
  };

  const handleDeleteCandidate = (psId: string) => {
    if (scope.candidates.length <= 1) return;
    const remaining = scope.candidates.filter((c) => c.ps_id !== psId);
    const nextActive = activeCandidate.ps_id === psId ? remaining[0].ps_id : activeCandidate.ps_id;
    commitScope({
      ...scope,
      active_ps_id: nextActive,
      locked_primary_ps_id:
        scope.locked_primary_ps_id === psId ? undefined : scope.locked_primary_ps_id,
      candidates: remaining,
    });
    setSelectedEdge(null);
    setDiffRevVersion(null);
    setStatusBanner(`Deleted candidate ${psId}`);
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = SCOPE_SEED_PRESETS.find((p) => p.preset_id === presetId);
    if (!preset) return;
    updateActiveFields(JSON.parse(JSON.stringify(preset.fields)));
    setStatusBanner(`Loaded benchmark preset "${preset.label}" into ${activeCandidate.ps_id}`);
  };

  const handleRestoreRevision = (rev: ScopeRevision) => {
    const nextCandidates = scope.candidates.map((c) =>
      c.ps_id === activeCandidate.ps_id
        ? {
            ...c,
            active_version: rev.version,
            fields: JSON.parse(JSON.stringify(rev.fields_snapshot)),
          }
        : c
    );
    commitScope({ ...scope, candidates: nextCandidates });
    setStatusBanner(`Restored ${activeCandidate.ps_id} v${rev.version} snapshot`);
  };

  const handleLockPrimary = async () => {
    const nextScope: Module1ScopeLedger = {
      ...scope,
      locked_primary_ps_id: activeCandidate.ps_id,
      locked_at: new Date().toISOString(),
      candidates: scope.candidates.map((c) => ({
        ...c,
        status:
          c.ps_id === activeCandidate.ps_id
            ? 'locked_primary'
            : c.status === 'locked_primary'
            ? 'validated'
            : c.status,
      })),
    };
    commitScope(nextScope, true);
    try {
      await fetch(`/api/scope/ledger/${encodeURIComponent(ledger.experiment_id)}/lock-primary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manual_id: manualId,
          ps_id: activeCandidate.ps_id,
          version: activeCandidate.active_version,
          fields: activeCandidate.fields,
          scores: activeRevision?.scores || {},
          summary_conclusion: activeRevision?.summary_conclusion || '',
          scholar_url: activeRevision?.scholar_url || fallbackLinks.scholar_url,
        }),
      });
    } catch {
      // Local ledger lock already persisted
    }
    setStatusBanner(
      `Locked ${activeCandidate.ps_id} v${activeCandidate.active_version} as Primary for Modules 2–19 & Academic PDF.`
    );
  };

  const filteredPapers = useMemo(() => {
    const papers = activeRevision?.papers || [];
    if (!selectedEdge) return papers;
    if (selectedEdge.evidence_pmids_dois.length === 0) return [];
    const set = new Set(selectedEdge.evidence_pmids_dois);
    return papers.filter(
      (p) => set.has(p.doi || '') || set.has(p.pmid || '') || set.has(p.paper_id)
    );
  }, [activeRevision, selectedEdge]);

  const diffTarget = useMemo(() => {
    if (diffRevVersion == null) return null;
    return activeCandidate.revisions.find((r) => r.version === diffRevVersion) || null;
  }, [activeCandidate.revisions, diffRevVersion]);

  const copyScholarQuery = () => {
    const q = activeRevision?.scholar_query || fallbackLinks.scholar_query;
    navigator.clipboard?.writeText(q).catch(() => {});
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 1800);
  };

  const handleUpdatePaperReview = (paperId: string, patch: PaperReviewEntry) => {
    if (!activeRevision) return;
    const prevReviews = activeRevision.paper_reviews || {};
    const curr = prevReviews[paperId] || {};
    const nextEntry: PaperReviewEntry = {
      ...curr,
      ...patch,
      decision:
        patch.decision !== undefined && patch.decision === curr.decision ? undefined : (patch.decision ?? curr.decision),
      stance:
        patch.stance !== undefined && patch.stance === curr.stance ? undefined : (patch.stance ?? curr.stance),
    };
    const nextReviews = { ...prevReviews, [paperId]: nextEntry };
    const nextCandidates = scope.candidates.map((c) => {
      if (c.ps_id !== activeCandidate.ps_id) return c;
      return {
        ...c,
        revisions: c.revisions.map((r) =>
          r.version === activeRevision.version ? { ...r, paper_reviews: nextReviews } : r
        ),
      };
    });
    commitScope({ ...scope, candidates: nextCandidates }, scope.locked_primary_ps_id === activeCandidate.ps_id);
  };

  const healthPills = activeRevision?.source_health || [
    { source: 'PubMed', status: 'fallback' as const, count: 0 },
    { source: 'OpenAlex', status: 'fallback' as const, count: 0 },
    { source: 'Crossref', status: 'fallback' as const, count: 0 },
  ];

  return (
    <div className="space-y-5 text-slate-100">
      {/* 1. Top Context Strip */}
      <div className="rounded-2xl bg-[#070B14]/88 border border-white/10 p-3.5 sm:p-4 space-y-3 shadow-[0_10px_28px_rgba(0,0,0,0.3)]">
        {/* Row 1: Labeled Hierarchy Breadcrumb + Primary Lock Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <div className="flex flex-col">
              <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 leading-none mb-1">
                Manual
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 font-mono text-[11px] font-semibold text-slate-200 leading-none">
                {manualId}
              </span>
            </div>

            <span className="text-slate-600 text-xs select-none mt-3">›</span>

            <div className="flex flex-col">
              <span className="text-[9px] font-mono uppercase tracking-wider text-amber-500/80 leading-none mb-1">
                Experiment
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-400/35 font-mono text-[11px] font-semibold text-amber-300 leading-none">
                {ledger.experiment_id}
              </span>
            </div>

            <span className="text-slate-600 text-xs select-none mt-3">›</span>

            <div className="flex flex-col">
              <span className="text-[9px] font-mono uppercase tracking-wider text-sky-400/80 leading-none mb-1">
                Active Candidate
              </span>
              <div className="flex items-center gap-1.5">
                {(() => {
                  const col = getPsColor(activeCandidate.ps_id);
                  return (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold leading-none border"
                      style={{
                        backgroundColor: col.bg,
                        borderColor: col.border,
                        color: col.text,
                        boxShadow: col.glow,
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: col.solid }}
                      />
                      {activeCandidate.ps_id} · v{activeCandidate.active_version}
                    </span>
                  );
                })()}
                {scope.locked_primary_ps_id === activeCandidate.ps_id && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-semibold text-emerald-300 leading-none">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={handleLockPrimary}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition shrink-0 ${
              scope.locked_primary_ps_id === activeCandidate.ps_id
                ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.28)] hover:from-[#f97316] hover:to-[#fbbf24]'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {scope.locked_primary_ps_id === activeCandidate.ps_id
              ? 'Primary Locked for Modules 2–19'
              : 'Lock as Primary for Modules 2–19'}
          </button>
        </div>

        {/* Row 2: Clean Evidence Source Status Rail */}
        <div className="border-t border-white/[0.07] pt-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mr-0.5">
              Sources
            </span>
            {healthPills.map((h) => {
              const isLive = h.status === 'live';
              return (
                <span
                  key={h.source}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/[0.03] border border-white/10 text-slate-300"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isLive
                        ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
                        : 'bg-amber-400'
                    }`}
                  />
                  <span className="text-slate-200">{h.source}</span>
                  <span className={isLive ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                    {isLive ? h.count : 'fallback'}
                  </span>
                </span>
              );
            })}
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/[0.04] border border-white/10 text-slate-300">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                activeRevision?.cache_status === 'live'
                  ? 'bg-emerald-400'
                  : activeRevision?.cache_status === 'cache_hit'
                  ? 'bg-sky-400'
                  : 'bg-slate-400'
              }`}
            />
            {activeRevision?.cache_status === 'cache_hit'
              ? 'Cache Hit'
              : activeRevision?.cache_status === 'live'
              ? 'Live Check'
              : 'Ready / Offline'}
          </span>
        </div>
      </div>

      {/* 1b. Guided 4-Step Module 1 Interactive Mini-Workflow */}
      {(() => {
        const hasFrame = Boolean(
          activeCandidate.fields.target_indication.trim() &&
            activeCandidate.fields.api_or_extract.trim() &&
            activeCandidate.fields.dosage_form_carrier.trim()
        );
        const hasValidated = Boolean(activeRevision);
        const validatedCount = scope.candidates.filter((c) => c.revisions.length > 0).length;
        const hasCompared = validatedCount >= 2;
        const hasLocked = Boolean(scope.locked_primary_ps_id);
        const closedLoops = activeRevision
          ? activeRevision.web_map.edges.filter((e) => e.loop_state === 'present').length
          : 0;
        const totalLoops = activeRevision ? activeRevision.web_map.edges.length : 6;
        const activeComp = activeRevision
          ? (
              0.45 * activeRevision.scores.novelty_index +
              0.4 * activeRevision.scores.feasibility_index +
              0.15 * activeRevision.scores.confidence_score
            ).toFixed(1)
          : null;

        const steps = [
          {
            num: 1,
            title: 'Frame Scope',
            desc: hasFrame ? 'Core inputs ready' : 'Enter API, carrier & disease',
            done: hasFrame,
            active: !hasFrame,
            onClick: () => document.getElementById('m1-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          },
          {
            num: 2,
            title: 'Validate & Inspect',
            desc: hasValidated ? `${activeRevision!.papers.length} papers scored` : 'Run 3-API check',
            done: hasValidated,
            active: hasFrame && !hasValidated,
            onClick: () => document.getElementById('m1-inspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          },
          {
            num: 3,
            title: 'Compare & Rank',
            desc: `${validatedCount} validated candidate(s)`,
            done: hasCompared,
            active: hasValidated && !hasCompared,
            onClick: () => document.getElementById('ps-comparison-stack')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          },
          {
            num: 4,
            title: 'Lock & Handoff',
            desc: hasLocked ? `Locked: ${scope.locked_primary_ps_id}` : 'Push to Modules 2–19',
            done: hasLocked,
            active: hasValidated && !hasLocked,
            onClick: () => document.getElementById('m1-decision-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          },
        ];

        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {steps.map((st) => (
                <button
                  key={st.num}
                  type="button"
                  onClick={st.onClick}
                  className={`text-left rounded-xl px-3 py-2 border transition flex items-center gap-2.5 ${
                    st.done
                      ? 'bg-emerald-500/10 border-emerald-400/35 hover:border-emerald-400/60'
                      : st.active
                      ? 'bg-amber-500/12 border-amber-400/45 shadow-[0_0_16px_rgba(245,158,11,0.12)]'
                      : 'bg-[#0D1424]/70 border-white/10 hover:border-white/25'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11px] font-mono font-bold ${
                      st.done
                        ? 'bg-emerald-500 text-slate-950'
                        : st.active
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {st.done ? '✓' : st.num}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{st.title}</div>
                    <div className="text-[10px] text-slate-400 truncate">{st.desc}</div>
                  </div>
                </button>
              ))}
            </div>

            {activeRevision && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('scores');
                    document.getElementById('m1-inspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-left rounded-xl bg-[#0D1424]/75 border border-white/10 hover:border-amber-400/40 px-3 py-2.5 transition"
                >
                  <div className="text-[10px] font-mono uppercase text-slate-400">Active Composite</div>
                  <div className="text-lg font-display font-extrabold text-amber-400">
                    {activeComp}
                    <span className="text-[11px] font-mono text-slate-400 font-normal"> /100</span>
                  </div>
                  <div className="text-[10px] text-slate-400">Click to inspect gauges</div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('ps-comparison-stack')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="text-left rounded-xl bg-[#0D1424]/75 border border-white/10 hover:border-emerald-400/40 px-3 py-2.5 transition"
                >
                  <div className="text-[10px] font-mono uppercase text-slate-400">Best Probable</div>
                  <div className="text-lg font-display font-extrabold text-emerald-400 truncate">
                    {bestProbable?.ps_id || activeCandidate.ps_id}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {bestProbable?.composite_score || activeComp}/100 · {scope.candidates.length} option(s)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('webmap');
                    document.getElementById('m1-inspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-left rounded-xl bg-[#0D1424]/75 border border-white/10 hover:border-sky-400/40 px-3 py-2.5 transition"
                >
                  <div className="text-[10px] font-mono uppercase text-slate-400">Evidence Loops</div>
                  <div className="text-lg font-display font-extrabold text-sky-400">
                    {closedLoops}
                    <span className="text-[11px] font-mono text-slate-400 font-normal"> / {totalLoops} strong</span>
                  </div>
                  <div className="text-[10px] text-rose-300">
                    {activeRevision.web_map.absent_loops.length} absent gap(s)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('scores');
                    document.getElementById('m1-inspector')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="text-left rounded-xl bg-[#0D1424]/75 border border-white/10 hover:border-amber-400/40 px-3 py-2.5 transition"
                >
                  <div className="text-[10px] font-mono uppercase text-slate-400">10Y Research Trend</div>
                  <div className="text-sm font-display font-extrabold text-white leading-tight mt-0.5 truncate">
                    {activeRevision.year_trend?.trend_label || 'Pending'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {activeRevision.year_trend
                      ? `${activeRevision.year_trend.growth_ratio}x · ${activeRevision.year_trend.source}`
                      : 'Re-validate to fetch'}
                  </div>
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {statusBanner && (
        <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* 2. Candidate Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {scope.candidates.map((c, idx) => {
            const isAct = c.ps_id === activeCandidate.ps_id;
            const isBest = bestProbable?.ps_id === c.ps_id && bestProbable.composite_score > 0;
            const col = getPsColor(c.ps_id, idx);
            return (
              <button
                key={c.ps_id}
                onClick={() => {
                  commitScope({ ...scope, active_ps_id: c.ps_id });
                  setSelectedEdge(null);
                  setDiffRevVersion(null);
                }}
                style={{
                  backgroundColor: isAct ? col.bgStrong : col.bg,
                  borderColor: isAct ? col.borderActive : col.border,
                  color: col.text,
                  boxShadow: isAct ? col.glow : undefined,
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border inline-flex items-center gap-1.5 transition hover:brightness-110 ${
                  isAct ? 'font-bold' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: col.solid }}
                />
                <span>{c.ps_id}</span>
                <span className="text-[10px] opacity-75">v{c.active_version}</span>
                {isBest && <Sparkles className="w-3 h-3 text-amber-300" />}
              </button>
            );
          })}
          <button
            onClick={() => handleCreateCandidate(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-white/25 text-xs text-slate-300 hover:border-amber-400/50 hover:text-amber-200 transition"
          >
            <Plus className="w-3.5 h-3.5" /> Create Problem Statement
          </button>
          <button
            onClick={() => handleCreateCandidate(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300 hover:bg-white/10 transition"
          >
            <Copy className="w-3.5 h-3.5" /> Clone &amp; Edit
          </button>
          {scope.candidates.length > 1 && (
            <button
              onClick={() => handleDeleteCandidate(activeCandidate.ps_id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs hover:bg-rose-500/20 transition"
              title={`Delete ${activeCandidate.ps_id}`}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleLoadPreset(e.target.value);
              e.target.value = '';
            }}
            className="px-2.5 py-1.5 rounded-lg text-xs border"
          >
            <option value="">Load Pharmacy Benchmark Preset...</option>
            {SCOPE_SEED_PRESETS.map((p) => (
              <option key={p.preset_id} value={p.preset_id}>
                {p.label}
              </option>
            ))}
          </select>
          <a
            href="#ps-comparison-stack"
            className="px-3 py-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 text-sky-300 text-xs font-semibold hover:bg-sky-500/20 transition"
          >
            Compare All ({scope.candidates.length})
          </a>
        </div>
      </div>

      {/* 3. Main 2-Column Workbench */}
      <div id="m1-editor" className="grid grid-cols-1 lg:grid-cols-12 gap-5 scroll-mt-20">
        {/* Left: Primary Structured Editor */}
        <div className="lg:col-span-6 rounded-2xl bg-[#0D1424]/85 border border-white/10 p-4 space-y-3.5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <h3 className="text-sm font-bold text-white">Structured Scope Editor</h3>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/5 text-slate-400">
              Status: {activeCandidate.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Target Disease / Indication
              </label>
              <input
                className="w-full px-3 py-2 rounded-lg text-xs border"
                value={activeCandidate.fields.target_indication}
                onChange={(e) => updateActiveFields({ target_indication: e.target.value })}
                placeholder="e.g., Inflammatory Bowel Disease"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                API / Botanical / Excipient
              </label>
              <input
                className="w-full px-3 py-2 rounded-lg text-xs border"
                value={activeCandidate.fields.api_or_extract}
                onChange={(e) => updateActiveFields({ api_or_extract: e.target.value })}
                placeholder="e.g., Curcumin"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Dosage Form / Carrier
            </label>
            <input
              className="w-full px-3 py-2 rounded-lg text-xs border"
              value={activeCandidate.fields.dosage_form_carrier}
              onChange={(e) => updateActiveFields({ dosage_form_carrier: e.target.value })}
              placeholder="e.g., Solid Lipid Nanoparticles (Compritol 888 ATO)"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Problem Statement
            </label>
            <textarea
              rows={3}
              className="w-full px-3 py-2 rounded-lg text-xs border"
              value={activeCandidate.fields.problem_text}
              onChange={(e) => updateActiveFields({ problem_text: e.target.value })}
              placeholder="Describe the biopharmaceutical gap, solubility/stability barrier, and formulation goal..."
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Novelty Claim
            </label>
            <textarea
              rows={2}
              className="w-full px-3 py-2 rounded-lg text-xs border"
              value={activeCandidate.fields.novelty_claim}
              onChange={(e) => updateActiveFields({ novelty_claim: e.target.value })}
              placeholder="Specify quantitative differentiation (e.g., Box-Behnken ratio, <160 nm, >85% EE)..."
            />
          </div>

          {/* CQA Targets */}
          <div>
            <div className="text-[11px] font-semibold text-amber-300 mb-1.5">
              CQA Targets (ICH Q8/QbD)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                className="px-2.5 py-1.5 rounded-lg text-xs border"
                placeholder="Particle size (nm)"
                value={activeCandidate.fields.cqa_targets.particle_size_nm}
                onChange={(e) => updateCqa('particle_size_nm', e.target.value)}
              />
              <input
                className="px-2.5 py-1.5 rounded-lg text-xs border"
                placeholder="Entrapment Efficiency (EE%)"
                value={activeCandidate.fields.cqa_targets.entrapment_efficiency_pct}
                onChange={(e) => updateCqa('entrapment_efficiency_pct', e.target.value)}
              />
              <input
                className="px-2.5 py-1.5 rounded-lg text-xs border"
                placeholder="Release window (e.g. 12h pH 6.8)"
                value={activeCandidate.fields.cqa_targets.release_window}
                onChange={(e) => updateCqa('release_window', e.target.value)}
              />
              <input
                className="px-2.5 py-1.5 rounded-lg text-xs border"
                placeholder="Assay / endpoint (e.g. HPLC + f2)"
                value={activeCandidate.fields.cqa_targets.assay_endpoint}
                onChange={(e) => updateCqa('assay_endpoint', e.target.value)}
              />
            </div>
          </div>

          {/* Attach Reference PDF/TXT/DOI */}
          <div className="rounded-xl bg-[#070B14]/70 border border-white/10 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 cursor-pointer">
                {parsingRef ? (
                  <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                )}
                {parsingRef ? 'Extracting...' : 'Attach PDF/TXT'}
                <input
                  type="file"
                  accept=".pdf,.txt,.csv,.md"
                  className="hidden"
                  disabled={parsingRef}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setParsingRef(true);
                    try {
                      const extracted = await extractReferenceFromFile(f);
                      updateActiveFields({
                        attached_refs: [...activeCandidate.fields.attached_refs, extracted],
                      });
                      setStatusBanner(
                        `Extracted ${extracted.extracted_keywords?.length || 0} keywords from ${f.name}${
                          extracted.doi ? ` (DOI detected: ${extracted.doi})` : ''
                        }. Re-validate to inject into Loop Web Map.`
                      );
                    } finally {
                      setParsingRef(false);
                    }
                  }}
                />
              </label>
              <input
                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg text-xs font-mono border"
                placeholder="Add DOI (e.g. 10.1016/...)"
                value={doiInput}
                onChange={(e) => setDoiInput(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && doiInput.trim() && !parsingRef) {
                    e.preventDefault();
                    const raw = doiInput.trim();
                    setDoiInput('');
                    setParsingRef(true);
                    try {
                      const ref = await lookupDoiMetadata(raw);
                      updateActiveFields({
                        attached_refs: [...activeCandidate.fields.attached_refs, ref],
                      });
                      setStatusBanner(
                        ref.verified
                          ? `Verified DOI via Crossref: "${ref.title || ref.doi}" (${ref.year || 'n/a'}).`
                          : `Added DOI ${ref.doi} (offline fallback).`
                      );
                    } finally {
                      setParsingRef(false);
                    }
                  }
                }}
              />
              <button
                type="button"
                disabled={parsingRef || !doiInput.trim()}
                onClick={async () => {
                  const raw = doiInput.trim();
                  if (!raw) return;
                  setDoiInput('');
                  setParsingRef(true);
                  try {
                    const ref = await lookupDoiMetadata(raw);
                    updateActiveFields({
                      attached_refs: [...activeCandidate.fields.attached_refs, ref],
                    });
                    setStatusBanner(
                      ref.verified
                        ? `Verified DOI via Crossref: "${ref.title || ref.doi}" (${ref.year || 'n/a'}).`
                        : `Added DOI ${ref.doi} (offline fallback).`
                    );
                  } finally {
                    setParsingRef(false);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/15 disabled:opacity-50"
              >
                {parsingRef ? 'Looking up...' : 'Lookup DOI'}
              </button>
            </div>
            {activeCandidate.fields.attached_refs.length > 0 && (
              <div className="space-y-1.5">
                {activeCandidate.fields.attached_refs.map((r, i) => (
                  <div
                    key={`${r.name}-${i}`}
                    className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-300 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-slate-100 truncate max-w-[260px]">
                          {r.title || r.name}
                        </span>
                        {r.verified && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono text-[9px]">
                            VERIFIED
                          </span>
                        )}
                        {r.year && (
                          <span className="font-mono text-amber-300/90">{r.year}</span>
                        )}
                        {r.citation_count !== undefined && r.citation_count > 0 && (
                          <span className="font-mono text-sky-300">{r.citation_count} cites</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="text-slate-500 hover:text-rose-400 shrink-0 px-1"
                        onClick={() =>
                          updateActiveFields({
                            attached_refs: activeCandidate.fields.attached_refs.filter((_, idx) => idx !== i),
                          })
                        }
                        title="Remove reference"
                      >
                        ×
                      </button>
                    </div>
                    {r.extracted_keywords && r.extracted_keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {r.extracted_keywords.slice(0, 6).map((kw) => (
                          <span
                            key={kw}
                            className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-400/20 text-amber-200/90 font-mono text-[9px]"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Primary Validate Action */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              disabled={validating}
              onClick={() => handleValidate(false)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-slate-950 text-xs font-bold shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:from-[#f97316] hover:to-[#fbbf24] disabled:opacity-60 transition"
            >
              {validating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Retrieving &amp; Scoring...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Validate Scope &amp; Novelty
                </>
              )}
            </button>
            <button
              disabled={validating}
              onClick={() => handleValidate(true)}
              className="px-3 py-2.5 rounded-xl border border-white/15 bg-white/5 text-xs text-slate-200 hover:bg-white/10 transition"
              title="Bypass TTL cache and refresh live sources"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Collapsible Formula & Scoring Rules */}
          <div className="rounded-xl border border-white/10 bg-[#070B14]/60">
            <button
              type="button"
              onClick={() => setShowFormula((s) => !s)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-amber-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Show Evaluation Guide (ICH Q8/QbD)
              </span>
              {showFormula ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showFormula && (
              <div className="px-3 pb-3 text-[11px] text-slate-300 space-y-1.5 border-t border-white/10 pt-2">
                <div><strong className="text-amber-300">Novelty:</strong> Evaluates how differentiated your API–carrier–indication combination is against published literature and recent activity.</div>
                <div><strong className="text-sky-300">Feasibility:</strong> Reflects assay readiness, excipient precedent, scale-up complexity, and clarity of your ICH Q8 CQA targets.</div>
                <div><strong className="text-emerald-300">Evidence Confidence:</strong> Indicates how strongly the retrieved evidence covers your proposed scope.</div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Intelligence Inspector (Tabbed) */}
        <div id="m1-inspector" className="lg:col-span-6 rounded-2xl bg-[#0D1424]/85 border border-white/10 p-4 flex flex-col gap-3.5 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#070B14]/80 border border-white/10">
              {[
                { id: 'summary' as const, label: 'Summary & Evidence' },
                { id: 'webmap' as const, label: 'Loop Web Map' },
                { id: 'scores' as const, label: 'Score Breakdown' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setInspectorTab(t.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    inspectorTab === t.id
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {activeRevision && (
              <span className="text-[10px] font-mono text-slate-400">
                {activeRevision.retrieval_snapshot_id}
              </span>
            )}
          </div>

          {!activeRevision ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-14 space-y-2">
              <Network className="w-8 h-8 text-amber-400/70" />
              <div className="text-sm font-semibold text-white">No validation snapshot yet</div>
              <p className="text-xs text-slate-400 max-w-xs">
                Enter your formulation problem details (or pick a benchmark preset) and click{' '}
                <strong className="text-amber-300">Validate Scope &amp; Novelty</strong>.
              </p>
            </div>
          ) : inspectorTab === 'summary' ? (
            <div className="space-y-3 overflow-y-auto max-h-[540px] pr-1">
              {(activeRevision.scores.coverage_tier === 'Sparse' ||
                activeRevision.scores.coverage_tier === 'Fallback') && (
                <div className="rounded-lg bg-amber-500/12 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    <strong>{activeRevision.scores.coverage_tier} Coverage Notice:</strong> Live corpus coverage is limited in this session. Verify citations directly using the PubMed and Google Scholar links below.
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-[#070B14]/80 border border-white/10 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                    Deterministic + Grounded Summary
                  </span>
                  {activeRevision.year_trend && (
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono border ${
                      activeRevision.year_trend.trend_label === 'Emerging'
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                        : activeRevision.year_trend.trend_label === 'Peaking / Saturated'
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                        : activeRevision.year_trend.trend_label === 'Declining / Niche'
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                        : 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                    }`}>
                      10Y Trend: {activeRevision.year_trend.trend_label} ({activeRevision.year_trend.source})
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {activeRevision.summary_conclusion}
                </p>
                {(activeRevision.expanded_synonyms || activeRevision.web_map.expanded_synonyms || []).length > 0 && (
                  <div className="text-[10px] text-slate-400 font-mono">
                    MeSH Expanded:{' '}
                    <span className="text-sky-300">
                      {(activeRevision.expanded_synonyms || activeRevision.web_map.expanded_synonyms || [])
                        .slice(0, 6)
                        .join(', ')}
                    </span>
                  </div>
                )}
              </div>

              {selectedEdge && (
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/35 text-[11px] text-sky-200">
                  <span>Filtering citations for loop: <strong>{selectedEdge.label}</strong></span>
                  <button
                    onClick={() => setSelectedEdge(null)}
                    className="underline hover:text-white"
                  >
                    Clear filter
                  </button>
                </div>
              )}

              {(() => {
                const pubHealth = (activeRevision.source_health || []).find((h) => h.source === 'PubMed');
                if (!pubHealth?.relaxed_query) return null;
                return (
                  <div className="rounded-lg bg-sky-500/10 border border-sky-400/25 px-2.5 py-1.5 text-[10px] text-sky-200 font-mono">
                    Smart PubMed Relaxation: exact 3-term query returned 0; auto-broadened to &ldquo;{pubHealth.relaxed_query}&rdquo; ({pubHealth.count} shown).
                  </div>
                );
              })()}

              {(() => {
                const reviews = activeRevision.paper_reviews || {};
                const allPapers = activeRevision.papers || [];
                const incCount = allPapers.filter((p) => reviews[p.paper_id]?.decision === 'include').length;
                const excCount = allPapers.filter((p) => reviews[p.paper_id]?.decision === 'exclude').length;
                const unscreened = allPapers.length - incCount - excCount;
                const supCount = allPapers.filter((p) => reviews[p.paper_id]?.stance === 'supports').length;
                const gapCount = allPapers.filter((p) => reviews[p.paper_id]?.stance === 'gap').length;
                const conCount = allPapers.filter((p) => reviews[p.paper_id]?.stance === 'contradicts').length;
                return (
                  <div className="rounded-xl bg-[#070B14]/80 border border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-400 uppercase tracking-wider">PRISMA</span>
                      <span className="text-slate-200">ID: <strong>{allPapers.length}</strong></span>
                      <span className="text-emerald-300">Inc: <strong>{incCount}</strong></span>
                      <span className="text-rose-300">Exc: <strong>{excCount}</strong></span>
                      <span className="text-slate-400">Left: <strong>{unscreened}</strong></span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-emerald-300/90">Sup {supCount}</span>
                      <span className="text-amber-300/90">Gap {gapCount}</span>
                      <span className="text-rose-300/90">Con {conCount}</span>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Retrieved Papers ({filteredPapers.length})
                </div>
                {filteredPapers.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No supporting papers matched this specific loop edge.</p>
                ) : (
                  filteredPapers.map((p) => {
                    const rev = (activeRevision.paper_reviews || {})[p.paper_id] || {};
                    return (
                      <div
                        key={p.paper_id}
                        className={`rounded-xl bg-[#070B14]/70 border p-3 space-y-1.5 transition ${
                          rev.decision === 'include'
                            ? 'border-emerald-400/40'
                            : rev.decision === 'exclude'
                            ? 'border-rose-500/30 opacity-65'
                            : 'border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className={`text-xs font-semibold leading-snug ${rev.decision === 'exclude' ? 'line-through text-slate-400' : 'text-white'}`}>
                            {p.title}
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-white/5 font-mono text-[10px] text-amber-300 shrink-0">
                            {p.year || 'n/a'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>{p.venue}</span>
                          <span className="font-mono">{p.source}</span>
                          {p.citation_count > 0 && (
                            <span className="font-mono text-sky-300">{p.citation_count} cites</span>
                          )}
                          {p.pmid && <span className="font-mono">PMID:{p.pmid}</span>}
                          {p.doi && <span className="font-mono truncate max-w-[180px]">DOI:{p.doi}</span>}
                        </div>

                        {/* PRISMA Screening & Stance Tags */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleUpdatePaperReview(p.paper_id, { decision: 'include' })}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border transition ${
                                rev.decision === 'include'
                                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 font-bold'
                                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-emerald-300'
                              }`}
                            >
                              Include
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdatePaperReview(p.paper_id, { decision: 'exclude' })}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono border transition ${
                                rev.decision === 'exclude'
                                  ? 'bg-rose-500/25 border-rose-400/60 text-rose-200 font-bold'
                                  : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-rose-300'
                              }`}
                            >
                              Exclude
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            {([
                              { id: 'supports' as const, label: 'Supports', active: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' },
                              { id: 'gap' as const, label: 'Gap', active: 'bg-amber-500/20 border-amber-400/50 text-amber-200' },
                              { id: 'contradicts' as const, label: 'Contradicts', active: 'bg-rose-500/20 border-rose-400/50 text-rose-200' },
                            ]).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleUpdatePaperReview(p.paper_id, { stance: st.id })}
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition ${
                                  rev.stance === st.id
                                    ? `${st.active} font-bold`
                                    : 'bg-white/[0.02] border-white/10 text-slate-500 hover:text-slate-200'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 pt-0.5">
                          <a
                            href={p.pubmed_url || `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(p.title)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:underline"
                          >
                            Verify on PubMed <ArrowUpRight className="w-3 h-3" />
                          </a>
                          <a
                            href={p.scholar_url || `https://scholar.google.com/scholar?q=${encodeURIComponent(p.title)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:underline"
                          >
                            Verify on Google Scholar <ArrowUpRight className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : inspectorTab === 'webmap' ? (
            <div className="space-y-3">
              <div className="text-[11px] text-slate-400">
                Click any loop edge to filter supporting citations. Dashed coral lines denote{' '}
                <strong className="text-rose-300">absent evidence loops</strong>.
              </div>
              <div className="rounded-xl bg-[#070B14]/90 border border-white/10 p-2 overflow-x-auto">
                <svg viewBox="0 0 500 330" className="w-full h-auto min-w-[420px]">
                  {activeRevision.web_map.edges.map((e) => {
                    const s = NODE_COORDS[e.source];
                    const t = NODE_COORDS[e.target];
                    if (!s || !t) return null;
                    const stroke =
                      e.loop_state === 'present'
                        ? '#10b981'
                        : e.loop_state === 'contested'
                        ? '#f59e0b'
                        : '#fb7185';
                    const dash = e.loop_state === 'absent' ? '6 5' : undefined;
                    const midX = (s.x + t.x) / 2;
                    const midY = (s.y + t.y) / 2 - 6;
                    return (
                      <g
                        key={e.id}
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedEdge(e);
                          setInspectorTab('summary');
                        }}
                      >
                        <line
                          x1={s.x}
                          y1={s.y}
                          x2={t.x}
                          y2={t.y}
                          stroke={stroke}
                          strokeWidth={selectedEdge?.id === e.id ? 3.5 : 2.2}
                          strokeDasharray={dash}
                        />
                        <rect
                          x={midX - 42}
                          y={midY - 9}
                          width={84}
                          height={15}
                          rx={4}
                          fill="#0D1424"
                          stroke={stroke}
                          strokeWidth={0.8}
                        />
                        <text
                          x={midX}
                          y={midY + 1.5}
                          textAnchor="middle"
                          fontSize={7.5}
                          fill="#f8fafc"
                          className="font-mono"
                        >
                          {e.loop_state.toUpperCase()} ({e.paper_count ?? e.evidence_pmids_dois.length})
                        </text>
                      </g>
                    );
                  })}

                  {activeRevision.web_map.nodes.map((n) => {
                    const pt = NODE_COORDS[n.id];
                    if (!pt) return null;
                    const border =
                      n.status === 'present'
                        ? '#10b981'
                        : n.status === 'sparse'
                        ? '#f59e0b'
                        : '#fb7185';
                    return (
                      <g key={n.id}>
                        <rect
                          x={pt.x - 74}
                          y={pt.y - 24}
                          width={148}
                          height={48}
                          rx={10}
                          fill="#0D1424"
                          stroke={border}
                          strokeWidth={1.6}
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 7}
                          textAnchor="middle"
                          fontSize={8}
                          fill="#fbbf24"
                          fontWeight="bold"
                          className="font-mono"
                        >
                          {n.category.toUpperCase()} · {n.paper_count}
                        </text>
                        <text
                          x={pt.x}
                          y={pt.y + 9}
                          textAnchor="middle"
                          fontSize={8.5}
                          fill="#f8fafc"
                        >
                          {n.label.slice(0, 24)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              {(activeRevision.expanded_synonyms || activeRevision.web_map.expanded_synonyms || []).length > 0 && (
                <div className="rounded-xl bg-[#070B14]/75 border border-sky-400/20 p-2.5 space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
                    Expanded MeSH / Synonym Terms Active in Loop Matching
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(activeRevision.expanded_synonyms || activeRevision.web_map.expanded_synonyms || []).map((term) => (
                      <span
                        key={term}
                        className="px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/25 text-[10px] font-mono text-sky-200"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {activeRevision.web_map.absent_loops.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-rose-300">
                    Detected Absent Loops ({activeRevision.web_map.absent_loops.length})
                  </div>
                  {activeRevision.web_map.absent_loops.map((gap, i) => (
                    <div
                      key={i}
                      className="text-[11px] text-rose-200/90 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5"
                    >
                      • {gap}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {(() => {
                const sc = activeRevision.scores;
                const nb = sc.novelty_breakdown;
                const fb = sc.feasibility_breakdown;
                const novelVerdict =
                  sc.novelty_index >= 78
                    ? 'High White Space'
                    : sc.novelty_index >= 58
                    ? 'Moderate Novelty'
                    : 'Saturated Topic';
                const feasVerdict =
                  sc.feasibility_index >= 75
                    ? 'Bench-Ready'
                    : sc.feasibility_index >= 55
                    ? 'Needs Tuning'
                    : 'High Risk';
                const confVerdict = `${sc.coverage_tier} Coverage`;
                const showGuardrail =
                  sc.novelty_index >= 80 &&
                  (activeCandidate.fields.problem_text.trim().length < 60 ||
                    activeRevision.web_map.absent_loops.length >= 3);

                return (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <RadialGauge
                        label="Novelty Index"
                        value={sc.novelty_index}
                        stroke="#f59e0b"
                        verdict={novelVerdict}
                        sub={<>{deltaBadge(sc.deltas_from_prev.novelty_delta)} vs prev</>}
                      />
                      <RadialGauge
                        label="Feasibility Index"
                        value={sc.feasibility_index}
                        stroke="#38bdf8"
                        verdict={feasVerdict}
                        sub={<>{deltaBadge(sc.deltas_from_prev.feasibility_delta)} vs prev</>}
                      />
                      <RadialGauge
                        label="Confidence"
                        value={sc.confidence_score}
                        stroke="#10b981"
                        verdict={confVerdict}
                        sub={<span>{activeRevision.papers.length} papers indexed</span>}
                      />
                    </div>

                    {showGuardrail && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        <span>
                          <strong>Interpretation Guardrail:</strong> High novelty ({sc.novelty_index}/100) reflects low exact co-occurrence in the retrieved corpus — tighten your problem statement (&gt;60 chars) and close{' '}
                          <strong>{activeRevision.web_map.absent_loops.length} absent loop(s)</strong> before defending this in a viva or synopsis.
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#070B14]/75 border border-white/10 p-3 space-y-3">
                        <div className="text-xs font-semibold text-amber-300">Novelty Drivers</div>
                        <ImpactBar
                          label="Exact Co-occurrence Penalty"
                          value={nb.exact_cooccurrence_penalty}
                          maxAbs={28}
                          note={
                            nb.exact_cooccurrence_penalty === 0
                              ? 'No retrieved paper matches all 3 terms together — strong white space.'
                              : 'Direct overlap found with existing literature; differentiate via CQA targets.'
                          }
                        />
                        <ImpactBar
                          label="Carrier–API Saturation"
                          value={nb.carrier_api_saturation}
                          maxAbs={20}
                          note={
                            nb.carrier_api_saturation <= -12
                              ? 'Carrier + API pair is heavily published; narrow indication or release kinetics.'
                              : 'Moderate/low carrier-API crowding in current corpus.'
                          }
                        />
                        <ImpactBar
                          label="Recency Factor (2023+)"
                          value={nb.recency_factor}
                          maxAbs={14}
                          note="Higher when active research was published recently (signals live interest)."
                        />
                        <ImpactBar
                          label="Claim Specificity Bonus"
                          value={nb.claim_specificity_bonus}
                          maxAbs={24}
                          note="Boosted by quantitative numbers (nm, %, h) and attached references."
                        />
                      </div>

                      <div className="rounded-xl bg-[#070B14]/75 border border-white/10 p-3 space-y-3">
                        <div className="text-xs font-semibold text-sky-300">Feasibility Drivers</div>
                        <ImpactBar
                          label="Assay Readiness"
                          value={fb.assay_readiness}
                          maxAbs={18}
                          note={
                            fb.assay_readiness >= 18
                              ? 'Validated analytical endpoint specified (HPLC, UV, dissolution, or docking).'
                              : 'Add an analytical assay endpoint (e.g., HPLC + f2) to raise readiness.'
                          }
                        />
                        <ImpactBar
                          label="Excipient Precedent"
                          value={fb.excipient_precedent}
                          maxAbs={20}
                          note="Scales with retrieved formulation literature supporting your carrier."
                        />
                        <ImpactBar
                          label="Scale-Up Risk Penalty"
                          value={fb.scale_risk_penalty}
                          maxAbs={10}
                          note={
                            fb.scale_risk_penalty <= -10
                              ? 'Complex nanocarrier detected (higher scale-up / sterility burden).'
                              : 'Standard bench-to-pilot manufacturing complexity.'
                          }
                        />
                        <ImpactBar
                          label="Regulatory CQA Clarity"
                          value={fb.regulatory_cqa_clarity}
                          maxAbs={18}
                          note="Reflects populated ICH Q8 CQAs (size, EE%, release window, assay)."
                        />
                      </div>
                    </div>
                  </>
                );
              })()}

              {activeRevision.year_trend && (() => {
                const yt = activeRevision.year_trend;
                const maxVal = Math.max(1, ...yt.points.map((p) => p.count));
                const chartW = 460;
                const chartH = 110;
                const padL = 24;
                const padR = 14;
                const padT = 16;
                const padB = 24;
                const plotW = chartW - padL - padR;
                const plotH = chartH - padT - padB;
                const step = plotW / Math.max(1, yt.points.length);
                const barW = Math.max(14, step * 0.56);
                const linePoints = yt.points
                  .map((p, idx) => {
                    const cx = padL + idx * step + step / 2;
                    const cy = padT + plotH - (p.count / maxVal) * plotH;
                    return `${cx.toFixed(1)},${cy.toFixed(1)}`;
                  })
                  .join(' ');
                const badgeCls =
                  yt.trend_label === 'Emerging'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : yt.trend_label === 'Peaking / Saturated'
                    ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                    : yt.trend_label === 'Declining / Niche'
                    ? 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                    : 'bg-sky-500/15 border-sky-400/35 text-sky-300';
                return (
                  <div className="rounded-xl bg-[#070B14]/80 border border-white/10 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-white">
                          10-Year Publication Velocity (2017–2026)
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          Peak {yt.peak_year} ({yt.peak_count}) · Total {yt.total_10y.toLocaleString()} · Growth {yt.growth_ratio}x · Source: {yt.source}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${badgeCls}`}>
                        {yt.trend_label}
                      </span>
                    </div>
                    <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                      <line
                        x1={padL}
                        y1={padT + plotH}
                        x2={chartW - padR}
                        y2={padT + plotH}
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth={1}
                      />
                      {yt.points.map((p, idx) => {
                        const h = (p.count / maxVal) * plotH;
                        const x = padL + idx * step + (step - barW) / 2;
                        const y = padT + plotH - h;
                        const isPeak = p.year === yt.peak_year && p.count > 0;
                        return (
                          <g key={p.year}>
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={Math.max(2, h)}
                              rx={3}
                              fill={isPeak ? '#f59e0b' : 'rgba(245,158,11,0.38)'}
                            />
                            {p.count > 0 && (
                              <text
                                x={x + barW / 2}
                                y={Math.max(9, y - 3)}
                                textAnchor="middle"
                                fontSize={7.5}
                                fill={isPeak ? '#fde68a' : '#cbd5e1'}
                                className="font-mono"
                              >
                                {p.count}
                              </text>
                            )}
                            <text
                              x={x + barW / 2}
                              y={chartH - 7}
                              textAnchor="middle"
                              fontSize={8}
                              fill="#94a3b8"
                              className="font-mono"
                            >
                              {String(p.year).slice(-2)}
                            </text>
                          </g>
                        );
                      })}
                      <polyline
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={1.6}
                        points={linePoints}
                        opacity={0.85}
                      />
                    </svg>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {/* 4. Below-the-Fold Revision & Comparison Stack */}
      <div id="ps-comparison-stack" className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 scroll-mt-20">
        {/* Revision & Delta Ledger */}
        <div className="lg:col-span-6 rounded-2xl bg-[#0D1424]/85 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
              <History className="w-4 h-4 text-amber-400" />
              Revision &amp; Delta Ledger
              {(() => {
                const col = getPsColor(activeCandidate.ps_id);
                return (
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[10px] border inline-flex items-center gap-1"
                    style={{
                      backgroundColor: col.bg,
                      borderColor: col.border,
                      color: col.text,
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: col.solid }} />
                    {activeCandidate.ps_id}
                  </span>
                );
              })()}
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              {activeCandidate.revisions.length} immutable snapshot(s)
            </span>
          </div>

          {activeCandidate.revisions.length === 0 ? (
            <p className="text-xs text-slate-400">Validate this candidate to record v1.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2 pr-2">Ver</th>
                    <th className="py-2 pr-2">N / F / Conf</th>
                    <th className="py-2 pr-2">Δ</th>
                    <th className="py-2 pr-2">Papers</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...activeCandidate.revisions].reverse().map((r) => (
                    <tr key={r.version} className="border-b border-white/5">
                      <td className="py-2 pr-2 font-mono text-amber-300 font-bold">
                        v{r.version}
                        {r.version === activeCandidate.active_version && (
                          <span className="ml-1 text-[9px] text-emerald-400">●</span>
                        )}
                      </td>
                      <td className="py-2 pr-2 font-mono">
                        {r.scores.novelty_index} / {r.scores.feasibility_index} / {r.scores.confidence_score}
                      </td>
                      <td className="py-2 pr-2">
                        {deltaBadge(r.scores.deltas_from_prev.novelty_delta)} /{' '}
                        {deltaBadge(r.scores.deltas_from_prev.feasibility_delta)}
                      </td>
                      <td className="py-2 pr-2 font-mono text-slate-300">{r.papers.length}</td>
                      <td className="py-2 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => setDiffRevVersion(diffRevVersion === r.version ? null : r.version)}
                          className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] hover:bg-white/10"
                        >
                          <GitBranch className="w-3 h-3 inline mr-0.5" /> Diff
                        </button>
                        <button
                          onClick={() => handleRestoreRevision(r)}
                          className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10px] hover:bg-amber-500/25"
                        >
                          <RotateCcw className="w-3 h-3 inline mr-0.5" /> Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {diffTarget && (() => {
            const prevForDiff = activeCandidate.revisions.find((r) => r.version === diffTarget.version - 1);
            const fieldDiffs = computeFieldDiffs(prevForDiff?.fields_snapshot, diffTarget.fields_snapshot);
            return (
              <div className="rounded-xl bg-[#070B14]/85 border border-amber-400/30 p-3 text-[11px] space-y-2">
                <div className="font-mono text-amber-300 font-bold">
                  Snapshot v{diffTarget.version} · {diffTarget.diff_summary}
                </div>
                {fieldDiffs.length > 0 ? (
                  <div className="space-y-1">
                    {fieldDiffs.map((d) => (
                      <div key={d.field} className="grid grid-cols-12 gap-2 text-[10px] border-t border-white/5 pt-1">
                        <span className="col-span-3 font-semibold text-slate-300">{d.field}</span>
                        <span className="col-span-4 text-rose-300/80 line-through truncate">{d.before}</span>
                        <span className="col-span-5 text-emerald-300 truncate">→ {d.after}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-slate-300">
                    <strong>Claim:</strong> {diffTarget.fields_snapshot.novelty_claim || '—'}
                  </div>
                )}
                <div className="text-slate-400 font-mono">
                  +{diffTarget.scores.deltas_from_prev.new_papers_count} new / -
                  {diffTarget.scores.deltas_from_prev.removed_papers_count} removed papers
                </div>
              </div>
            );
          })()}
        </div>

        {/* Probabilistic Ranking Graph */}
        <div className="lg:col-span-6 rounded-2xl bg-[#0D1424]/85 border border-white/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Probabilistic Ranking Map</h3>
              <p className="text-[10px] text-slate-400">
                Top-right quadrant (<span className="text-emerald-300">Prime Zone</span>) balances high novelty &amp; feasibility. Click any bubble to inspect.
              </p>
            </div>
            {bestProbable && bestProbable.composite_score > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
                <Sparkles className="w-3 h-3" /> Best Probable: {bestProbable.ps_id}
              </span>
            )}
          </div>

          {(() => {
            const plotted = ranked.filter((r) => r.composite_score > 0);
            const plotLeft = 46;
            const plotRight = 408;
            const plotTop = 18;
            const plotBottom = 186;
            const plotW = plotRight - plotLeft;
            const plotH = plotBottom - plotTop;
            const midX = plotLeft + plotW * 0.5;
            const midY = plotTop + plotH * 0.5;

            // Deterministic collision-avoidance offsets so overlapping scores stay readable
            const positioned = plotted.map((r) => ({
              r,
              cx: plotLeft + (r.feasibility_index / 100) * plotW,
              cy: plotBottom - (r.novelty_index / 100) * plotH,
              rad: Math.max(9, Math.min(18, (r.confidence_score / 100) * 17)),
            }));
            for (let i = 0; i < positioned.length; i++) {
              for (let j = 0; j < i; j++) {
                const dx = positioned[i].cx - positioned[j].cx;
                const dy = positioned[i].cy - positioned[j].cy;
                const dist = Math.hypot(dx, dy);
                if (dist < 28) {
                  const angle = ((i - j) * Math.PI) / 2.2;
                  positioned[i].cx = Math.max(plotLeft + 18, Math.min(plotRight - 18, positioned[i].cx + Math.cos(angle) * 20));
                  positioned[i].cy = Math.max(plotTop + 18, Math.min(plotBottom - 18, positioned[i].cy + Math.sin(angle) * 16));
                }
              }
            }

            return (
              <svg viewBox="0 0 430 220" className="w-full h-auto rounded-xl bg-[#070B14]/90 border border-white/10">
                {/* 4-Quadrant Shading */}
                <rect x={midX} y={plotTop} width={plotRight - midX} height={midY - plotTop} fill="rgba(16,185,129,0.08)" />
                <rect x={plotLeft} y={plotTop} width={midX - plotLeft} height={midY - plotTop} fill="rgba(245,158,11,0.05)" />
                <rect x={midX} y={midY} width={plotRight - midX} height={plotBottom - midY} fill="rgba(56,189,248,0.04)" />
                <rect x={plotLeft} y={midY} width={midX - plotLeft} height={plotBottom - midY} fill="rgba(244,63,94,0.04)" />

                {/* Subtle Grid + Midlines */}
                {[25, 50, 75].map((t) => {
                  const gx = plotLeft + (t / 100) * plotW;
                  const gy = plotBottom - (t / 100) * plotH;
                  return (
                    <g key={t}>
                      <line
                        x1={gx}
                        y1={plotTop}
                        x2={gx}
                        y2={plotBottom}
                        stroke={t === 50 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)'}
                        strokeDasharray={t === 50 ? '4 4' : undefined}
                      />
                      <line
                        x1={plotLeft}
                        y1={gy}
                        x2={plotRight}
                        y2={gy}
                        stroke={t === 50 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)'}
                        strokeDasharray={t === 50 ? '4 4' : undefined}
                      />
                    </g>
                  );
                })}

                {/* Quadrant Labels */}
                <text x={plotRight - 6} y={plotTop + 12} textAnchor="end" fontSize="7" fill="rgba(52,211,153,0.75)" className="font-mono">
                  PRIME TARGET
                </text>
                <text x={plotLeft + 6} y={plotTop + 12} textAnchor="start" fontSize="7" fill="rgba(251,191,36,0.65)" className="font-mono">
                  EXPLORATORY
                </text>
                <text x={plotRight - 6} y={plotBottom - 6} textAnchor="end" fontSize="7" fill="rgba(56,189,248,0.6)" className="font-mono">
                  SAFE / SATURATED
                </text>
                <text x={plotLeft + 6} y={plotBottom - 6} textAnchor="start" fontSize="7" fill="rgba(251,113,133,0.6)" className="font-mono">
                  REWORK
                </text>

                {/* Axes + Ticks */}
                <line x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} stroke="#475569" strokeWidth="1" />
                <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="#475569" strokeWidth="1" />
                {[0, 25, 50, 75, 100].map((t) => (
                  <g key={`tk-${t}`}>
                    <text
                      x={plotLeft + (t / 100) * plotW}
                      y={plotBottom + 11}
                      textAnchor="middle"
                      fontSize="7.5"
                      fill="#64748b"
                      className="font-mono"
                    >
                      {t}
                    </text>
                    <text
                      x={plotLeft - 6}
                      y={plotBottom - (t / 100) * plotH + 2.5}
                      textAnchor="end"
                      fontSize="7.5"
                      fill="#64748b"
                      className="font-mono"
                    >
                      {t}
                    </text>
                  </g>
                ))}

                <text x={(plotLeft + plotRight) / 2} y="212" textAnchor="middle" fontSize="8.5" fill="#cbd5e1">
                  Feasibility Index (0–100)
                </text>
                <text
                  x="13"
                  y={(plotTop + plotBottom) / 2}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill="#cbd5e1"
                  transform={`rotate(-90 13 ${(plotTop + plotBottom) / 2})`}
                >
                  Novelty Index (0–100)
                </text>

                {positioned.length === 0 ? (
                  <text x={(plotLeft + plotRight) / 2} y={(plotTop + plotBottom) / 2} textAnchor="middle" fontSize="10" fill="#64748b">
                    Validate a candidate to plot Novelty vs. Feasibility
                  </text>
                ) : (
                  positioned.map(({ r, cx, cy, rad }, idx) => {
                    const isAct = r.ps_id === activeCandidate.ps_id;
                    const col = getPsColor(r.ps_id, idx);
                    return (
                      <g
                        key={r.ps_id}
                        className="cursor-pointer"
                        onClick={() => commitScope({ ...scope, active_ps_id: r.ps_id })}
                      >
                        <title>{`${r.ps_id}: Novelty ${r.novelty_index}, Feasibility ${r.feasibility_index}, Confidence ${r.confidence_score}`}</title>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={rad}
                          fill={col.fillBubble}
                          stroke={isAct ? '#ffffff' : col.solid}
                          strokeWidth={isAct ? 2.6 : 1.7}
                        />
                        {r.is_best_probable && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={rad + 4}
                            fill="none"
                            stroke={col.solid}
                            strokeWidth="1"
                            strokeDasharray="3 2"
                            opacity={0.85}
                          />
                        )}
                        <text
                          x={cx}
                          y={cy + 3}
                          textAnchor="middle"
                          fontSize="7.5"
                          fontWeight="bold"
                          fill="#ffffff"
                          className="font-mono"
                        >
                          {r.ps_id}
                        </text>
                      </g>
                    );
                  })
                )}
              </svg>
            );
          })()}

          <div className="space-y-1.5">
            {ranked.map((r, idx) => {
              const col = getPsColor(r.ps_id, idx);
              const isAct = r.ps_id === activeCandidate.ps_id;
              return (
                <button
                  key={r.ps_id}
                  type="button"
                  onClick={() => commitScope({ ...scope, active_ps_id: r.ps_id })}
                  style={{
                    backgroundColor: isAct ? col.bg : 'rgba(255,255,255,0.02)',
                    borderColor: isAct ? col.border : 'transparent',
                  }}
                  className="w-full flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg border transition hover:brightness-110"
                >
                  <span className="inline-flex items-center gap-1.5 font-mono w-16 text-left font-bold shrink-0" style={{ color: col.text }}>
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: col.solid }} />
                    #{r.rank} {r.ps_id}
                  </span>
                  <span className="hidden sm:inline text-[10px] text-slate-400 truncate w-28 text-left shrink-0">
                    {r.title}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, r.composite_score)}%`,
                        backgroundColor: col.solid,
                        boxShadow: `0 0 10px ${col.fillBubble}`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-slate-200 w-14 text-right shrink-0">
                    {r.composite_score > 0 ? r.composite_score : 'Draft'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Conclusive Decision & Scholar Handoff Bar */}
      <div id="m1-decision-bar" className="rounded-2xl bg-[#070B14]/92 border border-amber-400/25 p-4 flex flex-wrap items-center justify-between gap-3 scroll-mt-20">
        <div className="space-y-1 max-w-xl">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
            Conclusive Decision &amp; Scholar Verification Handoff
          </div>
          <p className="text-xs text-slate-200">
            {bestProbable && bestProbable.composite_score > 0
              ? `Recommended candidate: ${bestProbable.ps_id} (${bestProbable.composite_score}/100 composite, ${bestProbable.coverage_tier} coverage, ${bestProbable.absent_loops_count} absent loop(s)). Verify novelty externally on Google Scholar before freezing your thesis synopsis.`
              : 'Validate at least one Problem Statement candidate to compute ranking and hand off to Module 2+.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={copyScholarQuery}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-white/5 text-xs text-slate-200 hover:bg-white/10"
          >
            <Copy className="w-3.5 h-3.5" /> {copiedQuery ? 'Copied!' : 'Copy Scholar Query'}
          </button>
          <a
            href={activeRevision?.scholar_url || fallbackLinks.scholar_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200 text-xs font-semibold hover:bg-amber-500/25"
          >
            Open Google Scholar <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
          <a
            href={activeRevision?.patents_url || fallbackLinks.patents_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-400/35 bg-sky-500/12 text-sky-200 text-xs font-semibold hover:bg-sky-500/20"
          >
            Google Patents <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
          <a
            href={activeRevision?.clinical_trials_url || fallbackLinks.clinical_trials_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-400/35 bg-emerald-500/12 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/20"
          >
            ClinicalTrials.gov <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={() => {
              handleLockPrimary();
              onJumpToStep?.(2);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-slate-950 text-xs font-bold hover:from-[#f97316] hover:to-[#fbbf24]"
          >
            Push Validated Scope to Ledger (Step 2+) <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
