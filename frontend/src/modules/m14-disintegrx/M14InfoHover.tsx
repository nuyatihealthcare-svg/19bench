import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const INFO_MAP: Record<string, { title: string; category: string; formula?: string; body: string }> = {
  gates: {
    title: 'Module 14 Provenance Gates',
    category: 'Audit Trail',
    body: 'SIMULATED = DisintegRx BPM/wicking prediction · PASS_USP / FAIL_USP = checked against USP ⟨701⟩ limit · CALIBRATED = actual wet-lab DT entered · ASSAY_REQUIRED = physical DT does not verify chemical potency.',
  },
  bpm_ratio: {
    title: 'Swelling Stress / Bond Strength Ratio',
    category: 'BPM Physics',
    formula: 'Ratio = σ_swell / (σ_bond + 0.1)',
    body: 'When Ratio ≥ 1.0, disintegrant swelling overcomes inter-particulate bonding and triggers rapid rupture. Below 1.0, rupture lags exponentially.',
  },
  apparatus: {
    title: 'Virtual USP ⟨701⟩ Basket-Rack',
    category: '30 cycles/min · 37 °C',
    body: 'Visualizes the oscillating 6-tube rack inside your selected buffer medium. Tablet erosion and rupture progress smoothly across the predicted disintegration time.',
  },
};

export const M14InfoHoverLayer: React.FC = () => {
  const [entry, setEntry] = useState<{ title: string; category: string; formula?: string; body: string } | null>(null);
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
    let left = x + 16;
    let top = y + 16;
    if (left + w > window.innerWidth - 10) left = Math.max(10, x - w - 16);
    if (top + h > window.innerHeight - 10) top = Math.max(10, y - h - 16);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    el.style.opacity = '1';
  };

  useEffect(() => {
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
      const host = (e.target as HTMLElement | null)?.closest?.('[data-m14-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m14-info') || null;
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
  }, []);

  useEffect(() => {
    if (!entry) return;
    const id = window.requestAnimationFrame(applyPosition);
    return () => window.cancelAnimationFrame(id);
  }, [entry]);

  if (!entry || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={boxRef}
      className="fixed left-0 top-0 z-[9999] pointer-events-none rounded-lg border shadow-2xl p-3 space-y-1.5 text-[11px] leading-snug"
      style={{
        width: 310,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderColor: '#EA580C',
        opacity: 0,
        willChange: 'transform',
        transform: 'translate3d(-9999px, -9999px, 0)',
      }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1">
        <span className="font-bold text-[11.5px]" style={{ color: '#0F172A' }}>{entry.title}</span>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 shrink-0">{entry.category}</span>
      </div>
      {entry.formula && (
        <div className="font-mono text-[10px] px-2 py-1 rounded border" style={{ backgroundColor: '#F1F5F9', color: '#C2410C', borderColor: '#CBD5E1' }}>
          {entry.formula}
        </div>
      )}
      <div className="text-[10.5px] leading-snug" style={{ color: '#334155' }}>{entry.body}</div>
    </div>,
    document.body
  );
};
