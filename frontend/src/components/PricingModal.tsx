import React from 'react';
import { X, Sparkles, Check } from 'lucide-react';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
}

const PLANS = [
  {
    name: 'Free Preview',
    price: '$0',
    period: 'Local / Sandbox',
    badge: 'Active',
    features: ['All 19 workflow modules', 'Deterministic math engine', 'CSV / JSON / Word-HTML / SVG export'],
  },
  {
    name: 'Monthly Sprint Pass',
    price: '$19',
    period: '/ month',
    badge: 'Student & Researcher',
    features: ['Cloud Experiment_ID sync', 'Unlimited saved projects', 'Priority docking & tox queue'],
  },
  {
    name: 'Lab Pack',
    price: '$79',
    period: '/ month (5 seats)',
    badge: 'Research Group',
    features: ['Shared lab Experiment_ID ledger', 'Role-based audit trail', 'Custom journal templates'],
  },
  {
    name: 'Compute Credits',
    price: '$15',
    period: '/ 500 credits',
    badge: 'Pay-as-you-go',
    features: ['AutoDock Vina / GNINA runs', 'Micrograph segmentation GPU', 'Live literature novelty checks'],
  },
];

export const PricingModal: React.FC<PricingModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-600" />
            <h2 className="text-lg font-bold text-slate-900">19 — Plans & Compute Passes</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <p className="text-sm text-slate-600 mb-5">
            Local testing is completely unlocked. Connect a pass when deploying to Hostinger + remote Python compute workers.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/50 hover:border-sky-300 transition"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 bg-sky-100 px-2 py-0.5 rounded-full">
                    {plan.badge}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-2">{plan.name}</h3>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-slate-900">{plan.price}</span>
                    <span className="text-xs text-slate-500">{plan.period}</span>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  onClick={onClose}
                  className="mt-5 w-full py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
                >
                  {plan.name === 'Free Preview' ? 'Continue Free' : 'Select Placeholder'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
