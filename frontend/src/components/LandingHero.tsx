import React, { useState } from 'react';
import { ArrowRight, FlaskConical, ShieldCheck, Sparkles, UserCheck, Layers, Cpu } from 'lucide-react';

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

      {/* Top Nav */}
      <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/95 p-1 flex items-center justify-center shadow-[0_6px_24px_rgba(249,115,22,0.5),inset_0_1px_1px_rgba(255,255,255,0.9)] ring-1 ring-[#f97316]/40">
            <img src="/logo-19bench.png" alt="19Bench Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-[#e7d3b5]">19Bench</div>
            <div className="text-[11px] text-[#8b9bb4]">Formulation &amp; Analytical AI</div>
          </div>
        </div>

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
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f97316]/15 border border-[#f97316]/35 text-[#fed7aa] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-[#fb923c]" />
            <span>19-Step Deterministic Pharmacy &amp; Formulation OS</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#f5f0e8]">
            One Bench.{' '}
            <span className="bg-gradient-to-r from-[#f97316] via-[#e7d3b5] to-[#38bdf8] bg-clip-text text-transparent">
              19 Modules.
            </span>
            <br />
            Zero Guesswork.
          </h1>

          <p className="text-sm sm:text-base text-[#cbd5e1] max-w-xl leading-relaxed">
            From problem framing, SMILES, docking, and DOE to FTIR/DSC, particle sizing, dissolution
            kinetics, and publication-ready figures—all synced to a single{' '}
            <code className="text-[#38bdf8] font-mono">Experiment_ID</code> ledger.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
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

          <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg">
            <div className="lab-glass-card rounded-xl p-3">
              <Layers className="w-4 h-4 text-[#fb923c] mb-1" />
              <div className="text-lg font-bold text-[#e7d3b5]">19</div>
              <div className="text-[11px] text-[#8b9bb4]">Synced Modules</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3">
              <Cpu className="w-4 h-4 text-[#38bdf8] mb-1" />
              <div className="text-lg font-bold text-[#e7d3b5]">100%</div>
              <div className="text-[11px] text-[#8b9bb4]">Deterministic Math</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1" />
              <div className="text-lg font-bold text-[#e7d3b5]">ICH/USP</div>
              <div className="text-[11px] text-[#8b9bb4]">Built-in Gates</div>
            </div>
          </div>
        </div>

        {/* 3D Animated Orbital Lab Graphic */}
        <div className="lg:col-span-5 flex items-center justify-center">
          <div className="relative w-72 h-72 sm:w-88 sm:h-88 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#f97316]/25 via-transparent to-[#0ea5e9]/25 blur-2xl animate-pulse" />
            <svg viewBox="0 0 320 320" className="w-full h-full drop-shadow-[0_0_30px_rgba(249,115,22,0.25)]">
              <defs>
                <linearGradient id="ringAmber" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              {/* Outer orbital ring */}
              <g className="origin-center animate-[spin_28s_linear_infinite]">
                <ellipse cx="160" cy="160" rx="132" ry="52" fill="none" stroke="url(#ringAmber)" strokeWidth="1.5" strokeOpacity="0.65" transform="rotate(-24 160 160)" />
                <circle cx="42" cy="112" r="5" fill="#fb923c" />
                <circle cx="278" cy="208" r="5" fill="#38bdf8" />
              </g>
              {/* Second orbital ring */}
              <g className="origin-center animate-[spin_20s_linear_infinite_reverse]">
                <ellipse cx="160" cy="160" rx="120" ry="46" fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.5" transform="rotate(32 160 160)" />
                <circle cx="255" cy="98" r="4.5" fill="#e7d3b5" />
              </g>
              {/* Inner ultra-3D logo medallion */}
              <circle cx="160" cy="160" r="60" fill="#ffffff" fillOpacity="0.96" stroke="#f97316" strokeWidth="2.5" strokeOpacity="0.85" />
              <image href="/logo-19bench.png" x="112" y="112" width="96" height="96" preserveAspectRatio="xMidYMid meet" />
            </svg>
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
