import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M13InfoEntry {
  title: string;
  category: string;
  formula?: string;
  body: string;
}

const INFO_MAP: Record<string, M13InfoEntry> = {
  spine_graph: {
    title: 'Canonical Log-Spaced Histogram Spine',
    category: '128 Bins · 1 nm → 1 mm',
    formula: 'q₃ ∝ d³·q₀   |   I ∝ d⁶·contrast·MieDamp',
    body: 'Every distribution (PBM, DLS, Laser Diffraction, NTA, and Microscopy) shares the exact same 128-bin log₁₀ grid so weighting conversions and overlays never drift.',
  },
  pbm_tab: {
    title: 'Population-Balance Model (PBM)',
    category: 'SIMULATED',
    formula: 'dN/dt = Growth + α·β_agg·N² − Breakage',
    body: 'Couples growth drift, Brownian + shear Smoluchowski aggregation, and sonication fragmentation directly on the canonical log spine with mass conservation.',
  },
  gates_bar: {
    title: 'Explicit Provenance Gates',
    category: 'Audit Trail',
    body: 'SIMULATED = model prediction · IMAGE_VERIFIED = microscopy-extracted particles · CALIBRATED = verified instrument data · ASSAY_REQUIRED = physical sizing never substitutes for potency assay.',
  },
  couplings: {
    title: 'Physicochemical & Powder Couplings',
    category: 'USP ⟨1174⟩ / Stokes',
    formula: 'SSA = 6 / (ρ·D[3,2])   |   v_s = (Δρ·g·d²)/(18η)',
    body: 'Connects particle size directly to specific surface area, gravity sedimentation time, porosity, Carr’s Index, Hausner Ratio, and botanical sieve fractions.',
  },
};

export const M13InfoHoverLayer: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const [entry, setEntry] = useState<M13InfoEntry | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    const el = boxRef.current;
    if (!el) return;
    const { x, y } = pointerRef.current;
    const w = 315;
    const h = el.offsetHeight || 135;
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
      const host = (e.target as HTMLElement | null)?.closest?.('[data-m13-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m13-info') || null;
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
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 shrink-0">{entry.category}</span>
      </div>
      {entry.formula && (
        <div className="font-mono text-[10px] px-2 py-1 rounded border" style={{ backgroundColor: '#F1F5F9', color: '#0369A1', borderColor: '#CBD5E1' }}>
          {entry.formula}
        </div>
      )}
      <div className="text-[10.5px] leading-snug" style={{ color: '#334155' }}>{entry.body}</div>
    </div>,
    document.body
  );
};
