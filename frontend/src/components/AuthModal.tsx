import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  loginAccount,
  redeemJoinCode,
  registerAccount,
  requestPasswordReset,
  resendEmailOtp,
  resetPasswordWithOtp,
  verifyEmailOtp,
  type AccountType,
  type AuthSession,
} from '../services/authService';
import {
  INSTITUTION_SEAT_PLANS,
  detectDefaultCurrency,
  type PassState,
} from '../services/passService';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  initialAccountType?: AccountType;
  onClose: () => void;
  onAuthenticated: (session: AuthSession, pass?: PassState) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  initialAccountType = 'individual',
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>(initialMode);
  const [accountType, setAccountType] = useState<AccountType>(initialAccountType);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [institute, setInstitute] = useState('');
  const [department, setDepartment] = useState('');
  const [seatCount, setSeatCount] = useState('25');
  const [joinCode, setJoinCode] = useState('');

  const [verifyEmail, setVerifyEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setAccountType(initialAccountType);
    setError('');
    setInfo('');
  }, [open, initialMode, initialAccountType]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const res = await loginAccount(email.trim(), password);
      if (res.ok && res.session) {
        onAuthenticated(res.session, res.pass);
        return;
      }
      if (res.needsVerification) {
        setVerifyEmail(res.email || email.trim().toLowerCase());
        setMode('verify');
        setInfo(res.error || 'Please enter the 6-digit verification code sent to your email.');
        setResendCooldown(30);
        return;
      }
      setError(res.error || 'Sign in failed.');
    } catch {
      setError('Could not reach the server. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!name.trim() || !email.trim()) {
      setError('Please enter your full name and email address.');
      return;
    }
    if (accountType === 'institution' && !institute.trim()) {
      setError('Please enter your institution or company name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await registerAccount({
        accountType,
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        designation: designation.trim(),
        institute: institute.trim(),
        department: department.trim(),
        seatCount: accountType === 'institution' ? Math.max(1, parseInt(seatCount, 10) || 10) : 1,
      });
      if (res.ok && res.needsVerification) {
        setVerifyEmail(res.email || email.trim().toLowerCase());
        setOtpCode('');
        setMode('verify');
        setInfo(res.message || 'A 6-digit verification code has been sent to your email.');
        setResendCooldown(30);
        return;
      }
      setError(res.error || 'Could not register account.');
    } catch {
      setError('Could not reach the server. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const digits = otpCode.replace(/\D+/g, '');
    if (digits.length !== 6) {
      setError('Please enter the 6-digit verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyEmailOtp(verifyEmail, digits);
      if (res.ok && res.session) {
        let finalPass = res.pass;
        if (accountType === 'individual' && joinCode.trim()) {
          const jRes = await redeemJoinCode(res.session.token, joinCode.trim());
          if (jRes.ok && jRes.pass) finalPass = jRes.pass;
        }
        onAuthenticated(res.session, finalPass);
        return;
      }
      setError(res.error || 'Invalid or expired code.');
    } catch {
      setError('Could not verify code right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || busy) return;
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const res = await resendEmailOtp(verifyEmail);
      if (res.ok) {
        setInfo(res.message || 'A fresh 6-digit code has been sent.');
        setResendCooldown(30);
      } else {
        setError(res.error || 'Could not resend code.');
      }
    } catch {
      setError('Could not resend code right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await requestPasswordReset(email.trim());
      if (res.ok) {
        setVerifyEmail(res.email || email.trim().toLowerCase());
        setOtpCode('');
        setNewPassword('');
        setMode('reset');
        setInfo(res.message || 'If an account exists, a 6-digit recovery code has been sent.');
        setResendCooldown(30);
      } else {
        setError(res.error || 'Could not send reset code.');
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const digits = otpCode.replace(/\D+/g, '');
    if (digits.length !== 6) {
      setError('Please enter the 6-digit recovery code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await resetPasswordWithOtp(verifyEmail, digits, newPassword);
      if (res.ok && res.session) {
        onAuthenticated(res.session, res.pass);
        return;
      }
      setError(res.error || 'Could not reset password.');
    } catch {
      setError('Could not reset password right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const showAuthTabs = mode === 'login' || mode === 'register';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="lab-glass-card rounded-2xl border border-white/15 bg-[#0B1220] p-6 max-w-lg w-full space-y-4 my-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 mb-2">
              <ShieldCheck className="w-3 h-3" /> Verified Login Required · 48h Free Access
            </div>
            <h2 className="text-lg font-display font-bold text-white">
              {mode === 'verify'
                ? 'Verify Your Email'
                : mode === 'forgot'
                ? 'Forgot Password?'
                : mode === 'reset'
                ? 'Set a New Password'
                : mode === 'register'
                ? 'Create Your 19Bench Account'
                : 'Sign In to 19Bench'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === 'verify'
                ? `Enter the 6-digit code sent to ${verifyEmail} to activate your 48-hour free trial.`
                : mode === 'forgot'
                ? 'Enter your registered email to receive a 6-digit password recovery code.'
                : mode === 'reset'
                ? `Enter the 6-digit code sent to ${verifyEmail} and choose a new password.`
                : 'Sign in with a verified email to access all 19 modules and activate your 48-hour free access.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
            aria-label="Close login modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Type Switcher (Single vs Institutional) */}
        {showAuthTabs && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900/90 border border-white/10">
            <button
              type="button"
              onClick={() => {
                setAccountType('individual');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition ${
                accountType === 'individual'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Single User
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountType('institution');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition ${
                accountType === 'institution'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" /> Institutional
            </button>
          </div>
        )}

        {/* Mode Tabs (Sign In vs Create Account) */}
        {showAuthTabs && (
          <div className="flex items-center gap-4 border-b border-white/10 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfo('');
              }}
              className={`pb-2 border-b-2 transition ${
                mode === 'login'
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setInfo('');
              }}
              className={`pb-2 border-b-2 transition ${
                mode === 'register'
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Create Account (48h Free Trial)
            </button>
          </div>
        )}

        {/* Status Messages */}
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>{info}</span>
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {accountType === 'institution' ? 'Institutional Email' : 'Email Address'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  accountType === 'institution' ? 'pi@university.edu' : 'researcher@gmail.com'
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setInfo('');
                  }}
                  className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl bg-slate-900 border border-white/15 pl-3.5 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:shadow-[0_0_28px_rgba(245,158,11,0.55)] transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              {busy ? 'Signing in...' : 'Sign In & Open 19Bench'}
            </button>

            <p className="text-[11px] text-center text-slate-400 pt-1">
              New to 19Bench?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setInfo('');
                }}
                className="text-amber-400 font-semibold hover:underline"
              >
                Create an account &amp; verify email for 48h free access
              </button>
            </p>
          </form>
        )}

        {/* REGISTER FORM */}
        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            {accountType === 'institution' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Institution / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={institute}
                    onChange={(e) => setInstitute(e.target.value)}
                    placeholder="e.g., NIPER / IIT / Pharma R&D"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Department / Lab
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g., Pharmaceutics Lab"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {accountType === 'institution' ? 'Admin / PI Full Name *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. / Mr. / Ms. Full Name"
                  className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  {accountType === 'institution' ? 'Institutional Email *' : 'Email Address *'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    accountType === 'institution' ? 'hod@university.edu' : 'you@example.com'
                  }
                  className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Password (min 8 chars) *
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 pl-3 pr-9 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              {accountType === 'institution' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Select Seat Tier (Annual)
                  </label>
                  <select
                    value={seatCount}
                    onChange={(e) => setSeatCount(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    {INSTITUTION_SEAT_PLANS.map((tier) => {
                      const isInr = detectDefaultCurrency() === 'INR';
                      const label = isInr
                        ? `${tier.seats} Seats — ₹${tier.inr.toLocaleString('en-IN')}/yr (₹${tier.inrPerSeat}/seat)`
                        : `${tier.seats} Seats — $${tier.usd.toLocaleString('en-US')}/yr ($${tier.usdPerSeat}/seat)`;
                      return (
                        <option key={tier.code} value={String(tier.seats)}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Designation (optional)
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g., M.Pharm / PhD / Scientist"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}
            </div>

            {accountType === 'individual' ? (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  College / Department Join Code <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g., 19B-NIPER-4K8P"
                  className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-amber-200 font-mono placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Contact Phone (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:shadow-[0_0_28px_rgba(245,158,11,0.55)] transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <MailCheck className="w-4 h-4" />
              {busy ? 'Sending Verification Code...' : 'Send Email Code & Activate 48h Trial'}
            </button>
          </form>
        )}

        {/* COMPULSORY EMAIL VERIFICATION STEP */}
        {mode === 'verify' && (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              Email verification is mandatory before accessing the 19 modules. Enter the 6-digit code we sent to{' '}
              <strong className="text-white">{verifyEmail}</strong>.
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                6-Digit Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full text-center tracking-[0.55em] font-mono text-xl rounded-xl bg-slate-900 border border-white/20 px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={busy || otpCode.length !== 6}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Verifying...' : 'Verify Email & Start 48h Free Access'}
            </button>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setInfo('');
                }}
                className="hover:text-white underline underline-offset-2"
              >
                Change email
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || busy}
                onClick={handleResend}
                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 disabled:text-slate-500 font-semibold"
              >
                <RefreshCw className="w-3 h-3" />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              Forgot your password? Enter your registered email and we&apos;ll send you a 6-digit code to revive your account and set a new password.
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Registered Email Address
              </label>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold shadow-[0_0_20px_rgba(245,158,11,0.35)] transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <MailCheck className="w-4 h-4" />
              {busy ? 'Sending Recovery Code...' : 'Send 6-Digit Recovery Code'}
            </button>

            <div className="text-center text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfo('');
                }}
                className="text-slate-400 hover:text-white underline underline-offset-2"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        )}

        {/* RESET PASSWORD WITH OTP FORM */}
        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                6-Digit Recovery Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full text-center tracking-[0.55em] font-mono text-xl rounded-xl bg-slate-900 border border-white/20 px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                New Password (min 8 chars)
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded-xl bg-slate-900 border border-white/15 pl-3.5 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || otpCode.length !== 6 || newPassword.length < 8}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#FB923C] text-slate-950 text-xs font-bold transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              {busy ? 'Resetting Password...' : 'Reset Password & Sign In'}
            </button>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                  setInfo('');
                }}
                className="hover:text-white underline underline-offset-2"
              >
                Change email
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0 || busy}
                onClick={async () => {
                  if (resendCooldown > 0 || busy) return;
                  setError('');
                  setInfo('');
                  setBusy(true);
                  try {
                    const res = await requestPasswordReset(verifyEmail);
                    if (res.ok) {
                      setInfo(res.message || 'If an account exists, a fresh recovery code has been sent.');
                      setResendCooldown(30);
                    } else {
                      setError(res.error || 'Could not resend code.');
                    }
                  } catch {
                    setError('Could not resend code right now.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 disabled:text-slate-500 font-semibold"
              >
                <RefreshCw className="w-3 h-3" />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
