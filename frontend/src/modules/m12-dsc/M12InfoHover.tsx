import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M12InfoEntry {
  title: string;
  category: string;
  formula?: string;
  body: string;
}

const INFO_MAP: Record<string, M12InfoEntry> = {
  sec1_tab: {
    title: '1. Predictive DSC Thermogram',
    category: 'Simulation',
    formula: 'HF(t) = Σ wᵢ · HFᵢ(t)',
    body: 'Simulates 25 → 350 °C heat-flow curves for single APIs, novel SMILES, or mass-weighted multi-sample mixtures (with Fox/Gordon–Taylor Tg and overlap alerts).',
  },
  sec2_tab: {
    title: '2. CSV Upload & Thermal Event Analyzer',
    category: 'Wet-Lab DSC',
    formula: 'ΔH = ∫ [HF − HF_base] dt',
    body: 'Loads benchtop DSC CSV/TXT files, applies optional baseline/smoothing/1st-derivative preprocessing, detects Onset/Peak/Endset & ΔH, runs 1-to-1 matching, and executes HQI library search.',
  },
  sec3_tab: {
    title: '3. Thermogram Image Digitizer',
    category: 'Vision-ML',
    body: 'Extracts heat-flow curves from uploaded DSC screenshots/photos, maps pixels onto Temperature (°C) × Heat Flow (mW/mg), and runs thermal event detection + HQI search.',
  },
  sec4_tab: {
    title: '4. Formulas & Guideline',
    category: 'Reference',
    body: 'Step-by-step DSC workflow, enthalpy integration ΔH, crystallinity %, Gordon–Taylor Tg, and USP ⟨891⟩ / ASTM E794 onset rules.',
  },
  dsc_graph: {
    title: 'DSC Thermogram Plot',
    category: '25 → 350 °C',
    body: 'X-axis: Temperature (°C). Y-axis: Normalized Heat Flow (mW/mg). Toggle Endo Down (USP/TA default) or Endo Up (PerkinElmer style). All curves export directly to PNG.',
  },
};

export const M12InfoHoverLayer: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const [entry, setEntry] = useState<M12InfoEntry | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    const el = boxRef.current;
    if (!el) return;
    const { x, y } = pointerRef.current;
    const w = 310;
    const h = el.offsetHeight || 130;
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
      const host = (e.target as HTMLElement | null)?.closest?.('[data-m12-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m12-info') || null;
      const next = key ? INFO_MAP[key] || null : null;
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
        width: 310,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderColor: '#DC2626',
        opacity: 0,
        willChange: 'transform',
        transform: 'translate3d(-9999px, -9999px, 0)',
      }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
        <span className="font-bold text-[11.5px]" style={{ color: '#0F172A' }}>{entry.title}</span>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-red-50 text-red-700 shrink-0">
          {entry.category}
        </span>
      </div>
      {entry.formula && (
        <div
          className="font-mono text-[10px] px-2 py-1 rounded border"
          style={{ backgroundColor: '#F1F5F9', color: '#991B1B', borderColor: '#CBD5E1' }}
        >
          {entry.formula}
        </div>
      )}
      <div className="text-[10.5px] leading-snug" style={{ color: '#334155' }}>{entry.body}</div>
    </div>,
    document.body
  );
};
