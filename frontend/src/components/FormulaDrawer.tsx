import React, { useEffect } from 'react';
import {
  BookOpen,
  X,
  ShieldAlert,
  Calculator,
  Compass,
  CheckCircle2,
  GitBranch,
  Lightbulb,
} from 'lucide-react';
import type { ModuleMeta } from '../types/experiment';

interface FormulaDrawerProps {
  open: boolean;
  onClose: () => void;
  meta: ModuleMeta;
}

const M1_STEPS = [
  {
    num: 1,
    title: 'Frame Your Core Scope',
    desc: 'Fill Target Disease, API / Botanical / Extract, Dosage Form / Carrier, Problem Statement, and a quantitative Novelty Claim (or load a benchmark preset).',
  },
  {
    num: 2,
    title: 'Set ICH Q8 CQA Targets',
    desc: 'Enter measurable targets: Particle Size, EE%, Release Window, and Assay Endpoint (e.g., HPLC + f2). Numbers directly boost Claim Specificity & Feasibility.',
  },
  {
    num: 3,
    title: 'Attach Evidence (Optional)',
    desc: 'Upload PDF/TXT/CSV papers (keywords & DOIs auto-extract) or paste a DOI and click Lookup DOI to pull verified Crossref metadata straight into the Loop Web Map.',
  },
  {
    num: 4,
    title: 'Run Validate Scope & Novelty',
    desc: '19Bench queries PubMed, OpenAlex, and Crossref concurrently (with 6h cache), expands MeSH synonyms (e.g., SLN, IBD), fetches the 10-year trend, and saves an immutable snapshot (v1, v2…).',
  },
  {
    num: 5,
    title: 'Inspect & Interpret Results',
    desc: 'Check Summary & Evidence (papers + verify links), Loop Web Map (click edges to filter citations & spot absent gaps), and Score Breakdown (gauges, impact bars & 10Y velocity chart).',
  },
  {
    num: 6,
    title: 'Compare, Verify & Lock Primary',
    desc: 'Create or Clone PS-2 / PS-3 candidates, review the 4-Quadrant Ranking Map, verify top candidate externally on Google Scholar, then click Lock as Primary for Modules 2–19.',
  },
];

const Module1Guidebook: React.FC = () => (
  <div className="space-y-5">
    {/* 1. End-to-End Visual Flow Diagram */}
    <div className="rounded-xl bg-[#070B14]/90 border border-white/10 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
        <GitBranch className="w-4 h-4" />
        <span>Complete Module 1 Workflow Diagram</span>
      </div>
      <svg viewBox="0 0 460 225" className="w-full h-auto">
        <defs>
          <marker id="m1Arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#f59e0b" />
          </marker>
          <marker id="m1ArrowSky" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Row 1: Frame -> Attach -> Validate */}
        <rect x="8" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#f59e0b" strokeWidth="1.4" />
        <text x="73" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#fde68a">
          1. FRAME SCOPE
        </text>
        <text x="73" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Disease · API · Carrier
        </text>
        <text x="73" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          + Problem &amp; CQAs
        </text>

        <line x1="138" y1="40" x2="162" y2="40" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="165" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="230" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#bae6fd">
          2. ATTACH REFS
        </text>
        <text x="230" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          PDF / TXT / DOI Lookup
        </text>
        <text x="230" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Auto keyword extract
        </text>

        <line x1="295" y1="40" x2="319" y2="40" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="322" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          3. LIVE 3-API FETCH
        </text>
        <text x="387" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          PubMed · OpenAlex
        </text>
        <text x="387" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Crossref + 10Y Trend
        </text>

        {/* Down arrow from Row 1 to Row 2 */}
        <path d="M 387 66 L 387 82 L 73 82 L 73 96" fill="none" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="4 3" markerEnd="url(#m1ArrowSky)" />

        {/* Row 2: MeSH & Loop Map -> Deterministic Scoring -> Compare & Rank */}
        <rect x="8" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="73" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#bae6fd">
          4. LOOP WEB MAP
        </text>
        <text x="73" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          MeSH Synonym Match
        </text>
        <text x="73" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          Present vs. Absent Gaps
        </text>

        <line x1="138" y1="124" x2="162" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="165" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#f59e0b" strokeWidth="1.4" />
        <text x="230" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#fde68a">
          5. SCORE &amp; SNAPSHOT
        </text>
        <text x="230" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          N · F · Conf + Gauges
        </text>
        <text x="230" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          Immutable v1 → v2 Diff
        </text>

        <line x1="295" y1="124" x2="319" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="322" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          6. RANK PS-1…PS-N
        </text>
        <text x="387" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          4-Quadrant Map
        </text>
        <text x="387" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          Best Probable Badge
        </text>

        {/* Down arrow to Final Output Bar */}
        <line x1="387" y1="150" x2="387" y2="168" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        {/* Row 3: Final Handoff */}
        <rect x="8" y="170" width="444" height="44" rx="10" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="230" y="189" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#fde68a">
          FINAL HANDOFF: Verify on Google Scholar → Lock as Primary
        </text>
        <text x="230" y="203" textAnchor="middle" fontSize="8" fill="#cbd5e1">
          Writes validated scope into Experiment_ID ledger · Feeds Modules 2–19 &amp; Academic Result PDF
        </text>
      </svg>
    </div>

    {/* 2. Simple Step-by-Step Guide */}
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 uppercase tracking-wider">
        <Compass className="w-4 h-4" />
        <span>How to Use Module 1 (Step by Step)</span>
      </div>
      <div className="space-y-2">
        {M1_STEPS.map((st) => (
          <div
            key={st.num}
            className="rounded-xl bg-[#0D1424]/85 border border-white/10 p-3 flex items-start gap-2.5"
          >
            <span className="w-5 h-5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
              {st.num}
            </span>
            <div>
              <div className="text-xs font-semibold text-white">{st.title}</div>
              <div className="text-[11px] text-slate-300 leading-relaxed mt-0.5">{st.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* 3. How to Interpret Every Result */}
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300 uppercase tracking-wider">
        <CheckCircle2 className="w-4 h-4" />
        <span>How to Interpret Your Results</span>
      </div>

      {/* Scores Table */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-2 text-[11px]">
        <div className="font-semibold text-white">A. Core Score Gauges (0–100)</div>
        <div className="space-y-1.5">
          <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
            <span className="font-mono text-amber-300 font-semibold shrink-0">Novelty (45%)</span>
            <span className="text-slate-300 text-right">
              <strong className="text-emerald-300">≥78</strong> White Space · <strong>58–77</strong> Moderate ·{' '}
              <strong className="text-rose-300">&lt;58</strong> Saturated
            </span>
          </div>
          <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
            <span className="font-mono text-sky-300 font-semibold shrink-0">Feasibility (40%)</span>
            <span className="text-slate-300 text-right">
              <strong className="text-emerald-300">≥75</strong> Bench-Ready · <strong>55–74</strong> Tune CQAs ·{' '}
              <strong className="text-rose-300">&lt;55</strong> High Risk
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-mono text-emerald-300 font-semibold shrink-0">Confidence (15%)</span>
            <span className="text-slate-300 text-right">
              <strong>High</strong> (8+ papers, 2+ APIs) · <strong>Moderate</strong> (4+) · <strong>Sparse/Fallback</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Loop Web Map */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">B. Loop Web Map Lines</div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 bg-emerald-400 inline-block shrink-0" />
          <span><strong className="text-emerald-300">Present (Solid Green):</strong> ≥2 papers confirm this link.</span>
        </div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 bg-amber-400 inline-block shrink-0" />
          <span><strong className="text-amber-300">Contested (Solid Amber):</strong> Only 1 paper supports it — worth verifying.</span>
        </div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 border-t-2 border-dashed border-rose-400 inline-block shrink-0" />
          <span><strong className="text-rose-300">Absent (Dashed Coral):</strong> Missing evidence gap — your research opportunity or missing keyword.</span>
        </div>
      </div>

      {/* 4-Quadrant Map */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">C. 4-Quadrant Ranking Map</div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-lg bg-amber-500/10 border border-amber-400/25 p-2">
            <div className="font-mono font-bold text-amber-300">EXPLORATORY</div>
            <div className="text-slate-300">High novelty, low feasibility. Simplify carrier or assay.</div>
          </div>
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 p-2">
            <div className="font-mono font-bold text-emerald-300">PRIME TARGET ★</div>
            <div className="text-slate-300">High novelty &amp; feasible. Best choice for thesis/paper.</div>
          </div>
          <div className="rounded-lg bg-rose-500/10 border border-rose-400/25 p-2">
            <div className="font-mono font-bold text-rose-300">REWORK</div>
            <div className="text-slate-300">Low on both. Reframe API, carrier, or indication.</div>
          </div>
          <div className="rounded-lg bg-sky-500/10 border border-sky-400/25 p-2">
            <div className="font-mono font-bold text-sky-300">SAFE / SATURATED</div>
            <div className="text-slate-300">Proven &amp; easy, but crowded. Add a clear CQA twist.</div>
          </div>
        </div>
      </div>

      {/* 10Y Trend */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1 text-[11px] text-slate-300">
        <div className="font-semibold text-white">D. 10-Year Publication Trend</div>
        <div><strong className="text-emerald-300">Emerging:</strong> Rising interest (≥1.25× growth) — great timing.</div>
        <div><strong className="text-rose-300">Peaking / Saturated:</strong> High volume + rising — differentiate sharply.</div>
        <div><strong className="text-sky-300">Steady:</strong> Consistent literature base across the decade.</div>
        <div><strong className="text-amber-300">Declining / Niche:</strong> Cooling or ultra-niche topic — justify clearly.</div>
      </div>
    </div>

    {/* 4. Quick Viva / Synopsis Tips */}
    <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3.5 space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
        <Lightbulb className="w-4 h-4" />
        <span>Tips for a Stronger Synopsis / Viva</span>
      </div>
      <ul className="text-[11px] text-amber-100/90 space-y-1 list-disc list-inside leading-relaxed">
        <li>If you see the <strong>Interpretation Guardrail</strong>, tighten your problem statement (&gt;60 chars) — high novelty with few papers can mean sparse overlap, not automatic innovation.</li>
        <li>Always include numbers in CQAs (e.g., <code className="text-amber-200">&lt;160 nm</code>, <code className="text-amber-200">&gt;85% EE</code>, <code className="text-amber-200">12 h</code>, <code className="text-amber-200">HPLC + f2</code>).</li>
        <li>Click <strong>Open Google Scholar</strong> to double-check your winning candidate externally before locking.</li>
      </ul>
    </div>
  </div>
);

export const FormulaDrawer: React.FC<FormulaDrawerProps> = ({ open, onClose, meta }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isModule1 = meta.id === 1;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full ${isModule1 ? 'max-w-lg' : 'max-w-md'} bg-[#0B1120] h-full shadow-2xl border-l border-white/15 flex flex-col text-slate-100`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#070B14]/90">
          <div className="flex items-center gap-2 text-white font-semibold">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <span>{isModule1 ? 'Module 1 Guidebook & Formula' : 'Formula & Guideline'}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-sky-300 bg-sky-500/15 px-2.5 py-1 rounded-full border border-sky-400/35">
              Step {meta.id} · {meta.phase}
            </span>
            <h3 className="text-lg font-display font-bold text-white mt-2">{meta.title}</h3>
          </div>

          <div className="bg-[#070B14] border border-amber-400/25 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
              <Calculator className="w-4 h-4" />
              <span>{meta.formulaTitle}</span>
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap text-emerald-300 leading-relaxed">
              {meta.formulaLatex}
            </pre>
          </div>

          <div className="bg-white/[0.04] border border-white/10 rounded-xl p-4 space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Overview
            </h4>
            <p className="text-xs text-slate-200 leading-relaxed">{meta.guideline}</p>
          </div>

          {isModule1 && <Module1Guidebook />}

          <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl p-3.5 flex gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-amber-100/90 leading-relaxed">
              <strong>Compute Mode:</strong> {meta.computeBadge || 'Deterministic'}. All scores,
              loops, and deltas run deterministically in code. External literature is pulled live
              when available with clear confidence &amp; fallback badges—never fabricated wet-lab results.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
