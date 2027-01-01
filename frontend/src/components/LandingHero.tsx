import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  IndianRupee,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  PASS_PLANS,
  detectDefaultCurrency,
  type PassCurrency,
} from '../services/passService';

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
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [institute, setInstitute] = useState('');
  const [designation, setDesignation] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [currency, setCurrency] = useState<PassCurrency>(() => detectDefaultCurrency());

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim() || !institute.trim() || !designation.trim()) {
      setAuthError('Please fill in all required researcher details.');
      return;
    }
    if (pin.length < 8) {
      setAuthError('Password / PIN must be at least 8 characters.');
      return;
    }
    setAuthError('');
    let pinDigest = '';
    try {
      const data = new TextEncoder().encode(pin);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      pinDigest = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      pinDigest = `len:${pin.length}`;
    }
    localStorage.setItem(
      '19bench_researcher',
      JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        institute: institute.trim(),
        designation: designation.trim(),
        pinHash: pinDigest,
        signedInAt: new Date().toISOString(),
      })
    );
    setShowSignIn(false);
    onEnterLab(true, name.trim());
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#05080f] text-slate-50 relative overflow-x-clip">
      <div className="template-bg-flow" />
      <div className="orb-orange" />
      <div className="orb-yellow" />
      <div className="orb-white" />
      <div className="orb-darkblue" />
      <div className="orb-black" />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-40 lab-glass">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo-19bench.png"
              alt="19Bench Emblem"
              className="w-12 h-12 object-contain drop-shadow-[0_4px_18px_rgba(245,158,11,0.55)] hover:scale-105 transition-transform"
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
              { label: 'Pricing', href: '#pricing-section' },
              { label: 'Docs', href: '/legal.html' },
            ].map((item) =>
              item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  className="relative py-1 hover:text-amber-400 transition after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[1.5px] after:bg-amber-400 hover:after:w-full after:transition-all"
                >
                  {item.label}
                </a>
              ) : null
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
              onClick={() => setShowSignIn(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold shadow-[0_0_22px_rgba(245,158,11,0.4)] hover:translate-x-0.5 hover:shadow-[0_0_28px_rgba(245,158,11,0.6)] transition-all"
            >
              Launch Workbench <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Split 2-Column Hero — fitted cleanly above the fold */}
      <main className="relative z-10 max-w-7xl w-full mx-auto px-6 pt-4 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="animate-fade-up inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs font-semibold shadow-[0_0_20px_rgba(245,158,11,0.2)]">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>19-Step Deterministic Pharmacy &amp; Formulation OS</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.04]">
            <span className="block text-white animate-fade-up drop-shadow-[0_2px_16px_rgba(255,255,255,0.18)]" style={{ animationDelay: '80ms' }}>
              One Bench.
            </span>
            <span
              className="block bg-gradient-to-r from-[#F59E0B] via-[#FDE68A] to-[#FB923C] bg-clip-text text-transparent animate-fade-up animate-shimmer-text drop-shadow-[0_0_28px_rgba(245,158,11,0.35)]"
              style={{ animationDelay: '160ms' }}
            >
              19 Modules.
            </span>
            <span className="block text-white animate-fade-up drop-shadow-[0_2px_16px_rgba(255,255,255,0.18)]" style={{ animationDelay: '240ms' }}>
              Zero Guesswork.
            </span>
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-200/90 max-w-md leading-relaxed animate-fade-up" style={{ animationDelay: '300ms' }}>
            From problem framing, SMILES, docking, and DOE to FTIR/DSC, particle sizing, dissolution
            kinetics, and publication-ready figures—all synced to a single{' '}
            <code className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-amber-300 font-mono text-xs">
              Experiment_ID
            </code>{' '}
            ledger.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1 animate-fade-up" style={{ animationDelay: '360ms' }}>
            <button
              onClick={() => setShowSignIn(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-sm font-bold shadow-[0_0_28px_rgba(245,158,11,0.45)] hover:shadow-[0_0_38px_rgba(245,158,11,0.7)] hover:scale-[1.02] transition-all"
            >
              <UserCheck className="w-4 h-4" /> Researcher Sign In
            </button>
            <a
              href="#pricing-section"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-[#0D1424]/70 text-slate-100 text-sm font-semibold hover:border-amber-400/50 transition"
            >
              <Sparkles className="w-4 h-4 text-amber-400" /> View Pricing
            </a>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 max-w-md animate-fade-up" style={{ animationDelay: '420ms' }}>
            <div className="lab-glass-card rounded-xl p-3">
              <Layers className="w-4 h-4 text-amber-400 mb-1" />
              <div className="text-base font-display font-extrabold text-white">19</div>
              <div className="text-[11px] text-slate-400">Synced Modules</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3">
              <Cpu className="w-4 h-4 text-blue-400 mb-1" />
              <div className="text-base font-display font-extrabold text-white">100%</div>
              <div className="text-[11px] text-slate-400">Deterministic Math</div>
            </div>
            <div className="lab-glass-card rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1" />
              <div className="text-base font-display font-extrabold text-white">ICH/USP</div>
              <div className="text-[11px] text-slate-400">Built-in Gates</div>
            </div>
          </div>
        </div>

        {/* Right Column: 4 Criss-Crossed Overlapping Interactive Cards */}
        <div className="lg:col-span-7 flex items-center justify-center py-4">
          <div className="relative w-full max-w-[740px] h-[470px] sm:h-[510px]">
            {[
              {
                src: '/cards/card-4.webp?v=5',
                title: 'DOE Analyzer & Optimization',
                step: 7,
                pos: 'top-0 left-0 w-[50%] -rotate-2 z-10',
              },
              {
                src: '/cards/card-3.webp?v=5',
                title: 'Dissolution Kinetics & Similarity',
                step: 14,
                pos: 'top-2 right-0 w-[50%] rotate-2 z-20',
              },
              {
                src: '/cards/card-2.webp?v=5',
                title: 'FTIR & DSC Graph Analysis',
                step: 11,
                pos: 'bottom-2 left-2 w-[50%] rotate-2 z-20',
              },
              {
                src: '/cards/card-1.webp?v=5',
                title: 'Molecular Docking & Screening',
                step: 3,
                pos: 'bottom-0 right-2 w-[50%] -rotate-2 z-30',
              },
            ].map((card) => (
              <div
                key={card.src}
                onClick={() => onEnterLab(true, undefined, card.step)}
                className={`group absolute ${card.pos} cursor-pointer transition-all duration-300 ease-out hover:z-50 hover:scale-110 hover:rotate-0`}
              >
                <div className="relative rounded-2xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.75)] group-hover:shadow-[0_28px_70px_rgba(245,158,11,0.45)] transition-all">
                  <img
                    src={card.src}
                    alt={card.title}
                    className="w-full h-auto block select-none"
                  />
                </div>
                <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold shadow-lg">
                  <span>{card.title}</span>
                  <ArrowRight className="w-3 h-3" />
                </div>
              </div>
            ))}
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
            onClick={() => setShowSignIn(true)}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1"
          >
            Sign In to Open Workbench <ArrowRight className="w-3.5 h-3.5" />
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
                    onClick={() => setShowSignIn(true)}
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

      {/* Professional Prepaid Pricing Section */}
      <section
        id="pricing-section"
        className="relative z-10 max-w-7xl w-full mx-auto px-6 py-14 border-t border-white/10 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div className="max-w-xl">
            <div className="text-xs font-mono text-amber-400 uppercase tracking-wider">
              Transparent Prepaid Passes · No Auto-Renewal
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mt-1">
              Simple Pricing Built for Researchers &amp; Students
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
              Start with a full 48-hour free trial, then recharge only when you need exports and full workbench access.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-white/15 bg-[#0D1424]/80 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCurrency('INR')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                currency === 'INR'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5" /> India (INR)
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                currency === 'USD'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" /> International (USD)
            </button>
          </div>
        </div>

        {/* 48-Hour Free Trial Banner */}
        <div className="lab-glass-card rounded-2xl p-4 sm:p-5 mb-6 flex flex-wrap items-center justify-between gap-4 border border-amber-500/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">48-Hour Full-Access Free Trial</div>
              <div className="text-xs text-slate-300">
                Evaluate all 19 formulation, spectroscopic, kinetic &amp; publication modules before you pay anything. No credit card required.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowSignIn(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition"
          >
            Start Free Trial <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
          </button>
        </div>

        {/* 4 Pass Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PASS_PLANS.map((plan) => {
            const price = currency === 'INR' ? plan.inr : plan.usd;
            const sym = currency === 'INR' ? '₹' : '$';
            return (
              <div
                key={plan.code}
                className={`rounded-2xl p-5 flex flex-col justify-between border transition ${
                  plan.highlight
                    ? 'bg-gradient-to-b from-amber-500/15 to-[#0D1424]/90 border-amber-400/70 shadow-[0_0_32px_rgba(245,158,11,0.18)]'
                    : 'lab-glass-card border-white/10 hover:border-amber-400/40'
                }`}
              >
                <div>
                  <span
                    className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                      plan.highlight
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/10 text-sky-300 border border-white/10'
                    }`}
                  >
                    {plan.badge}
                  </span>
                  <h3 className="text-base font-display font-bold text-white mt-3">
                    {plan.name}
                  </h3>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-display font-extrabold text-white">
                      {sym}{price}
                    </span>
                    <span className="text-xs text-slate-400">/ {plan.days} days</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    One-time recharge · No auto-debit
                  </p>
                  <ul className="mt-4 space-y-2.5">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-slate-200">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSignIn(true)}
                  className={`mt-5 w-full py-2.5 rounded-xl text-xs font-bold transition ${
                    plan.highlight
                      ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 hover:shadow-[0_0_24px_rgba(245,158,11,0.45)]'
                      : 'bg-white hover:bg-slate-200 text-slate-950'
                  }`}
                >
                  Choose {plan.name}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Secured by Razorpay · {currency === 'INR' ? 'UPI, RuPay, Visa, Mastercard, NetBanking' : 'International Visa, Mastercard, Amex'}
          </span>
          <span>
            {currency === 'INR' ? 'Made in India · Student-First Pricing' : 'Founding Launch Pricing · Instant Activation'}
          </span>
        </div>
      </section>

      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
        <span>19Bench · Pharmacy, Formulation &amp; Science Workbench</span>
        <div className="flex flex-wrap items-center gap-4">
          <a href="/legal.html#privacy" className="hover:text-white transition">Privacy</a>
          <a href="/legal.html#terms" className="hover:text-white transition">Terms</a>
          <a href="/legal.html#refund" className="hover:text-white transition">Refunds</a>
          <a href="/legal.html#contact" className="hover:text-white transition">Contact</a>
          <span className="hidden sm:inline font-mono text-slate-500">EXP_ID Ledger</span>
        </div>
      </footer>

      {/* Researcher Sign-In Modal */}
      {showSignIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <form onSubmit={handleSignIn} className="lab-glass-card rounded-2xl p-6 max-w-lg w-full space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-lg font-display font-bold text-white">Researcher Sign In</h2>
                <p className="text-[11px] text-slate-400">Create or access your 19Bench researcher profile</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSignIn(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {authError && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  className="w-full px-3 py-2 rounded-lg text-sm border"
                  placeholder="Dr. Paras Chavan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email-ID *</label>
                <input
                  type="email"
                  className="w-full px-3 py-2 rounded-lg text-sm border"
                  placeholder="researcher@institute.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Phone Number *</label>
                <input
                  type="tel"
                  className="w-full px-3 py-2 rounded-lg text-sm border"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Designation *</label>
                <input
                  className="w-full px-3 py-2 rounded-lg text-sm border"
                  placeholder="PhD Scholar / Formulation Scientist"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Name of Institute *</label>
              <input
                className="w-full px-3 py-2 rounded-lg text-sm border"
                placeholder="National Institute of Pharmaceutical Education & Research"
                value={institute}
                onChange={(e) => setInstitute(e.target.value)}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-300">
                  Set Password / PIN * <span className="text-slate-400 font-normal">(min 8 characters)</span>
                </label>
                <span className={`text-[11px] font-mono ${pin.length >= 8 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {pin.length}/8+
                </span>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPin ? 'text' : 'password'}
                  minLength={8}
                  className="w-full pl-9 pr-10 py-2 rounded-lg text-sm border"
                  placeholder="Enter at least 8 characters"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                  aria-label={showPin ? 'Hide password' : 'Show password'}
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-sm font-bold shadow-[0_0_20px_rgba(245,158,11,0.4)] hover:shadow-[0_0_28px_rgba(245,158,11,0.6)] transition"
            >
              Sign In &amp; Enter 19Bench
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
