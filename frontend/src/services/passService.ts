export type PassCurrency = 'INR' | 'USD';
export type PassPlanCode =
  | 'pass_7d'
  | 'pass_30d'
  | 'pass_90d'
  | 'pass_365d'
  | 'inst_25'
  | 'inst_50'
  | 'inst_75'
  | 'inst_100'
  | 'inst_150'
  | 'inst_200'
  | 'inst_300'
  | 'inst_500';
export type PassStatus = 'unregistered' | 'trial' | 'active' | 'expired';

export interface PassState {
  email: string;
  status: PassStatus;
  planCode: string;
  expiresAt: string | null;
  remainingSec: number;
  serverVerified: boolean;
  institutionName?: string;
}

export interface PassPlan {
  code: PassPlanCode;
  name: string;
  days: number;
  badge: string;
  highlight?: boolean;
  inr: number;
  usd: number;
  features: string[];
}

export interface InstitutionSeatPlan {
  code: PassPlanCode;
  seats: number;
  days: number;
  inr: number;
  usd: number;
  inrPerSeat: number;
  usdPerSeat: number;
  discountPct: number;
  badge?: string;
}

export const INSTITUTION_SEAT_PLANS: InstitutionSeatPlan[] = [
  { code: 'inst_25',  seats: 25,  days: 365, inr: 17475,  usd: 725,  inrPerSeat: 699, usdPerSeat: 29, discountPct: 53 },
  { code: 'inst_50',  seats: 50,  days: 365, inr: 29950,  usd: 1250, inrPerSeat: 599, usdPerSeat: 25, discountPct: 60 },
  { code: 'inst_75',  seats: 75,  days: 365, inr: 41175,  usd: 1650, inrPerSeat: 549, usdPerSeat: 22, discountPct: 63 },
  { code: 'inst_100', seats: 100, days: 365, inr: 49900,  usd: 1900, inrPerSeat: 499, usdPerSeat: 19, discountPct: 67, badge: 'Popular Dept' },
  { code: 'inst_150', seats: 150, days: 365, inr: 67350,  usd: 2550, inrPerSeat: 449, usdPerSeat: 17, discountPct: 70 },
  { code: 'inst_200', seats: 200, days: 365, inr: 79800,  usd: 3000, inrPerSeat: 399, usdPerSeat: 15, discountPct: 73 },
  { code: 'inst_300', seats: 300, days: 365, inr: 104700, usd: 3900, inrPerSeat: 349, usdPerSeat: 13, discountPct: 77 },
  { code: 'inst_500', seats: 500, days: 365, inr: 149500, usd: 5500, inrPerSeat: 299, usdPerSeat: 11, discountPct: 80, badge: 'Best Campus Value' },
];

export const PASS_PLANS: PassPlan[] = [
  {
    code: 'pass_7d',
    name: '7-Day Sprint',
    days: 7,
    badge: 'Urgent Deadline',
    inr: 99,
    usd: 5,
    features: ['All 19 modules unlocked', 'Full PDF / PPTX / Word / XLSX / ZIP', 'M17 600 DPI & M18 LaTeX exports'],
  },
  {
    code: 'pass_30d',
    name: '30-Day Monthly',
    days: 30,
    badge: 'Active Project',
    inr: 249,
    usd: 15,
    features: ['Everything in 7-Day Sprint', 'Unlimited saved batches & figures', 'Stackable pass days on renewal'],
  },
  {
    code: 'pass_90d',
    name: '90-Day Semester',
    days: 90,
    badge: 'Best Value ⭐',
    highlight: true,
    inr: 599,
    usd: 35,
    features: ['Full M.Pharm / PhD semester', 'Only ₹200/mo (~$11.67/mo)', 'Full M19 proposal & Viva hub'],
  },
  {
    code: 'pass_365d',
    name: '365-Day Annual',
    days: 365,
    badge: 'Faculty / Lab',
    inr: 1499,
    usd: 99,
    features: ['Year-round R&D & teaching access', 'Only ₹125/mo (~$8.25/mo)', 'Priority feature updates'],
  },
];

const LOCAL_KEY = '19bench_pass_state_v1';
const TRIAL_DURATION_SEC = 48 * 3600;

export function detectDefaultCurrency(): PassCurrency {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
  } catch {
    // ignore
  }
  return 'USD';
}

export function formatRemainingShort(sec: number): string {
  if (sec <= 0) return 'Expired';
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days >= 1) return `${days}d ${hours}h left`;
  if (hours >= 1) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export function loadStoredPassState(): PassState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) {
      return { email: '', status: 'unregistered', planCode: 'none', expiresAt: null, remainingSec: 0, serverVerified: false };
    }
    const parsed = JSON.parse(raw) as PassState;
    if (!parsed.expiresAt) return parsed;
    const rem = Math.max(0, Math.floor((new Date(parsed.expiresAt).getTime() - Date.now()) / 1000));
    const status: PassStatus = rem <= 0 ? 'expired' : parsed.planCode === 'trial_48h' ? 'trial' : 'active';
    return { ...parsed, remainingSec: rem, status };
  } catch {
    return { email: '', status: 'unregistered', planCode: 'none', expiresAt: null, remainingSec: 0, serverVerified: false };
  }
}

export function saveStoredPassState(state: PassState): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/** Check pass status with Hostinger PHP/MySQL API; starts one-time 48h server trial if new email. */
export async function checkOrStartPass(emailRaw: string): Promise<{ state: PassState; message: string; configured: boolean }> {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    const resp = await fetch('/api/check_pass.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await resp.json();
    if (resp.status === 503 && data?.configured === false) {
      // Server config.php not uploaded yet -> start local preview 48h timer
      const existing = loadStoredPassState();
      const exp = existing.email === email && existing.expiresAt
        ? existing.expiresAt
        : new Date(Date.now() + TRIAL_DURATION_SEC * 1000).toISOString();
      const rem = Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
      const state: PassState = {
        email,
        status: rem > 0 ? 'trial' : 'expired',
        planCode: 'trial_48h',
        expiresAt: exp,
        remainingSec: rem,
        serverVerified: false,
      };
      saveStoredPassState(state);
      return { state, configured: false, message: '48-hour preview trial active (add Hostinger config.php for live Razorpay + MySQL sync).' };
    }
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not verify pass status.');
    }
    const state: PassState = {
      email: data.email,
      status: data.status,
      planCode: data.planCode,
      expiresAt: data.expiresAt,
      remainingSec: Number(data.remainingSec || 0),
      serverVerified: true,
    };
    saveStoredPassState(state);
    return {
      state,
      configured: true,
      message: state.status === 'trial'
        ? `48-hour free trial active (${formatRemainingShort(state.remainingSec)}).`
        : state.status === 'active'
        ? `Active pass verified (${formatRemainingShort(state.remainingSec)}).`
        : 'Your 48-hour trial has ended. Recharge any pass below to unlock full editing & exports.',
    };
  } catch (err) {
    if (err instanceof TypeError) {
      // Offline / local dev fallback
      const existing = loadStoredPassState();
      const exp = existing.email === email && existing.expiresAt
        ? existing.expiresAt
        : new Date(Date.now() + TRIAL_DURATION_SEC * 1000).toISOString();
      const rem = Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000));
      const state: PassState = {
        email,
        status: rem > 0 ? 'trial' : 'expired',
        planCode: 'trial_48h',
        expiresAt: exp,
        remainingSec: rem,
        serverVerified: false,
      };
      saveStoredPassState(state);
      return { state, configured: false, message: 'Offline preview 48-hour trial started locally.' };
    }
    throw err;
  }
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.getElementById('razorpay-checkout-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/** Create server-authoritative Razorpay order, open official checkout, and verify HMAC signature. */
export async function startRazorpayCheckout(
  emailRaw: string,
  planCode: PassPlanCode,
  currency: PassCurrency
): Promise<PassState> {
  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter your email first to link your pass.');
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load Razorpay Checkout script. Check your internet connection.');
  }

  const orderResp = await fetch('/api/create_order.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, planCode, currency }),
  });
  const orderData = await orderResp.json();
  if (!orderResp.ok || !orderData?.ok) {
    throw new Error(orderData?.error || 'Server payment API is not configured yet (copy config.example.php to config.php on Hostinger).');
  }

  return new Promise<PassState>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: orderData.keyId,
      amount: orderData.amount,
      currency: orderData.currency,
      name: '19Bench',
      description: `${orderData.label} (${orderData.days} Days)`,
      order_id: orderData.orderId,
      prefill: { email },
      theme: { color: '#F59E0B' },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyResp = await fetch('/api/verify_payment.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const vData = await verifyResp.json();
          if (!verifyResp.ok || !vData?.ok) {
            reject(new Error(vData?.error || 'Payment signature verification failed.'));
            return;
          }
          const nextState: PassState = {
            email: vData.email,
            status: 'active',
            planCode: vData.planCode,
            expiresAt: vData.expiresAt,
            remainingSec: Number(vData.remainingSec || 0),
            serverVerified: true,
          };
          saveStoredPassState(nextState);
          resolve(nextState);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Verification network error.'));
        }
      },
      modal: {
        ondismiss: () => reject(new Error('Checkout cancelled.')),
      },
    });
    rzp.open();
  });
}
