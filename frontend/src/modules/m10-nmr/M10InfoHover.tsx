import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M10InfoEntry {
  title: string;
  category: string;
  formula?: string;
  meaning: string;
  guideline: string;
  flowTip?: string;
}

export const M10_INFO_CATALOG: Record<string, M10InfoEntry> = {
  sec1_tab: {
    title: 'Section 1 — Predictive ¹H / ¹³C Triage',
    category: 'Pre-Acquisition',
    meaning: 'Estimates approximate ¹H (0–16 ppm) and ¹³C (0–220 ppm) chemical shifts from a drug name, novel SMILES, or Module 2 ligand before running the spectrometer.',
    guideline: 'Always tagged ESTIMATED / SIMULATED (±0.3–0.8 ppm ¹H; ±3–10 ppm ¹³C). Never replaces experimental NMR or DFT calculations.',
  },
  sec2_tab: {
    title: 'Section 2 — Wet-Lab Peak List & qNMR',
    category: 'Analysis & Purity',
    formula: 'P_x = (I_x/I_s)·(N_s/N_x)·(M_x/M_s)·(m_s/m_x)·P_s',
    meaning: 'Flags residual solvent, water, and grease peaks (Fulmer et al. 2010), assigns chemical-shift regions, and computes USP ⟨761⟩ quantitative NMR (qNMR) purity.',
    guideline: 'Use D1 ≥ 5×T₁ relaxation delay and non-overlapping well-phased peaks for quantitative integration.',
  },
  sec3_tab: {
    title: 'Section 3 — Formula & Solvent Guide',
    category: 'Reference & SOP',
    meaning: 'Step-by-step NMR/qNMR workflow, chemical-shift tables, Fulmer deuterated solvent reference peaks, and practical acquisition pitfalls.',
    guideline: 'Check exchangeable OH/NH behavior before choosing CD₃OD or D₂O.',
  },
  nmr_spectrum: {
    title: 'Simulated / Measured Stick Spectrum',
    category: 'NMR Plot',
    meaning: 'Plotted with standard NMR chemical-shift convention: high δ (deshielded, downfield) on the LEFT, low δ (shielded, upfield) on the RIGHT.',
    guideline: 'Export high-DPI PNG for lab reports or Result PDF archiving.',
  },
  qnmr_card: {
    title: 'Quantitative NMR (qNMR) Purity',
    category: 'USP ⟨761⟩ / IUPAC',
    formula: 'P_x = (I_x/I_s)·(N_s/N_x)·(M_x/M_s)·(m_s/m_x)·P_s',
    meaning: 'Determines absolute % w/w purity of an analyte against a certified internal standard (e.g., maleic acid, DMSO₂, 1,3,5-trimethoxybenzene) without needing a matching analyte reference standard.',
    guideline: 'Typical API target: 95.0–102.0% w/w. Above 102% signals peak overlap or incomplete T₁ relaxation.',
  },
  peaks_table: {
    title: 'Peak Assignment & Impurity Flags',
    category: 'Spectral Diagnostics',
    meaning: 'Automatically differentiates analyte resonances from deuterated solvent residual peaks, H₂O/HOD, silicone/hydrocarbon grease, and trace processing solvents.',
    guideline: 'Never integrate flagged SOLVENT, WATER, or GREASE peaks in qNMR purity calculations.',
  },
};

export const M10InfoHoverLayer: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const [entry, setEntry] = useState<M10InfoEntry | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    const el = boxRef.current;
    if (!el) return;
    const { x, y } = pointerRef.current;
    const w = 315;
    const h = el.offsetHeight || 150;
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
      const host = (e.target as HTMLElement | null)?.closest?.('[data-m10-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m10-info') || null;
      const next = key ? M10_INFO_CATALOG[key] || null : null;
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
