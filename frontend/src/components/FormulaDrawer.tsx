import React from 'react';
import { BookOpen, X, ShieldAlert, Calculator } from 'lucide-react';
import type { ModuleMeta } from '../types/experiment';

interface FormulaDrawerProps {
  open: boolean;
  onClose: () => void;
  meta: ModuleMeta;
}

export const FormulaDrawer: React.FC<FormulaDrawerProps> = ({ open, onClose, meta }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2 text-slate-800 font-semibold">
            <BookOpen className="w-5 h-5 text-sky-600" />
            <span>Formula & Guideline</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
              Step {meta.id} · {meta.phase}
            </span>
            <h3 className="text-lg font-bold text-slate-900 mt-2">{meta.title}</h3>
          </div>

          <div className="bg-slate-900 text-slate-50 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 uppercase tracking-wider">
              <Calculator className="w-4 h-4" />
              <span>{meta.formulaTitle}</span>
            </div>
            <pre className="text-xs sm:text-sm font-mono whitespace-pre-wrap text-emerald-300 leading-relaxed">
              {meta.formulaLatex}
            </pre>
          </div>

          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-1.5">
            <h4 className="text-sm font-semibold text-slate-800">Protocol & Interpretation Guideline</h4>
            <p className="text-sm text-slate-700 leading-relaxed">{meta.guideline}</p>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <strong>Compute Mode:</strong> {meta.computeBadge || 'Deterministic'}. All numerical
              calculations run deterministically in code. Heuristic/queue-stub modules display
              confidence caveats and never fabricate wet-lab results.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
