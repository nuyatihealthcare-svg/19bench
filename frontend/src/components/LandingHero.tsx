import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  FlaskConical,
  Layers,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';

interface LandingHeroProps {
  onEnterLab: (withSample: boolean, researcherName?: string, initialStep?: number) => void;
}

const PHASES = [
  {
    phase: '1. Discovery & CADD',
    steps: [
      { id: 1, name: 'Problem & Scope Validator' },
      { id: 2, name: 'SMILES 2D/3D Viewer' },
      { id: 3, name: 'Molecular Docking Queue' },
      { id: 4, name: 'Virtual Toxicity Screener' },
    ],
  },
  {
    phase: '2. Preformulation & DOE',
    steps: [
      { id: 5, name: 'Solubility & Unit Conv.' },
      { id: 6, name: 'Compatibility Matrix' },
      { id: 7, name: 'DOE ANOVA Analyzer' },
      { id: 8, name: 'Nano Batch Calculator' },
    ],
  },
  {
    phase: '3. Analytical & Characterization',
    steps: [
      { id: 9, name: 'Calibration & LOD/LOQ' },
      { id: 10, name: 'R² & Residual Diagnostics' },
      { id: 11, name: 'FTIR Peak Analyzer' },
      { id: 12, name: 'DSC Thermogram' },
      { id: 13, name: 'Particle Size & PDI' },
    ],
  },
  {
    phase: '4. Kinetics, Sim & Export',
    steps: [
      { id: 14, name: 'Dissolution Kinetics (f₁/f₂)' },
      { id: 15, name: 'Disintegration Simulator' },
      { id: 16, name: 'Dissolution Simulator' },
      { id: 17, name: 'Origin-Style Charts' },
      { id: 18, name: 'Tables & SVG/PNG Builder' },
      { id: 19, name: 'Quotes & Audit Ledger' },
    ],
  },
];

export const LandingHero: React.FC<LandingHeroProps> = ({ onEnterLab }) => {
  const [showSignIn, setShowSignIn] = useState(false);
  const [name, setName] = useState('Dr. Paras Chavan');
  const [email, setEmail] = useState('nuyatihealthcare@gmail.com');
  const [lab, setLab] = useState('Nuyati Formulation Lab');

  const [tilt, setTilt] = useState({ rx: 2, ry: -6 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 8, ry: x * 10 });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 2, ry: -6 });
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('19bench_researcher', JSON.stringify({ name, email, lab }));
    onEnterLab(true, name);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#070B14] text-slate-50 relative overflow-x-hidden">
      <div className="midnight-amber-bg" />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 lab-glass">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo-19bench.png"
              alt="19Bench Emblem"
              className="w-9 h-9 object-contain drop-shadow-[0_0_14px_rgba(245,158,11,0.45)]"
            />
            <div>
              <div className="text-base font-display font-extrabold tracking-tight text-white">19Bench</div>
              <div className="text-[11px] text-slate-400">Formulation &amp; Analytical AI</div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-slate-300">
            {[
              { label: 'Workflow', href: '#workflow-strip' },
              { label: 'Modules', href: '#workflow-strip' },
              { label: 'Pricing', action: () => onEnterLab(true) },
              { label: 'Docs', action: () => onEnterLab(true) },
            ].map((item) =>
              item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  className="relative py-1 hover:text-amber-400 transition after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[1.5px] after:bg-amber-400 hover:after:w-full after:transition-all"
                >
                  {item.label}
                </a>
              ) : (
                <button
                  key={item.label}
                  onClick={item.action}
                  className="relative py-1 hover:text-amber-400 transition after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[1.5px] after:bg-amber-400 hover:after:w-full after:transition-all"
                >
                  {item.label}
                </button>
              )
            )}
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSignIn(true)}
              className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 text-xs font-semibold text-slate-200 hover:border-amber-500/40 hover:text-white transition"
            >
              Sign In
            </button>
            <button
              onClick={() => onEnterLab(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold shadow-[0_0_22px_rgba(245,158,11,0.4)] hover:translate-x-0.5 hover:shadow-[0_0_28px_rgba(245,158,11,0.6)] transition-all"
            >
              Launch Workbench <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Split 2-Column Hero */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 pt-10 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Column */}
        <div className="lg:col-span-6 space-y-6">
          <div className="animate-fade-up inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>19-Step Deterministic Pharmacy &amp; Formulation OS</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.06]">
            <span className="block text-white animate-fade-up" style={{ animationDelay: '80ms' }}>
              One Bench.
            </span>
            <span
              className="block bg-gradient-to-r from-[#F59E0B] to-[#FB923C] bg-clip-text text-transparent animate-fade-up"
              style={{ animationDelay: '160ms' }}
            >
              19 Modules.
            </span>
            <span className="block text-white animate-fade-up" style={{ animationDelay: '240ms' }}>
              Zero Guesswork.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed animate-fade-up" style={{ animationDelay: '300ms' }}>
            From problem framing, SMILES, docking, and DOE to FTIR/DSC, particle sizing, dissolution
            kinetics, and publication-ready figures—all synced to a single{' '}
            <code className="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-amber-300 font-mono text-xs">
              Experiment_ID
            </code>{' '}
            ledger.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1 animate-fade-up" style={{ animationDelay: '360ms' }}>
            <button
              onClick={() => onEnterLab(true, undefined, 1)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-sm font-bold shadow-[0_0_28px_rgba(245,158,11,0.45)] hover:shadow-[0_0_36px_rgba(245,158,11,0.65)] transition-all"
            >
              <FlaskConical className="w-4 h-4" /> Enter Lab with Demo Data
            </button>
            <button
              onClick={() => setShowSignIn(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/10 bg-[#0D1424]/85 text-slate-200 text-sm font-semibold hover:border-amber-500/40 transition"
            >
              <UserCheck className="w-4 h-4 text-blue-400" /> Researcher Sign In
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3.5 pt-3 max-w-lg animate-fade-up" style={{ animationDelay: '420ms' }}>
            <div className="lab-glass-card rounded-xl p-3.5">
              <Layers className="w-4 h-4 text-amber-400 mb-1.5" />
              <div className="text-lg font-display font-extrabold text-white">19</div>
              <div className="text-[11px] text-slate-400">Synced Modules</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3.5">
              <Cpu className="w-4 h-4 text-blue-400 mb-1.5" />
              <div className="text-lg font-display font-extrabold text-white">100%</div>
              <div className="text-[11px] text-slate-400">Deterministic Math</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-lg font-display font-extrabold text-white">ICH/USP</div>
              <div className="text-[11px] text-slate-400">Built-in Gates</div>
            </div>
          </div>
        </div>

        {/* Right Column: Crisp 3D Hero Preview Image */}
        <div className="lg:col-span-6 flex items-center justify-center" style={{ perspective: '1400px' }}>
          <div
            ref={cardRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            className="w-full max-w-[600px] transition-transform duration-500"
            style={{
              transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <img
              src="/hero-preview.jpg"
              alt="19Bench 3D DOE Surface Optimization, ANOVA Diagnostics, and Live SVG Export Preview"
              className="w-full h-auto rounded-2xl shadow-[0_30px_80px_-15px_rgba(0,0,0,0.9),0_0_50px_rgba(245,158,11,0.16)] border border-white/10"
            />
          </div>
        </div>
      </main>

      {/* Below-the-fold: 5-Phase Horizontal 19-Step Interactive Strip */}
      <section id="workflow-strip" className="relative z-10 max-w-7xl w-full mx-auto px-6 py-12 border-t border-white/10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-xs font-mono text-amber-400 uppercase tracking-wider">End-to-End Architecture</div>
            <h2 className="text-2xl font-display font-bold text-white mt-1">
              Explore All 19 Synced Modules
            </h2>
          </div>
          <button
            onClick={() => onEnterLab(true)}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
          >
            Open Full Workbench <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PHASES.map((group) => (
            <div key={group.phase} className="lab-glass-card rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-amber-400">{group.phase}</div>
              <div className="space-y-1.5">
                {group.steps.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => onEnterLab(true, undefined, st.id)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-amber-500/15 border border-white/5 hover:border-amber-500/30 text-xs text-slate-200 flex items-center justify-between transition"
                  >
                    <span className="truncate">
                      <span className="font-mono text-slate-400 mr-1.5">{st.id}.</span>
                      {st.name}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 text-xs text-slate-500 flex flex-wrap justify-between gap-2 border-t border-white/5">
        <span>19Bench · Pharmacy, Formulation &amp; Science Workbench</span>
        <span className="font-mono">EXP_ID Ledger · CSV / JSON / Word / SVG / PNG</span>
      </footer>

      {/* Researcher Sign-In Modal */}
      {showSignIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form onSubmit={handleSignIn} className="lab-glass-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-display font-bold text-white">Researcher Sign In</h2>
              <button type="button" onClick={() => setShowSignIn(false)} className="text-xs text-slate-400 hover:text-white">
                Close
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Researcher Name</label>
              <input className="w-full px-3 py-2 rounded-lg text-sm border" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
              <input type="email" className="w-full px-3 py-2 rounded-lg text-sm border" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Lab / Institution</label>
              <input className="w-full px-3 py-2 rounded-lg text-sm border" value={lab} onChange={(e) => setLab(e.target.value)} />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-sm font-bold shadow-[0_0_20px_rgba(245,158,11,0.4)]"
            >
              Sign In &amp; Enter 19Bench
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
