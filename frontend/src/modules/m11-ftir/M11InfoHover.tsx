import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M11InfoEntry {
  title: string;
  category: string;
  formula?: string;
  meaning: string;
  guideline: string;
}

export const M11_INFO_CATALOG: Record<string, M11InfoEntry> = {
  sec1_tab: {
    title: 'Section 1 — Predictive FTIR',
    category: 'Pre-Acquisition',
    formula: 'ν̃ = (1 / 2πc) · √(k / μ)',
    meaning: 'Predicts the 4000 → 400 cm⁻¹ vibrational IR spectrum from drug name, novel SMILES, or Module 2 ligand with functional-group highlights and wavenumber-by-wavenumber behavior.',
    guideline: 'Tagged ESTIMATED / SIMULATED — confirm exact band positions on an ATR or KBr FTIR spectrometer.',
  },
  sec2_tab: {
    title: 'Section 2 — CSV Upload & Peak Match',
    category: 'Wet-Lab FTIR',
    formula: 'A = log₁₀(100 / %T)',
    meaning: 'Upload any .csv/.txt FTIR spectrum to auto-detect peaks, classify functional groups, and compute exact 1-to-1 spectral match (%) vs. your predicted molecule.',
    guideline: 'Supports both %Transmittance and Absorbance modes automatically.',
  },
  sec3_tab: {
    title: 'Section 3 — FTIR Image Digitizer (CV/ML)',
    category: 'Vision-ML Extraction',
    meaning: 'Upload a screenshot or photo of any FTIR graph. Local computer-vision pixel tracking extracts the wavenumber/%T curve and runs full functional-group detection & exact match scoring.',
    guideline: 'Switch between Dark Curve and Colored Curve polarity for cleanest extraction.',
  },
  sec4_tab: {
    title: 'Section 4 — Formula & IR Table Guide',
    category: 'Reference',
    meaning: 'Complete IR correlation wavenumber table, Hooke’s law vibrational physics, and step-by-step operating workflow.',
    guideline: 'Review diagnostic functional-group vs. fingerprint regions before interpreting overlaps.',
  },
  ftir_graph: {
    title: 'Highlighted FTIR Spectrum',
    category: '4000 → 400 cm⁻¹',
    meaning: 'Plotted with standard FTIR convention: high wavenumber (O–H/N–H/C–H) on the LEFT, fingerprint region (1500–400 cm⁻¹) on the RIGHT. Shaded bands highlight functional groups.',
    guideline: 'Export high-DPI PNG for lab reports, manuscripts, or regulatory filings.',
  },
  match_verdict: {
    title: '1-to-1 Spectral Match Verdict',
    category: 'Identity Check',
    meaning: 'Matches each predicted vibrational band to the closest measured peak within ±45 cm⁻¹ without double-counting, reporting exact wavenumber shifts (Δν).',
    guideline: 'Shifts of ±5–20 cm⁻¹ often indicate H-bonding, polymorphism, or excipient interaction.',
  },
};

export const M11InfoHoverLayer: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const [entry, setEntry] = useState<M11InfoEntry | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    const el = boxRef.current;
    if (!el) return;
    const { x, y } = pointerRef.current;
    const w = 315;
    const h = el.offsetHeight || 145;
    const pad = 16;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = x + pad;
    let top = y + pad;
    if (left + w > vw - 10) left = Math.max(10, x - w - pad);
    if (top + h > vh - 10) top = Math.max(10, y - h - pad);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    el.style.opacity = '1';
  };

  useEffect(() => {
    if (!enabled) {
      activeKeyRef.current = null;
      setEntry(null);
      return;
    }
    const schedule = () => {
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        applyPosition();
      });
    };
    const onMove = (e: MouseEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      const host = (e.target as HTMLElement | null)?.closest?.('[data-m11-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m11-info') || null;
      const next = key ? M11_INFO_CATALOG[key] || null : null;
      if (!next || !key) {
        if (activeKeyRef.current !== null) {
          activeKeyRef.current = null;
          setEntry(null);
        }
        return;
      }
      if (activeKeyRef.current !== key) {
        activeKeyRef.current = key;
        setEntry(next);
      }
      schedule();
    };
    const onLeave = () => {
      if (activeKeyRef.current !== null) {
        activeKeyRef.current = null;
        setEntry(null);
      }
    };
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('scroll', onLeave, { passive: true, capture: true });
    return () => {
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('scroll', onLeave, true);
    };
  }, [enabled]);

  useEffect(() => {
    if (!entry) return;
    const id = window.requestAnimationFrame(applyPosition);
    return () => window.cancelAnimationFrame(id);
  }, [entry]);

  if (!enabled || !entry || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={boxRef}
      className="fixed left-0 top-0 z-[9999] pointer-events-none rounded-lg border shadow-2xl p-3 space-y-1.5 text-[11px] leading-snug"
      style={{
        width: 315,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderColor: '#0284C7',
        opacity: 0,
        willChange: 'transform',
        transform: 'translate3d(-9999px, -9999px, 0)',
      }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
        <span className="font-bold text-[11.5px]" style={{ color: '#0F172A' }}>{entry.title}</span>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 shrink-0">
          {entry.category}
        </span>
      </div>
      {entry.formula && (
        <div
          className="font-mono text-[10px] px-2 py-1 rounded border"
          style={{ backgroundColor: '#F1F5F9', color: '#0369A1', borderColor: '#CBD5E1' }}
        >
          {entry.formula}
        </div>
      )}
      <div style={{ color: '#1E293B' }}>{entry.meaning}</div>
      <div style={{ color: '#047857' }}>
        <strong>Guideline:</strong> {entry.guideline}
      </div>
    </div>,
    document.body
  );
};
