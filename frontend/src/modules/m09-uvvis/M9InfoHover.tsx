import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M9InfoEntry {
  title: string;
  category: string;
  formula?: string;
  meaning: string;
  guideline: string;
  flowTip?: string;
}

/**
 * Public-domain analytical chemistry & ICH Q2(R1) UV-Vis formula catalog.
 * Displays textbook definitions, equations, and workflow guidance on hover.
 */
export const M9_INFO_CATALOG: Record<string, M9InfoEntry> = {
  sec1_tab: {
    title: 'Section 1 — Predictive / Triage',
    category: 'Pre-Benchwork',
    formula: 'A_est = ε · b · c',
    meaning: 'Estimates λmax, molar absorptivity (ε), and expected absorbance (A_est) from a molecule name, canonical SMILES, or saved Module 2 ligand before going to the bench.',
    guideline: 'Always tagged ESTIMATED / SIMULATED — never use predictive output to replace a wet-lab standard calibration curve.',
    flowTip: 'Choose solvent & pH, check saturation warnings, then click Send λmax & MW to Section 2.',
  },
  sec2_tab: {
    title: 'Section 2 — Wet-Lab Calibration',
    category: 'Quantification',
    formula: 'A_net = m · C + c',
    meaning: 'Fits an Ordinary Least Squares (OLS) Beer–Lambert curve to your measured standards to calculate true ε, A¹%₁cm, LOD, LOQ, and dilution-adjusted unknown concentration.',
    guideline: 'Requires ≥ 5 concentration levels across 80–120% of target assay per ICH Q2(R1).',
    flowTip: 'Blank-corrected standards automatically sync to Module 10 Regression Diagnostics.',
  },
  sec3_tab: {
    title: 'Section 3 — Formula & Guideline',
    category: 'Reference & SOP',
    meaning: 'Full Beer–Lambert equations, ICH Q2(R1) validation formulas, solvent UV cutoffs, analytical pitfalls, and step-by-step operating workflow for both sections.',
    guideline: 'Review before running unknown formulations or compiling your Result PDF.',
  },
  mode_name: {
    title: 'Known Drug (By Name)',
    category: 'Input Mode 1/3',
    meaning: 'Searches our curated UV-Vis reference library (14 APIs) and PubChem PUG REST by compound name to auto-fill SMILES and MW.',
    guideline: 'Literature anchors carry ±5–10 nm typical accuracy in the matching solvent.',
    flowTip: 'If a name is missing from PubChem, switch to By SMILES (Novel).',
  },
  mode_smiles: {
    title: 'Novel Drug (By SMILES)',
    category: 'Input Mode 2/3',
    meaning: 'First-class workflow for new chemical entities (NCEs) or modified analogs. Checks PubChem structurally, then falls back offline to calculate MW & molecular formula from SMILES.',
    guideline: 'Chromophore heuristic estimates carry ±15–35 nm (λmax) and ±30–50% (ε) uncertainty.',
    flowTip: 'Always confirm λmax with a full 200–700 nm wavelength scan on your UV-Vis instrument.',
  },
  mode_m2: {
    title: 'Load from Module 2 (L1/L2)',
    category: 'Input Mode 3/3',
    meaning: 'Imports saved ligands directly from your Module 2 molecular design workspace with canonical SMILES, formula, and MW.',
    guideline: 'Saves re-typing when evaluating derivatized or hit-to-lead analogs.',
  },
  solvent: {
    title: 'Solvent & UV Cutoff',
    category: 'Medium Selection',
    meaning: 'Solvents absorb strongly below their UV cutoff wavelength (e.g., DMSO: 268 nm; ACN: 190 nm; MeOH: 205 nm) and shift λmax via solvatochromism.',
    guideline: 'Choose a solvent whose UV cutoff is at least 12–15 nm below your target λmax.',
  },
  ph: {
    title: 'Solution pH',
    category: 'Ionization State',
    formula: 'HA ⇌ H⁺ + A⁻ (pKa shift)',
    meaning: 'Deprotonation of phenolic/acidic groups at alkaline pH extends conjugation (bathochromic red shift); protonation of basic amines can shift λmax shorter (hypsochromic blue shift).',
    guideline: 'Always buffer both blank and calibration standards to the exact same pH.',
  },
  conc_input: {
    title: 'Target Sample Concentration',
    category: 'Beer–Lambert Input',
    formula: 'c (mol/L) = (mg/mL) / MW',
    meaning: 'Used with MW and pathlength (b) to compute approximate absorbance A_est so you can size dilution factors before pipetting.',
    guideline: 'Aim for A_est between 0.20 and 0.80 AU for lowest photometric error.',
  },
  pathlength: {
    title: 'Cuvette Pathlength (b)',
    category: 'Instrument Parameter',
    formula: 'A = ε · b · c',
    meaning: 'Optical path inside the cuvette (standard quartz cuvette = 1.0 cm). Micro-cuvettes may be 0.1–0.5 cm.',
    guideline: 'Use matched quartz cuvettes for UV wavelengths (< 340 nm); plastic/glass absorb in UV.',
  },
  mw_input: {
    title: 'Molecular Weight (MW)',
    category: 'Unit Conversion',
    formula: 'ε = A¹%₁cm × MW / 10',
    meaning: 'Converts between mass concentration (µg/mL, mg/mL) and molar concentration (mol/L), and links specific absorbance (A¹%₁cm) with molar absorptivity (ε).',
    guideline: 'Auto-computed offline when analyzing a novel SMILES string.',
  },
  kpi_lambda: {
    title: 'Estimated λmax (nm)',
    category: 'Triage Output',
    meaning: 'Predicted wavelength of maximum absorbance where sensitivity is highest and slope error from small monochromator drift is minimized.',
    guideline: 'Confirm experimentally with a blank-subtracted full-range scan before building your curve.',
  },
  kpi_eps_est: {
    title: 'Estimated Molar Absorptivity (ε)',
    category: 'Triage Output',
    formula: 'ε = A / (b · c)  [L·mol⁻¹·cm⁻¹]',
    meaning: 'Intrinsic light-absorbing strength per mole of solute at λmax in the specified solvent.',
    guideline: 'Values > 10,000 indicate strong π→π* transitions suitable for trace µg/mL UV-Vis assays.',
  },
  kpi_a1_est: {
    title: 'Estimated Specific Absorbance (A¹%₁cm)',
    category: 'Pharmacopeial Constant',
    formula: 'A¹%₁cm = (ε × 10) / MW',
    meaning: 'Absorbance of a 1% w/v (1 g/100 mL = 10,000 µg/mL) solution in a 1 cm cell.',
    guideline: 'Widely reported in IP/BP/USP monographs when MW is variable or polymeric.',
  },
  kpi_a_est: {
    title: 'Estimated Absorbance (A_est)',
    category: 'Triage Output',
    formula: 'A_est = ε · b · c',
    meaning: 'Predicted instrument reading at your entered concentration, pathlength, solvent, and pH.',
    guideline: 'Optimal range: 0.20–0.80 AU. Above 1.50 AU, dilute to avoid stray-light saturation.',
  },
  pred_spectrum: {
    title: 'Simulated UV-Vis Spectrum',
    category: 'Triage Graph',
    meaning: 'Gaussian-broadened preview (200–700 nm) showing predicted primary/secondary peaks, the optimal 0.2–0.8 AU green zone, and the red solvent UV cutoff.',
    guideline: 'Illustrative triage shape only — download PNG for pre-experiment protocol notes.',
  },
  cal_meas_a: {
    title: 'Measured Sample Absorbance (A)',
    category: 'Wet-Lab Input',
    formula: 'A_net = A − A_blank',
    meaning: 'Raw absorbance reading of your diluted unknown sample at the chosen analytical wavelength (λ).',
    guideline: 'Keep A_net inside your lowest and highest calibration standards and ideally 0.20–0.80 AU.',
  },
  cal_blank: {
    title: 'Blank Absorbance (A_blank)',
    category: 'Wet-Lab Input',
    meaning: 'Absorbance of pure solvent/buffer (plus matched excipients if applicable) measured in the same cuvette.',
    guideline: 'Subtracted from every standard and unknown to eliminate background solvent absorption.',
  },
  cal_df: {
    title: 'Dilution Factor (DF)',
    category: 'Quantification',
    formula: 'C_stock = C_raw × DF',
    meaning: 'Total ratio of final diluted volume to initial aliquot volume (e.g., 1 mL → 10 mL gives DF = 10×).',
    guideline: 'Always confirm sample reading falls within the calibrated curve BEFORE multiplying by DF.',
  },
  kpi_r2: {
    title: 'Coefficient of Determination (R²)',
    category: 'ICH Q2(R1) Linearity',
    formula: 'R² = 1 − (SS_res / SS_tot)',
    meaning: 'Fraction of variance in net absorbance explained by linear concentration across your standards.',
    guideline: 'ICH Q2(R1) target: R² ≥ 0.999 for validated assay; ≥ 0.995 acceptable for screening.',
  },
  kpi_eps_true: {
    title: 'True Molar Absorptivity (ε)',
    category: 'CALIBRATED Constant',
    formula: 'ε = A¹%₁cm × MW / 10',
    meaning: 'Experimentally derived molar absorptivity computed directly from your wet-lab OLS calibration slope and pathlength.',
    guideline: 'Compare against literature values to verify drug purity, solvent match, and dilution accuracy.',
  },
  kpi_a1_true: {
    title: 'True Specific Absorbance (A¹%₁cm)',
    category: 'CALIBRATED Constant',
    formula: 'A¹%₁cm = (m / b) × factor',
    meaning: 'Factor is 10,000 when slope m is in AU/(µg/mL) or 10 when m is in AU/(mg/mL).',
    guideline: 'Calibrated constant valid strictly at the measured λ, solvent, pH, and temperature.',
  },
  kpi_lod_loq: {
    title: 'LOD & LOQ (ICH Q2(R1))',
    category: 'Sensitivity Limits',
    formula: 'LOD = 3.3·Sy / m  |  LOQ = 10·Sy / m',
    meaning: 'Lowest analyte concentration reliably detected (LOD) and quantitatively measured with acceptable precision (LOQ) based on residual standard error Sy.',
    guideline: 'Ensure your unknown sample concentration C_raw is ≥ LOQ.',
  },
  kpi_df_conc: {
    title: 'DF-Adjusted Stock Concentration',
    category: 'Final Assay Result',
    formula: 'C_stock = [(A_net − c) / m] × DF',
    meaning: 'Back-calculated concentration of the original undiluted formulation or sample solution.',
    guideline: 'Valid only when R² passes linearity and C_raw lies inside the calibrated standard range.',
  },
  cal_curve_svg: {
    title: 'Beer–Lambert Calibration Curve',
    category: 'CALIBRATED Graph',
    meaning: 'Blue circles are blank-corrected standards, solid line is the OLS fit (y = m·x + c), and the green diamond shows your unknown sample projection.',
    guideline: 'Look for random scatter around the line; curvature at high A suggests detector saturation.',
  },
  residuals_table: {
    title: 'Calibration Residuals & Outlier Diagnostics',
    category: 'ICH Q2(R1) Diagnostics',
    formula: 'e_i = A_net,i − ŷ_i  |  z_i = e_i / Sy',
    meaning: 'Measures how far each standard deviates from the fitted OLS line. Values with |z| > 2.5 are flagged as potential pipetting or cuvette outliers.',
    guideline: 'Never delete a standard solely to inflate R² — investigate and re-prepare with documented reason.',
    flowTip: 'Use Download Table (CSV) to archive raw diagnostics with your lab notebook.',
  },
};

interface LayerProps {
  enabled?: boolean;
}

export const M9InfoHoverLayer: React.FC<LayerProps> = ({ enabled = true }) => {
  const [entry, setEntry] = useState<M9InfoEntry | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    const el = boxRef.current;
    if (!el) return;
    const { x, y } = pointerRef.current;
    const w = 315;
    const h = el.offsetHeight || 155;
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

    const schedulePosition = () => {
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        applyPosition();
      });
    };

    const onMove = (e: MouseEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      const target = e.target as HTMLElement | null;
      const host = target?.closest?.('[data-m9-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m9-info') || null;
      const nextEntry = key ? M9_INFO_CATALOG[key] || null : null;

      if (!nextEntry || !key) {
        if (activeKeyRef.current !== null) {
          activeKeyRef.current = null;
          setEntry(null);
        }
        return;
      }

      if (activeKeyRef.current !== key) {
        activeKeyRef.current = key;
        setEntry(nextEntry);
      }
      schedulePosition();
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
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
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
      {entry.flowTip && (
        <div className="text-[10px]" style={{ color: '#475569' }}>
          <strong>Flow:</strong> {entry.flowTip}
        </div>
      )}
    </div>,
    document.body
  );
};
