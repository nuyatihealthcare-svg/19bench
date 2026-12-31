import React, { useEffect, useState } from 'react';

const INFO_MAP: Record<string, { title: string; body: string }> = {
  sec1_tab: {
    title: '1. Predictive DSC Thermogram',
    body: 'Simulates 25 → 350 °C heat-flow curves for single APIs, novel SMILES, or mass-weighted multi-sample mixtures (with Fox/Gordon–Taylor Tg and overlap alerts).',
  },
  sec2_tab: {
    title: '2. CSV Upload & Thermal Event Analyzer',
    body: 'Loads benchtop DSC CSV/TXT files, applies optional baseline/smoothing/1st-derivative preprocessing, detects Onset/Peak/Endset & ΔH, runs 1-to-1 matching, and executes HQI library search.',
  },
  sec3_tab: {
    title: '3. Thermogram Image Digitizer',
    body: 'Extracts heat-flow curves from uploaded DSC screenshots/photos, maps pixels onto Temperature (°C) × Heat Flow (mW/mg), and runs thermal event detection + HQI search.',
  },
  sec4_tab: {
    title: '4. Formulas & Guideline',
    body: 'Step-by-step DSC workflow, enthalpy integration ΔH, crystallinity %, Gordon–Taylor Tg, and USP ⟨891⟩ / ASTM E794 onset rules.',
  },
  dsc_graph: {
    title: 'DSC Thermogram Plot',
    body: 'X-axis: Temperature (°C). Y-axis: Normalized Heat Flow (mW/mg). Toggle Endo Down (USP/TA default) or Endo Up (PerkinElmer style). All curves export directly to PNG.',
  },
};

export const M12InfoHoverLayer: React.FC = () => {
  const [info, setInfo] = useState<{ title: string; body: string; x: number; y: number } | null>(null);

  useEffect(() => {
    let activeKey = '';
    const onMove = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('[data-m12-info]') as HTMLElement | null;
      const key = target?.getAttribute('data-m12-info') || '';
      if (!key || !INFO_MAP[key]) {
        if (activeKey) {
          activeKey = '';
          setInfo(null);
        }
        return;
      }
      if (key !== activeKey) {
        activeKey = key;
        const entry = INFO_MAP[key];
        setInfo({
          ...entry,
          x: Math.min(window.innerWidth - 310, e.clientX + 14),
          y: Math.min(window.innerHeight - 130, e.clientY + 14),
        });
      }
    };
    document.addEventListener('mousemove', onMove, { passive: true });
    return () => document.removeEventListener('mousemove', onMove);
  }, []);

  if (!info) return null;
  return (
    <div
      className="fixed z-50 pointer-events-none rounded-lg border border-slate-300 shadow-xl px-3 py-2 max-w-[290px]"
      style={{ left: info.x, top: info.y, backgroundColor: '#FFFFFF', color: '#0F172A' }}
    >
      <div className="text-[11px] font-bold mb-0.5" style={{ color: '#0F172A' }}>{info.title}</div>
      <div className="text-[10.5px] leading-snug" style={{ color: '#334155' }}>{info.body}</div>
    </div>
  );
};
