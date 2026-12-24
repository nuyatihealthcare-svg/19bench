import React, { useState } from 'react';
import {
  ArrowRight,
  Download,
  FileText,
  FlaskConical,
  Layers,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Cpu,
} from 'lucide-react';

interface LandingHeroProps {
  onEnterLab: (withSample: boolean, researcherName?: string) => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ onEnterLab }) => {
  const [showSignIn, setShowSignIn] = useState(false);
  const [name, setName] = useState('Dr. Paras Chavan');
  const [email, setEmail] = useState('nuyatihealthcare@gmail.com');
  const [lab, setLab] = useState('Nuyati Formulation Lab');

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('19bench_researcher', JSON.stringify({ name, email, lab }));
    onEnterLab(true, name);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#05080f] text-[#f5f0e8] relative overflow-hidden">
      <div className="lab-mesh-bg" />
      <div className="lab-grain-overlay" />

      {/* Top Navigation */}
      <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/95 p-1 flex items-center justify-center shadow-[0_6px_24px_rgba(249,115,22,0.5),inset_0_1px_1px_rgba(255,255,255,0.9)] ring-1 ring-[#f97316]/40">
            <img src="/logo-19bench.png" alt="19Bench Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-[#f5f0e8]">19Bench</div>
            <div className="text-[11px] text-[#8b9bb4]">Formulation &amp; Analytical AI</div>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#cbd5e1]">
          <button onClick={() => onEnterLab(true)} className="hover:text-[#f59e0b] transition">Workflow</button>
          <button onClick={() => onEnterLab(true)} className="hover:text-[#f59e0b] transition">Modules</button>
          <button onClick={() => onEnterLab(true)} className="hover:text-[#f59e0b] transition">Pricing</button>
          <button onClick={() => onEnterLab(true)} className="hover:text-[#f59e0b] transition">Docs</button>
        </nav>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowSignIn(true)}
            className="px-4 py-2 rounded-xl border border-[#e7d3b5]/25 text-xs font-semibold text-[#e7d3b5] hover:bg-white/5 transition"
          >
            Sign In
          </button>
          <button
            onClick={() => onEnterLab(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-xs font-semibold shadow-[0_0_20px_rgba(249,115,22,0.45)] hover:from-[#f97316] hover:to-[#fbbf24] transition"
          >
            Launch Workbench <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[#fed7aa] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-[#fb923c]" />
            <span>19-Step Deterministic Pharmacy &amp; Formulation OS</span>
          </div>

          <h1
            className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06] text-[#f5f0e8]"
            style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", serif' }}
          >
            One Bench.
            <br />
            <span className="text-[#f59e0b]">19 Modules.</span>
            <br />
            Zero Guesswork.
          </h1>

          <p className="text-sm sm:text-base text-[#cbd5e1] max-w-lg leading-relaxed">
            From problem framing, SMILES, docking, and DOE to FTIR/DSC, particle sizing, dissolution
            kinetics, and publication-ready figures—all synced to a single{' '}
            <code className="text-[#e7d3b5] font-mono">Experiment_ID</code> ledger.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => onEnterLab(true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-sm font-bold shadow-[0_0_28px_rgba(249,115,22,0.5)] hover:from-[#f97316] hover:to-[#fbbf24] transition"
            >
              <FlaskConical className="w-4 h-4" /> Enter Lab with Demo Data
            </button>
            <button
              onClick={() => setShowSignIn(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#e7d3b5]/25 bg-white/5 text-[#e7d3b5] text-sm font-semibold hover:bg-white/10 transition"
            >
              <UserCheck className="w-4 h-4 text-[#38bdf8]" /> Researcher Sign In
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3.5 pt-3 max-w-lg">
            <div className="lab-glass-card rounded-xl p-3.5">
              <Layers className="w-4 h-4 text-[#fb923c] mb-1.5" />
              <div className="text-lg font-bold text-[#f5f0e8]">19</div>
              <div className="text-[11px] text-[#8b9bb4]">Synced Modules</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3.5">
              <Cpu className="w-4 h-4 text-[#38bdf8] mb-1.5" />
              <div className="text-lg font-bold text-[#f5f0e8]">100%</div>
              <div className="text-[11px] text-[#8b9bb4]">Deterministic Math</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-lg font-bold text-[#f5f0e8]">ICH/USP</div>
              <div className="text-[11px] text-[#8b9bb4]">Built-in Gates</div>
            </div>
          </div>
        </div>

        {/* Right Column: 3D Perspective Tilted Workbench Preview */}
        <div className="lg:col-span-6 flex items-center justify-center" style={{ perspective: '1200px' }}>
          <div
            className="w-full max-w-[560px] lab-glass-card rounded-2xl overflow-hidden border border-[#e7d3b5]/20 shadow-[0_28px_70px_-15px_rgba(0,0,0,0.85),0_0_40px_rgba(249,115,22,0.12)] transition-transform duration-500 hover:rotate-y-0"
            style={{ transform: 'rotateY(-7deg) rotateX(2deg)' }}
          >
            {/* Window Title Bar */}
            <div className="px-4 py-2.5 bg-[#080d18]/90 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-[11px] font-semibold text-[#e7d3b5] bg-white/5 px-2.5 py-0.5 rounded-md border border-white/10">
                  19Bench Workbench
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-white/15 text-[#cbd5e1]">
                  <Download className="w-2.5 h-2.5" /> Export SVG
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-white/15 text-[#cbd5e1]">
                  <FileText className="w-2.5 h-2.5" /> Download Report
                </span>
              </div>
            </div>

            <div className="p-4 space-y-3 bg-[#060a14]/90">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                EXP-2026-CUR-SLN-01
              </div>

              {/* Dissolution Kinetics Card */}
              <div className="rounded-xl bg-[#0a1120]/90 border border-white/10 p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#e7d3b5] mb-1">
                  <span>Dissolution Kinetics</span>
                  <span className="text-[10px] font-mono text-[#38bdf8]">f₂ = 72.4</span>
                </div>
                <svg viewBox="0 0 420 110" className="w-full h-24">
                  <line x1="28" y1="12" x2="28" y2="92" stroke="#334155" strokeWidth="1" />
                  <line x1="28" y1="92" x2="390" y2="92" stroke="#334155" strokeWidth="1" />
                  <path d="M 28 92 Q 110 38, 340 20" fill="none" stroke="#38bdf8" strokeWidth="2" />
                  <path d="M 28 92 Q 130 48, 340 28" fill="none" stroke="#f97316" strokeWidth="2" />
                  <path d="M 28 92 Q 150 62, 340 46" fill="none" stroke="#e7d3b5" strokeWidth="1.6" strokeOpacity="0.8" />
                  <text x="346" y="22" fontSize="8" fill="#38bdf8">Higuchi</text>
                  <text x="346" y="32" fontSize="8" fill="#f97316">Korsmeyer-Peppas</text>
                  <text x="346" y="48" fontSize="8" fill="#e7d3b5">First-Order</text>
                </svg>
              </div>

              {/* DOE ANOVA + 3D Surface */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0a1120]/90 border border-white/10 p-3">
                  <div className="text-[11px] font-semibold text-[#e7d3b5] mb-2">DOE ANOVA Summary</div>
                  <table className="w-full text-[10px] text-left text-[#cbd5e1]">
                    <thead className="text-[#8b9bb4] border-b border-white/10">
                      <tr>
                        <th className="pb-1">Source</th>
                        <th className="pb-1">F-val</th>
                        <th className="pb-1">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-white/5">
                        <td className="py-1">Model</td>
                        <td className="py-1 font-mono">23.86</td>
                        <td className="py-1 text-emerald-400">Significant</td>
                      </tr>
                      <tr>
                        <td className="py-1">Lack of Fit</td>
                        <td className="py-1 font-mono">1.28</td>
                        <td className="py-1 text-[#8b9bb4]">Not Sig.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-[#0a1120]/90 border border-white/10 p-3">
                  <div className="text-[11px] font-semibold text-[#e7d3b5] mb-1">3D Surface Optimization</div>
                  <svg viewBox="0 0 160 72" className="w-full h-16">
                    <path d="M 20 55 Q 80 12, 140 50" fill="rgba(249,115,22,0.18)" stroke="#f97316" strokeWidth="1.2" />
                    <path d="M 30 60 Q 80 22, 130 55" fill="rgba(56,189,248,0.15)" stroke="#38bdf8" strokeWidth="1.2" />
                    <path d="M 45 64 Q 80 34, 115 60" fill="none" stroke="#e7d3b5" strokeWidth="1" strokeOpacity="0.6" />
                  </svg>
                </div>
              </div>

              {/* FTIR Peak Snippet */}
              <div className="rounded-xl bg-[#0a1120]/90 border border-white/10 p-3">
                <div className="text-[11px] font-semibold text-[#e7d3b5] mb-1">FTIR Peak Snippet</div>
                <svg viewBox="0 0 420 64" className="w-full h-14">
                  <path
                    d="M 10 14 L 70 16 L 90 42 L 105 18 L 190 16 L 230 50 L 245 20 L 285 48 L 300 18 L 410 16"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.8"
                  />
                  <text x="215" y="60" fontSize="8" fill="#cbd5e1">1685 cm⁻¹ (C=O)</text>
                  <text x="295" y="60" fontSize="8" fill="#38bdf8">3420 cm⁻¹ (O-H)</text>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-4 text-xs text-[#8b9bb4] flex flex-wrap justify-between gap-2 border-t border-white/5">
        <span>19Bench · Pharmacy, Formulation &amp; Science Workbench</span>
        <span>EXP_ID Ledger · CSV / JSON / Word / SVG / PNG</span>
      </footer>

      {/* Researcher Sign-In Modal */}
      {showSignIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={handleSignIn} className="lab-glass-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#e7d3b5]">Researcher Sign In</h2>
              <button type="button" onClick={() => setShowSignIn(false)} className="text-xs text-[#8b9bb4] hover:text-white">
                Close
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#cbd5e1] mb-1">Researcher Name</label>
              <input className="w-full px-3 py-2 rounded-lg text-sm border" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#cbd5e1] mb-1">Email</label>
              <input type="email" className="w-full px-3 py-2 rounded-lg text-sm border" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#cbd5e1] mb-1">Lab / Institution</label>
              <input className="w-full px-3 py-2 rounded-lg text-sm border" value={lab} onChange={(e) => setLab(e.target.value)} />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white text-sm font-bold shadow-[0_0_20px_rgba(249,115,22,0.4)]"
            >
              Sign In &amp; Enter 19Bench
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
