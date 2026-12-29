import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface M7InfoEntry {
  title: string;
  category: string;
  formula?: string;
  meaning: string;
  guideline: string;
  flowTip?: string;
}

/**
 * Public-domain textbook DoE & QbD formula catalog.
 * Contains strictly standard statistical definitions (Montgomery, NIST e-Handbook,
 * Derringer–Suich 1980) with zero internal/proprietary implementation details.
 */
export const M7_INFO_CATALOG: Record<string, M7InfoEntry> = {
  // KPI Telemetry
  kpi_r2: {
    title: 'R² (Coefficient of Determination)',
    category: 'Goodness of Fit',
    formula: 'R² = 1 − (SS_residual / SS_total)',
    meaning: 'Share of total variation in your response explained by the model equation (0 to 1, or 0% to 100%).',
    guideline: 'Higher is better; ≥ 0.85 usually indicates a strong fit for formulation studies.',
    flowTip: 'Always compare R² with Adj R² and Pred R² so extra terms do not fool you.',
  },
  kpi_adj_r2: {
    title: 'Adjusted R²',
    category: 'Goodness of Fit',
    formula: 'Adj R² = 1 − [(1 − R²)(n − 1) / (n − p − 1)]',
    meaning: 'Penalizes R² whenever you add a factor or term that does not genuinely improve the fit.',
    guideline: 'Should stay close to R² and within 0.20 of Predicted R².',
    flowTip: 'If Adj R² drops after adding a term, remove that weak term.',
  },
  kpi_pred_r2: {
    title: 'Predicted R²',
    category: 'Predictive Power',
    formula: 'Pred R² = 1 − (PRESS / SS_total)',
    meaning: 'Measures how well the model predicts unseen batches using leave-one-out cross-validation (PRESS).',
    guideline: 'Target within 0.20 of Adjusted R². Negative value means the average predicts better than the model.',
    flowTip: 'Improve low Pred R² using Auto-Reduce (p > 0.10) or checking outliers in Diagnostics.',
  },
  kpi_adeq: {
    title: 'Adequate Precision',
    category: 'Signal-to-Noise',
    formula: 'Adeq = (ŷ_max − ŷ_min) / √[(p / n) · σ²]',
    meaning: 'Compares the range of predicted response values to the average prediction error.',
    guideline: 'Ratio ≥ 4.0 is desirable to navigate the design space reliably.',
    flowTip: 'Below 4.0 means noise is too large—check replicates or widen factor ranges.',
  },
  kpi_aicc: {
    title: 'AICc (Corrected Akaike Criterion)',
    category: 'Model Selection',
    formula: 'AICc = n·ln(SS_res/n) + 2k + [2k(k+1) / (n−k−1)]',
    meaning: 'Small-sample information score balancing fit accuracy against model complexity.',
    guideline: 'Lower is better when comparing candidate models (Linear vs 2FI vs Quadratic).',
    flowTip: 'Use AICc together with Sequential p-value and Pred R² in Fit & Eval.',
  },
  kpi_lof: {
    title: 'Lack of Fit (LOF) p-value',
    category: 'Model Adequacy',
    formula: 'F_LOF = MS_LOF / MS_PureError',
    meaning: 'Tests whether the gap between model curve and real data is larger than pure replicate noise.',
    guideline: 'p ≥ 0.05 (not significant) is desired—it means the model fits the real shape well.',
    flowTip: 'If p < 0.05, try a higher-order model (Quadratic), a Box–Cox transform, or check outliers.',
  },
  kpi_desirability: {
    title: 'Overall Desirability (D)',
    category: 'Multi-Response Optimization',
    formula: 'D = (Π d_i^{w_i})^{1 / Σw_i}',
    meaning: 'Derringer–Suich combined score (0 = unacceptable, 1 = ideal) across all active CQAs simultaneously.',
    guideline: 'Closer to 1.0 means more responses meet or exceed their target limits at once.',
    flowTip: 'Verify the top solution in the real lab using the 95% PI Confirmation Gate.',
  },
  kpi_poe: {
    title: 'POE % (Robustness Score)',
    category: 'Quality by Design (QbD)',
    formula: 'POE = avg(D(x ± δ)) / D(x_opt) × 100%',
    meaning: 'Estimates how stably the optimal desirability holds under small ±5% process jitter.',
    guideline: '≥ 85% indicates a forgiving, robust manufacturing sweet spot.',
    flowTip: 'Prefer a slightly lower D with much higher POE% for scale-up reliability.',
  },

  // Wizard Steps
  step_define: {
    title: 'Step 1 — Define Factors & Responses',
    category: 'Workflow Step 1 of 4',
    meaning: 'Set your independent inputs (Numeric, Discrete, Categorical, or Mixture) and target Quality Attributes (CQAs) with Lower/Upper limits.',
    guideline: 'Keep factor ranges wide enough to show a measurable effect, yet safe for lab execution.',
    flowTip: 'Next: Step 2 (Design) to pick your experimental matrix.',
  },
  step_design: {
    title: 'Step 2 — Choose Design Matrix',
    category: 'Workflow Step 2 of 4',
    meaning: 'Select a screening (PB-12, DSD), factorial, RSM (BBD, CCD), optimal (D/I-Optimal), or mixture (Simplex) design.',
    guideline: 'Use 3–5 center points in RSM to estimate Pure Error and test curvature.',
    flowTip: 'Use Fold-Over to de-alias screening runs, or Promote → BBD/CCD for optimization.',
  },
  step_eval: {
    title: 'Step 3 — Pre-Experiment Evaluation',
    category: 'Workflow Step 3 of 4',
    formula: 'Power = P(reject H₀ | Δ/σ, α = 0.05)',
    meaning: 'Checks statistical power, D-/I-efficiency, VIF, and aliasing before spending lab materials.',
    guideline: 'Target Avg Power ≥ 80% at Δ/σ = 2.0 and Max VIF ≤ 5.0.',
    flowTip: 'If power is low, add replicates or center points before entering Step 4.',
  },
  step_runs: {
    title: 'Step 4 — Experimental Run Sheet',
    category: 'Workflow Step 4 of 4',
    meaning: 'Enter actual lab results in randomized Run Order. Toggle Std/Run sort or Actual/Coded view.',
    guideline: 'Uncheck a run only if a documented lab error occurred—never drop runs just to raise R².',
    flowTip: 'Every edit updates ANOVA, Diagnostics, Contours, and Optimization live.',
  },

  // Inspector Tabs
  tab_fit: {
    title: 'Fit Summary & Sequential Model SS',
    category: 'Evaluation Tab 1 of 9',
    formula: 'F_seq = [(SSE_small − SSE_full) / Δdf] / MSE_full',
    meaning: 'Compares Mean, Linear, 2FI, and Quadratic orders side-by-side with FDS curve and correlation heatmap.',
    guideline: 'Select the highest non-aliased order with Sequential p < 0.05 and non-significant LOF.',
  },
  tab_anova: {
    title: 'ANOVA, Fit Statistics & Equations',
    category: 'Evaluation Tab 2 of 9',
    formula: 'F_model = MS_model / MS_residual',
    meaning: 'Tests overall model and individual term significance (Type III Partial SS), plus Coded & Actual equations.',
    guideline: 'Model p < 0.05 = significant. Use Auto-Reduce (p > 0.10) to prune weak terms safely.',
  },
  tab_effects: {
    title: 'Half-Normal Plot & Pareto Chart',
    category: 'Evaluation Tab 3 of 9',
    formula: '|t_j| = |β̂_j| / SE(β̂_j)',
    meaning: 'Ranks which factors, interactions, or curves move your response the most.',
    guideline: 'Click any point or bar to include/exclude it while preserving model hierarchy.',
  },
  tab_diag: {
    title: '6-Panel Residual & Influence Diagnostics',
    category: 'Evaluation Tab 4 of 9',
    formula: "Cook's D = (r_i² / p) · [h_ii / (1 − h_ii)]",
    meaning: 'Checks normality, constant variance, Box–Cox λ, influential runs, fit diagonal, and time drift.',
    guideline: 'Hover any square to highlight that exact run across all 6 plots & the case table.',
  },
  tab_interact: {
    title: 'One-Factor, Interaction, Perturbation & Cube Plots',
    category: 'Evaluation Tab 5 of 9',
    meaning: 'Visualizes main slopes, 2-factor synergy/antagonism (crossing lines), and 3D corner predictions.',
    guideline: 'Non-parallel lines in the Interaction plot signal a real factor interaction.',
  },
  tab_contour: {
    title: '2D Response Contour Map',
    category: 'Evaluation Tab 6 of 9',
    meaning: 'Top-down color heat map showing how X1 and X2 jointly move your response, with actual lab runs overlaid.',
    guideline: 'Use right-hand slice sliders to move non-plotted factors through the design space.',
  },
  tab_surface3d: {
    title: 'Interactive 3D Response Surface',
    category: 'Evaluation Tab 7 of 9',
    meaning: 'Rotatable 3D landscape showing peaks, valleys, curvature, floor contour projection, and real lab points.',
    guideline: 'Drag anywhere inside the canvas to rotate 360°; use Reset View to restore the isometric angle.',
  },
  tab_overlay: {
    title: 'QbD Design Space Overlay (Sweet Spot)',
    category: 'Evaluation Tab 8 of 9',
    meaning: 'Highlights the exact feasible operating region where ALL responses pass their [Lower, Upper] limits together.',
    guideline: 'Wider green feasible area means a safer, more robust manufacturing window.',
  },
  tab_optimize: {
    title: 'Derringer–Suich Optimization & Confirmation Gate',
    category: 'Evaluation Tab 9 of 9',
    formula: 'PI_95 = ŷ₀ ± t_{α/2, df} · s · √(1/m + x₀ᵀ(XᵀX)⁻¹x₀)',
    meaning: 'Ranks top multi-response optima with desirability ramps, POE% stability, and a 95% PI lab verification gate.',
    guideline: 'Enter confirmation lab replicates to verify Observed Mean lands inside [95% PI Low, High].',
  },

  // Action buttons
  btn_import: {
    title: 'Universal DoE Data Import & Re-Analysis',
    category: 'Data & Scripts',
    meaning: 'Safely import CSV, TSV, JSON, PDF, PPTX, Excel, images, or safe ZIP data packages with preview & verification.',
    guideline: 'Executable files (.exe, .dll, .lic, .bat, .sh) are strictly blocked for security and legal protection.',
    flowTip: 'Also exports reproducible CSV, plain-English Markdown report, and standalone Python script.',
  },
  btn_lock: {
    title: 'Lock Optimum for Downstream Modules',
    category: 'Workflow Handoff',
    meaning: 'Pins this DoE study optimum as the active formulation baseline for Modules 8–19 and Result PDF Section 2F.',
    guideline: 'Lock only after checking Diagnostics and (ideally) passing the Confirmation Gate.',
  },
  btn_export_csv: {
    title: 'Export Run Sheet (CSV)',
    category: 'Data Export',
    meaning: 'Downloads the full Std/Run/Block/Factor/Response matrix as an RFC-4180 CSV spreadsheet.',
    guideline: 'Open directly in Excel, Google Sheets, R, or Python for archive & auditing.',
  },
};

/**
 * Global viewport-clamped floating Info Cursor Box for Module 7.
 * Uses createPortal + key-gated React state + requestAnimationFrame GPU translate3d
 * so cursor movement produces ZERO layout reflows and ZERO flickering.
 */
export const M7InfoHoverLayer: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const [entry, setEntry] = useState<M7InfoEntry | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  const applyPosition = () => {
    rafRef.current = null;
    const el = boxRef.current;
    if (!el || !activeKeyRef.current) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const boxW = el.offsetWidth || 310;
    const boxH = el.offsetHeight || 160;
    const { x, y } = pointerRef.current;
    const left = x + 16 + boxW > vw - 12 ? Math.max(12, x - boxW - 14) : x + 16;
    const top = y + 18 + boxH > vh - 12 ? Math.max(12, y - boxH - 14) : y + 18;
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
      if (rafRef.current == null) {
        rafRef.current = window.requestAnimationFrame(applyPosition);
      }
    };

    const onMove = (e: MouseEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      const target = e.target as HTMLElement | null;
      const host = target?.closest?.('[data-m7-info]') as HTMLElement | null;
      const key = host?.getAttribute('data-m7-info') || null;
      const nextEntry = key ? M7_INFO_CATALOG[key] || null : null;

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

  // Reposition immediately after a new entry mounts so it never flashes at (0,0)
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
