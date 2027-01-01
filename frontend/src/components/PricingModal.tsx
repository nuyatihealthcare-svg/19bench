import React, { useEffect, useState } from 'react';
import { X, Sparkles, Check, Clock, ShieldCheck, Globe, IndianRupee } from 'lucide-react';
import {
  PASS_PLANS,
  checkOrStartPass,
  detectDefaultCurrency,
  formatRemainingShort,
  loadStoredPassState,
  startRazorpayCheckout,
  type PassCurrency,
  type PassPlanCode,
  type PassState,
} from '../services/passService';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
  onPassUpdated?: (state: PassState) => void;
}

export const PricingModal: React.FC<PricingModalProps> = ({ open, onClose, onPassUpdated }) => {
  const [currency, setCurrency] = useState<PassCurrency>(() => detectDefaultCurrency());
  const [passState, setPassState] = useState<PassState>(() => loadStoredPassState());
  const [emailInput, setEmailInput] = useState<string>(() => loadStoredPassState().email || '');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const latest = loadStoredPassState();
    setPassState(latest);
    if (latest.email && !emailInput) setEmailInput(latest.email);
  }, [open, emailInput]);

  if (!open) return null;

  const handleActivateTrial = async () => {
    setFeedback(null);
    setBusyPlan('trial');
    try {
      const res = await checkOrStartPass(emailInput);
      setPassState(res.state);
      onPassUpdated?.(res.state);
      setFeedback({ kind: res.configured ? 'ok' : 'info', text: res.message });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to start trial.' });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleBuy = async (code: PassPlanCode) => {
    setFeedback(null);
    setBusyPlan(code);
    try {
      const updated = await startRazorpayCheckout(emailInput, code, currency);
      setPassState(updated);
      onPassUpdated?.(updated);
      setFeedback({ kind: 'ok', text: `Payment verified! Active pass: ${formatRemainingShort(updated.remainingSec)}.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout failed.';
      setFeedback({ kind: msg === 'Checkout cancelled.' ? 'info' : 'err', text: msg });
    } finally {
      setBusyPlan(null);
    }
  };

  const sym = currency === 'INR' ? '₹' : '$';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="bg-[#0F172A] text-slate-100 rounded-2xl shadow-2xl border border-slate-700 max-w-4xl w-full max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-700/80">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30">
              <Sparkles className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">19Bench — 48h Free Trial & Recharge Passes</h2>
              <p className="text-[11px] text-slate-400">Prepaid, no auto-debit · Powered by Razorpay (UPI / Cards / International)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* INR / USD Switcher */}
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setCurrency('INR')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currency === 'INR' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <IndianRupee className="w-3 h-3" /> India (INR)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currency === 'USD' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3" /> Intl (USD)
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Email & 48-Hour Trial Activation Bar */}
          <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="text-xs">
                <div className="font-bold text-white">
                  {passState.status === 'active'
                    ? `Active Pass — ${formatRemainingShort(passState.remainingSec)}`
                    : passState.status === 'trial'
                    ? `48-Hour Free Trial — ${formatRemainingShort(passState.remainingSec)}`
                    : passState.status === 'expired'
                    ? 'Trial / Pass Expired (Read-only mode)'
                    : 'Start Your 48-Hour Free Trial (2 Full Days)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  Your saved experiments are never deleted. Renew any pass below to stack extra days.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@university.edu"
                className="flex-1 sm:w-56 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500"
              />
              <button
                type="button"
                disabled={busyPlan !== null}
                onClick={handleActivateTrial}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {busyPlan === 'trial' ? 'Checking...' : passState.status === 'unregistered' ? 'Start 48h Trial' : 'Verify Status'}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                feedback.kind === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : feedback.kind === 'err'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-sky-500/15 border-sky-500/40 text-sky-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 4 Prepaid Recharge Passes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {PASS_PLANS.map((plan) => {
              const price = currency === 'INR' ? plan.inr : plan.usd;
              return (
                <div
                  key={plan.code}
                  className={`rounded-xl p-4 flex flex-col justify-between border transition ${
                    plan.highlight
                      ? 'bg-amber-500/10 border-amber-400/70'
                      : 'bg-slate-900/70 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <div>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        plan.highlight ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-sky-300'
                      }`}
                    >
                      {plan.badge}
                    </span>
                    <h3 className="text-sm font-bold text-white mt-2.5">{plan.name}</h3>
                    <div className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold text-white">{sym}{price}</span>
                      <span className="text-[11px] text-slate-400">/ {plan.days} days</span>
                    </div>
                    <ul className="mt-3.5 space-y-2">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-[11px] text-slate-300">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => handleBuy(plan.code)}
                    className={`mt-4 w-full py-2 rounded-lg text-xs font-bold transition disabled:opacity-50 ${
                      plan.highlight
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-white hover:bg-slate-200 text-slate-950'
                    }`}
                  >
                    {busyPlan === plan.code ? 'Opening Razorpay...' : `Pay ${sym}${price} via Razorpay`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Server-verified HMAC-SHA256 signatures · {currency === 'INR' ? 'UPI, RuPay, Visa, Mastercard, NetBanking' : 'International Visa, Mastercard, Amex'}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <a href="/legal.html#privacy" target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-2">Privacy</a>
              <span>·</span>
              <a href="/legal.html#terms" target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-2">Terms</a>
              <span>·</span>
              <a href="/legal.html#refund" target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-2">Refund</a>
              <span>·</span>
              <a href="/legal.html#contact" target="_blank" rel="noreferrer" className="hover:text-white underline underline-offset-2">Contact</a>
              <span className="hidden sm:inline">· {currency === 'INR' ? 'Made in India · Student-First Pricing' : 'Founding Launch Pricing · No auto-renewal'}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
