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
    desc: 'Fill Target Disease, API / Botanical / Extract, Dosage Form / Carrier, Problem Statement, and a clear Novelty Claim (or load a starter preset).',
  },
  {
    num: 2,
    title: 'Set Target CQAs',
    desc: 'Enter measurable objectives such as Particle Size, EE%, Release Window, and Assay Endpoint (e.g., HPLC + f2) to strengthen readiness.',
  },
  {
    num: 3,
    title: 'Add Supporting References (Optional)',
    desc: 'Attach your PDF/TXT notes or paste a reference DOI to include your own literature context in the review.',
  },
  {
    num: 4,
    title: 'Run Validate Scope & Novelty',
    desc: 'Click the Validate button to generate your Evidence Summary, Loop Web Map, Score Gauges, and 10-year trend view. Every run is saved as a version snapshot (v1, v2…).',
  },
  {
    num: 5,
    title: 'Review Visual Insights',
    desc: 'Switch between Summary & Evidence, Loop Web Map (click any line to filter papers & inspect gaps), and Score Breakdown (gauges, drivers & trend chart).',
  },
  {
    num: 6,
    title: 'Compare Options & Lock Primary',
    desc: 'Create or Clone PS-2 / PS-3 alternatives, compare them on the 4-Quadrant Ranking Map, verify your top pick externally on Google Scholar, and click Lock as Primary for Modules 2–19.',
  },
];

const Module1Guidebook: React.FC = () => (
  <div className="space-y-5">
    {/* 1. User-Facing Workflow Diagram (high-level only) */}
    <div className="rounded-xl bg-[#070B14]/90 border border-white/10 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
        <GitBranch className="w-4 h-4" />
        <span>How to Move Through Module 1</span>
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

        {/* Row 1: Frame -> Add Refs -> Validate */}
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
          2. ADD EVIDENCE
        </text>
        <text x="230" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Optional PDF / TXT / DOI
        </text>
        <text x="230" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Your reference context
        </text>

        <line x1="295" y1="40" x2="319" y2="40" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="322" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          3. RUN CHECK
        </text>
        <text x="387" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Validate Scope &amp; Novelty
        </text>
        <text x="387" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Creates version snapshot
        </text>

        {/* Down arrow from Row 1 to Row 2 */}
        <path
          d="M 387 66 L 387 82 L 73 82 L 73 96"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.4"
          strokeDasharray="4 3"
          markerEnd="url(#m1ArrowSky)"
        />

        {/* Row 2: Review Gaps -> Check Scores -> Compare Options */}
        <rect x="8" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="73" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#bae6fd">
          4. REVIEW GAPS
        </text>
        <text x="73" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Loop Web Map
        </text>
        <text x="73" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          Strong vs. Absent Links
        </text>

        <line x1="138" y1="124" x2="162" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="165" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#f59e0b" strokeWidth="1.4" />
        <text x="230" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#fde68a">
          5. READ SCORES
        </text>
        <text x="230" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Gauges &amp; 10Y Trend
        </text>
        <text x="230" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          Track v1 → v2 Progress
        </text>

        <line x1="295" y1="124" x2="319" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        <rect x="322" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          6. COMPARE ALL
        </text>
        <text x="387" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          PS-1, PS-2, PS-3…
        </text>
        <text x="387" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          4-Quadrant Ranking Map
        </text>

        {/* Down arrow to Final Output Bar */}
        <line x1="387" y1="150" x2="387" y2="168" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m1Arrow)" />

        {/* Row 3: Final Handoff */}
        <rect x="8" y="170" width="444" height="44" rx="10" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="230" y="189" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#fde68a">
          FINAL STEP: Verify Externally → Lock Best Candidate as Primary
        </text>
        <text x="230" y="203" textAnchor="middle" fontSize="8" fill="#cbd5e1">
          Saves your approved scope to the active Experiment_ID for Modules 2–19 &amp; Result PDF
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
        <div className="font-semibold text-white">A. Core Readiness Gauges</div>
        <div className="space-y-1.5">
          <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
            <span className="font-mono text-amber-300 font-semibold shrink-0">Novelty</span>
            <span className="text-slate-300 text-right">
              <strong className="text-emerald-300">High</strong> White Space · <strong>Moderate</strong> ·{' '}
              <strong className="text-rose-300">Low</strong> Crowded
            </span>
          </div>
          <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
            <span className="font-mono text-sky-300 font-semibold shrink-0">Feasibility</span>
            <span className="text-slate-300 text-right">
              <strong className="text-emerald-300">High</strong> Bench-Ready · <strong>Moderate</strong> Tune CQAs ·{' '}
              <strong className="text-rose-300">Low</strong> Risky
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="font-mono text-emerald-300 font-semibold shrink-0">Confidence</span>
            <span className="text-slate-300 text-right">
              Indicates strength of supporting evidence (<strong className="text-emerald-300">High</strong>, <strong>Moderate</strong>, <strong>Sparse</strong>)
            </span>
          </div>
        </div>
      </div>

      {/* Loop Web Map */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">B. Loop Web Map Lines</div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 bg-emerald-400 inline-block shrink-0" />
          <span><strong className="text-emerald-300">Present (Solid Green):</strong> Well-supported connection.</span>
        </div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 bg-amber-400 inline-block shrink-0" />
          <span><strong className="text-amber-300">Contested (Solid Amber):</strong> Limited support — worth reviewing.</span>
        </div>
        <div className="flex items-center gap-2 text-slate-300">
          <span className="w-4 h-0.5 border-t-2 border-dashed border-rose-400 inline-block shrink-0" />
          <span><strong className="text-rose-300">Absent (Dashed Coral):</strong> Missing evidence gap — explore or refine scope.</span>
        </div>
      </div>

      {/* 4-Quadrant Map */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">C. 4-Quadrant Ranking Map</div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-lg bg-amber-500/10 border border-amber-400/25 p-2">
            <div className="font-mono font-bold text-amber-300">EXPLORATORY</div>
            <div className="text-slate-300">High novelty, lower feasibility. Simplify carrier or assay.</div>
          </div>
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 p-2">
            <div className="font-mono font-bold text-emerald-300">PRIME TARGET ★</div>
            <div className="text-slate-300">High novelty &amp; feasible. Best choice for thesis or paper.</div>
          </div>
          <div className="rounded-lg bg-rose-500/10 border border-rose-400/25 p-2">
            <div className="font-mono font-bold text-rose-300">REWORK</div>
            <div className="text-slate-300">Low on both. Reframe API, carrier, or indication.</div>
          </div>
          <div className="rounded-lg bg-sky-500/10 border border-sky-400/25 p-2">
            <div className="font-mono font-bold text-sky-300">SAFE / SATURATED</div>
            <div className="text-slate-300">Proven &amp; feasible, but crowded. Add a clear CQA twist.</div>
          </div>
        </div>
      </div>

      {/* 10Y Trend */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1 text-[11px] text-slate-300">
        <div className="font-semibold text-white">D. 10-Year Publication Trend</div>
        <div><strong className="text-emerald-300">Emerging:</strong> Growing research interest — strong timing.</div>
        <div><strong className="text-rose-300">Peaking / Saturated:</strong> High volume — differentiate sharply.</div>
        <div><strong className="text-sky-300">Steady:</strong> Consistent publication activity over the decade.</div>
        <div><strong className="text-amber-300">Declining / Niche:</strong> Cooling or niche area — justify clearly.</div>
      </div>
    </div>

    {/* 4. Quick Viva / Synopsis Tips */}
    <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3.5 space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
        <Lightbulb className="w-4 h-4" />
        <span>Tips for a Stronger Synopsis / Viva</span>
      </div>
      <ul className="text-[11px] text-amber-100/90 space-y-1 list-disc list-inside leading-relaxed">
        <li>If you see the <strong>Interpretation Guardrail</strong>, add more detail to your problem statement — strong novelty needs clear scientific rationale.</li>
        <li>Include measurable targets in CQAs (e.g., size, EE%, release window, analytical method).</li>
        <li>Always verify your winning candidate externally via <strong>Open Google Scholar</strong> before locking it.</li>
      </ul>
    </div>
  </div>
);

const M2_STEPS = [
  {
    num: 1,
    title: 'Resolve or Import an Entity',
    desc: 'Enter an API name, SMILES string, PubChem CID, CAS number, or PubMed ID (PMID) — or upload an .SDF / .MOL / .MOL2 file. For PMIDs, select a linked compound rather than fabricating a structure.',
  },
  {
    num: 2,
    title: 'Inspect the 2D / 3D Structure',
    desc: 'Switch between 2D Skeletal (RDKit WASM when ready), 3D Ball & Stick, Stick Backbone, and CPK / Surface views. Rotate, zoom, copy Canonical SMILES, or export .SDF / .MOL / .PDB.',
  },
  {
    num: 3,
    title: 'Edit Structure or Build Salts / Analogs',
    desc: 'Use the Text SMILES bar or the two-way synced Visual Sketcher to add atoms, bonds, rings, or quick functional groups. Append counterions (.HCl, Mesylate, Tartrate, etc.) and click Save as New Entity (L-k) to fork lineage.',
  },
  {
    num: 4,
    title: 'Review Chemistry, Drug-Likeness & ADME',
    desc: 'Inspect the pinned identity readout, 12 physicochemical descriptors, Lipinski / Veber / Ghose gates, PAINS/Brenk alerts, ADME triage tiles, and formulation cues inside the right-hand tabs.',
  },
  {
    num: 5,
    title: 'Check Prior Art & ChEMBL Bioactivity',
    desc: 'Open Market & Novelty to review live EBI ChEMBL assayed IC50 / Ki / EC50 counts, clinical phase, and target families, plus one-click PubChem, PubMed, Scholar, and Patents links.',
  },
  {
    num: 6,
    title: 'Compare Entities & Lock L-k',
    desc: 'Open Compare (N) to view all L-1, L-2… variants side by side. Click Lock L-k for Modules 3–19 to push the chosen entity into docking, toxicity, and the detailed Academic Result PDF.',
  },
];

const Module2Guidebook: React.FC = () => (
  <div className="space-y-5">
    {/* 1. User-Facing Workflow Diagram */}
    <div className="rounded-xl bg-[#070B14]/90 border border-white/10 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
        <GitBranch className="w-4 h-4" />
        <span>How to Move Through Module 2</span>
      </div>
      <svg viewBox="0 0 460 225" className="w-full h-auto">
        <defs>
          <marker id="m2Arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#f59e0b" />
          </marker>
          <marker id="m2ArrowSky" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#38bdf8" />
          </marker>
        </defs>

        {/* Row 1: Resolve -> View 2D/3D -> Edit / Salt */}
        <rect x="8" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#f59e0b" strokeWidth="1.4" />
        <text x="73" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#fde68a">
          1. RESOLVE INPUT
        </text>
        <text x="73" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Name · SMILES · CID · CAS
        </text>
        <text x="73" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          or PMID / .SDF upload
        </text>

        <line x1="138" y1="40" x2="162" y2="40" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m2Arrow)" />

        <rect x="165" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="230" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#bae6fd">
          2. VIEW 2D / 3D
        </text>
        <text x="230" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          RDKit SVG &amp; 3D Modes
        </text>
        <text x="230" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Export .SDF / .MOL / .PDB
        </text>

        <line x1="295" y1="40" x2="319" y2="40" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m2Arrow)" />

        <rect x="322" y="14" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="34" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          3. EDIT &amp; SALTS
        </text>
        <text x="387" y="48" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Sketcher &amp; Counterions
        </text>
        <text x="387" y="58" textAnchor="middle" fontSize="7" fill="#64748b">
          Forks L-1 → L-2 lineage
        </text>

        {/* Down arrow from Row 1 to Row 2 */}
        <path
          d="M 387 66 L 387 82 L 73 82 L 73 96"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.4"
          strokeDasharray="4 3"
          markerEnd="url(#m2ArrowSky)"
        />

        {/* Row 2: Props/ADME -> ChEMBL -> Compare */}
        <rect x="8" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="73" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#bae6fd">
          4. PROPS &amp; ADME
        </text>
        <text x="73" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          Ro5 · Veber · Ghose
        </text>
        <text x="73" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          PAINS · LogS · Role cues
        </text>

        <line x1="138" y1="124" x2="162" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m2Arrow)" />

        <rect x="165" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#f59e0b" strokeWidth="1.4" />
        <text x="230" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#fde68a">
          5. BIOACTIVITY
        </text>
        <text x="230" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          ChEMBL IC50 / Ki / EC50
        </text>
        <text x="230" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          + Prior-art links
        </text>

        <line x1="295" y1="124" x2="319" y2="124" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m2Arrow)" />

        <rect x="322" y="98" width="130" height="52" rx="10" fill="#0D1424" stroke="#10b981" strokeWidth="1.4" />
        <text x="387" y="118" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#a7f3d0">
          6. COMPARE (N)
        </text>
        <text x="387" y="132" textAnchor="middle" fontSize="7.5" fill="#94a3b8">
          L-1 vs. L-2 vs. L-3…
        </text>
        <text x="387" y="142" textAnchor="middle" fontSize="7" fill="#64748b">
          MW · cLogP · Ro5 · SA
        </text>

        {/* Down arrow to Final Output Bar */}
        <line x1="387" y1="150" x2="387" y2="168" stroke="#f59e0b" strokeWidth="1.5" markerEnd="url(#m2Arrow)" />

        {/* Row 3: Final Handoff */}
        <rect x="8" y="170" width="444" height="44" rx="10" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="230" y="189" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#fde68a">
          FINAL STEP: Lock Winning Entity (L-k) for Modules 3–19
        </text>
        <text x="230" y="203" textAnchor="middle" fontSize="8" fill="#cbd5e1">
          Hands off canonical SMILES, descriptors &amp; ChEMBL snapshot into Docking, Toxicity &amp; Result PDF
        </text>
      </svg>
    </div>

    {/* 2. Step-by-Step Guide */}
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 uppercase tracking-wider">
        <Compass className="w-4 h-4" />
        <span>How to Use Module 2 (Step by Step)</span>
      </div>
      <div className="space-y-2">
        {M2_STEPS.map((st) => (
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

    {/* 3. How to Interpret Results */}
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300 uppercase tracking-wider">
        <CheckCircle2 className="w-4 h-4" />
        <span>How to Interpret Your Results</span>
      </div>

      {/* Provenance Chips */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">A. Provenance Badges</div>
        <div className="flex justify-between gap-2 border-b border-white/5 pb-1">
          <span className="font-mono text-emerald-300 font-semibold shrink-0">COMPUTED</span>
          <span className="text-slate-300 text-right">Deterministic RDKit / PubChem descriptors &amp; rule checks.</span>
        </div>
        <div className="flex justify-between gap-2 border-b border-white/5 pb-1">
          <span className="font-mono text-amber-300 font-semibold shrink-0">ESTIMATED</span>
          <span className="text-slate-300 text-right">Heuristic ADME, LogS, carrier cues, SA route &amp; edited names.</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-mono text-sky-300 font-semibold shrink-0">WET_LAB_REQUIRED</span>
          <span className="text-slate-300 text-right">Polymorphs, crystal packing, salt solubility &amp; toxicity assays.</span>
        </div>
      </div>

      {/* Match Status & Gates */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1.5 text-[11px]">
        <div className="font-semibold text-white">B. Identity Match &amp; Drug-Likeness Gates</div>
        <div className="text-slate-300"><strong className="text-emerald-300">EXACT MATCH:</strong> Verified canonical entry from PubChem / known record.</div>
        <div className="text-slate-300"><strong className="text-amber-300">KNOWN ANALOG:</strong> Related derivative or salt form linked to a known core.</div>
        <div className="text-slate-300"><strong className="text-rose-300">NOVEL / UNLISTED:</strong> Custom user edit — verify stereochemistry and prior art externally.</div>
        <div className="text-slate-300 pt-1 border-t border-white/5"><strong className="text-white">Ro5 / Veber / Ghose:</strong> <strong className="text-emerald-300">PASS</strong> (0 violations) · <strong className="text-amber-300">WARN</strong> (1 violation) · <strong className="text-rose-300">VIOLATION</strong> (2+ violations).</div>
      </div>

      {/* SA Score */}
      <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1 text-[11px] text-slate-300">
        <div className="font-semibold text-white">C. Synthetic Accessibility (SA) Score</div>
        <div><strong className="text-emerald-300">1–3 (Simple):</strong> Readily accessible building blocks / standard synthesis.</div>
        <div><strong className="text-amber-300">4–6 (Moderate):</strong> Multi-step or chiral handling may be required.</div>
        <div><strong className="text-rose-300">7–10 (Complex):</strong> Natural-product-like complexity — evaluate procurement or semi-synthesis.</div>
      </div>
    </div>

    {/* 4. Quick Tips */}
    <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3.5 space-y-1.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
        <Lightbulb className="w-4 h-4" />
        <span>Tips for Cleaner Reports &amp; Viva Defense</span>
      </div>
      <ul className="text-[11px] text-amber-100/90 space-y-1 list-disc list-inside leading-relaxed">
        <li>Keep <strong>formulation novelty</strong> (Module 1) separate from <strong>chemical identity</strong> (Module 2). Never claim legal patentability or FTO from match status alone.</li>
        <li>Save salt or analog edits with <strong>Save as New Entity (L-k)</strong> rather than overwriting <code className="font-mono">L-1</code> so your Result PDF shows a full comparison matrix and parent-child lineage.</li>
        <li>Wait for <strong>ChEMBL Live</strong> to finish loading before exporting the Result PDF so assayed target counts are saved into the report.</li>
      </ul>
    </div>
  </div>
);

const M3_STEPS = [
  {
    num: 1,
    title: 'Confirm Ligand & Prep Gate',
    desc: 'Select an inherited L-k ligand from Module 2 (or add an external SMILES / CID / literature-only PMID) in the slim top strip. Set protonation pH and salt policy (Strip Salt vs Keep Co-former).',
  },
  {
    num: 2,
    title: 'Discover Multi-Taxon Targets',
    desc: 'Search UniProt, RCSB PDB, and AlphaFold DB by organism, disease, gene, or 4-letter PDB ID. Filter by Human, Animal, Plant, or Microbe/AMR and inspect the 3D Source-Organism Badge for translational gaps.',
  },
  {
    num: 3,
    title: 'Pick Binding Site & Run',
    desc: 'Choose Co-Crystal Pocket, Auto-Detected Cavity, or Custom XYZ / Residues (flagged USER_DEFINED_SITE). Click Prepare & Dock to update all receptor scores.',
  },
  {
    num: 4,
    title: 'Inspect 3D Playback & Keyframes',
    desc: 'Watch Approach → Pocket Entry → Conformer Lock → Contact Pulses. Save camera keyframes, export a watermarked WebM video, or opt into Web Audio sonification (muted by default).',
  },
  {
    num: 5,
    title: 'Compare Selectivity & Contacts',
    desc: 'Check the Multi-Taxon Matrix for ΔΔG selectivity margins, Ki, LE, RMSD, and convergence. Use Pose & Contacts to diff shared vs lost contacts between L-1 and L-2.',
  },
  {
    num: 6,
    title: 'Export Vina Config & Lock Run',
    desc: 'Download vina_config.txt or parse real AutoDock Vina .log output. Click Lock Run for Modules 4–19 to sync the run into Result PDF, Word, and JSON exports.',
  },
];

const Module3Guidebook: React.FC = () => (
  <div className="space-y-4">
    <div className="rounded-xl bg-[#070B14]/90 border border-white/10 p-3.5 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
        <GitBranch className="w-4 h-4" />
        <span>How to Move Through Module 3</span>
      </div>
      <svg viewBox="0 0 460 112" className="w-full h-auto">
        <defs>
          <marker id="m3Arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <polygon points="0 0, 7 3.5, 0 7" fill="#f59e0b" />
          </marker>
        </defs>
        {[
          { x: 6, t: '1. PREP LIGAND', s: 'L-k · pH · Salt', c: '#f59e0b' },
          { x: 119, t: '2. TARGETS', s: 'PDB / AlphaFold', c: '#38bdf8' },
          { x: 232, t: '3. DOCK & DIFF', s: 'ΔG · RMSD · ΔΔG', c: '#10b981' },
          { x: 345, t: '4. LOCK & PDF', s: 'M4–19 · Video', c: '#f59e0b' },
        ].map((b, i) => (
          <g key={b.t}>
            <rect x={b.x} y={16} width={108} height={50} rx={8} fill="#0D1424" stroke={b.c} strokeWidth="1.4" />
            <text x={b.x + 54} y={37} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#e2e8f0">{b.t}</text>
            <text x={b.x + 54} y={52} textAnchor="middle" fontSize="7.2" fill="#94a3b8">{b.s}</text>
            {i < 3 && <line x1={b.x + 108} y1={41} x2={b.x + 119} y2={41} stroke="#f59e0b" strokeWidth="1.4" markerEnd="url(#m3Arrow)" />}
          </g>
        ))}
        <rect x="6" y="76" width="447" height="28" rx="6" fill="rgba(245,158,11,0.12)" stroke="#f59e0b" strokeWidth="1" />
        <text x="230" y="94" textAnchor="middle" fontSize="8.2" fontWeight="bold" fill="#fde68a">
          GATE: HYPOTHESIS_ONLY — Always Validate High-Priority Hits With Wet-Lab Assays
        </text>
      </svg>
    </div>

    <div className="space-y-2">
      {M3_STEPS.map((st) => (
        <div key={st.num} className="rounded-xl bg-[#0D1424]/85 border border-white/10 p-2.5 flex items-start gap-2.5">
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

    <div className="rounded-xl bg-[#070B14]/85 border border-white/10 p-3 space-y-1 text-[11px] text-slate-300">
      <div className="font-semibold text-white">Interpreting Module 3 Readouts</div>
      <div><strong className="text-amber-300">ΔG Proxy (kcal/mol):</strong> More negative values indicate stronger predicted binding — compare relative deltas (ΔΔG) across isoforms rather than treating raw numbers as exact experimental Kd.</div>
      <div><strong className="text-emerald-300">Cluster RMSD &amp; Convergence:</strong> Lower RMSD (&lt;2.0 Å) and higher convergence indicate consistent pose clustering.</div>
      <div><strong className="text-sky-300">Confidence Tier:</strong> Experimental PDB/co-crystal structures rate higher than AlphaFold/homology models. Always inspect active-site pLDDT scores on predicted models.</div>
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
  const isModule2 = meta.id === 2;
  const isModule3 = meta.id === 3;
  const hasGuidebook = isModule1 || isModule2 || isModule3;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full ${hasGuidebook ? 'max-w-lg' : 'max-w-md'} bg-[#0B1120] h-full shadow-2xl border-l border-white/15 flex flex-col text-slate-100`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#070B14]/90">
          <div className="flex items-center gap-2 text-white font-semibold">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <span>
              {isModule1
                ? 'Module 1 Guidebook'
                : isModule2
                  ? 'Module 2 Guidebook'
                  : isModule3
                    ? 'Module 3 Guidebook'
                    : 'Formula & Guideline'}
            </span>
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

          {!hasGuidebook && meta.formulaLatex && (
            <div className="bg-[#070B14] border border-amber-400/25 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
                <Calculator className="w-4 h-4" />
                <span>{meta.formulaTitle}</span>
              </div>
              <pre className="text-xs font-mono whitespace-pre-wrap text-emerald-300 leading-relaxed">
                {meta.formulaLatex}
              </pre>
            </div>
          )}

          <div className="bg-white/[0.04] border border-white/10 rounded-xl p-4 space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Overview
            </h4>
            <p className="text-xs text-slate-200 leading-relaxed">{meta.guideline}</p>
          </div>

          {isModule1 && <Module1Guidebook />}
          {isModule2 && <Module2Guidebook />}
          {isModule3 && <Module3Guidebook />}

          <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl p-3.5 flex gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-amber-100/90 leading-relaxed">
              <strong>Transparency Note:</strong> Results are generated using 19Bench’s structured
              evaluation framework with clear confidence indicators and external verification links.
              Always confirm final claims against primary literature before publication.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
