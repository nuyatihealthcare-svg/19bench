import type { PassState } from './passService';

export type AccountType = 'individual' | 'institution';

export interface AuthUser {
  id: number;
  accountType: AccountType;
  email: string;
  name: string;
  phone: string;
  designation: string;
  institute: string;
  department: string;
  seatCount: number;
  emailVerified: boolean;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface AuthResult {
  ok: boolean;
  needsVerification?: boolean;
  email?: string;
  message?: string;
  error?: string;
  session?: AuthSession;
  pass?: PassState;
}

const SESSION_KEY = '19bench_auth_session_v1';
const PASS_LOCAL_KEY = '19bench_pass_state_v1';
const RESEARCHER_KEY = '19bench_researcher';

function apiUrl(endpoint: string): string {
  return `/api/${endpoint}`;
}

export function loadStoredAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.user?.email || !parsed?.user?.emailVerified) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistAuth(session: AuthSession, pass?: PassState): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  localStorage.setItem(
    RESEARCHER_KEY,
    JSON.stringify({
      name: session.user.name,
      email: session.user.email,
      phone: session.user.phone || '',
      institute: session.user.institute || '',
      designation:
        session.user.designation ||
        (session.user.accountType === 'institution' ? 'Institutional Lab' : 'Researcher'),
      accountType: session.user.accountType,
      signedInAt: new Date().toISOString(),
    })
  );
  if (pass) {
    localStorage.setItem(PASS_LOCAL_KEY, JSON.stringify({ ...pass, serverVerified: true }));
  }
}

export function clearStoredAuth(): void {
  localStorage.removeItem(SESSION_KEY);
}

function normalizePass(raw: any): PassState | undefined {
  if (!raw || !raw.status) return undefined;
  return {
    email: String(raw.email || ''),
    status: raw.status,
    planCode: String(raw.planCode || 'trial_48h'),
    expiresAt: raw.expiresAt || null,
    remainingSec: Number(raw.remainingSec || 0),
    serverVerified: true,
  };
}

async function postJson(endpoint: string, body: Record<string, unknown>, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(apiUrl(endpoint), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = { ok: false, error: `Server returned HTTP ${res.status}.` };
  }
  return { status: res.status, data };
}

export async function registerAccount(payload: {
  accountType: AccountType;
  name: string;
  email: string;
  password: string;
  phone?: string;
  designation?: string;
  institute?: string;
  department?: string;
  seatCount?: number;
}): Promise<AuthResult> {
  const { data } = await postJson('auth_register.php', payload);
  if (!data?.ok) {
    return {
      ok: false,
      needsVerification: Boolean(data?.needsVerification),
      email: data?.email,
      error: data?.error || 'Could not create account. Please try again.',
    };
  }
  return {
    ok: true,
    needsVerification: true,
    email: String(data.email || payload.email).toLowerCase(),
    message: data.message || 'Verification code sent to your email.',
  };
}

export async function verifyEmailOtp(email: string, code: string): Promise<AuthResult> {
  const { data } = await postJson('auth_verify.php', { email, code });
  if (!data?.ok || !data?.token || !data?.user) {
    return {
      ok: false,
      error: data?.error || 'Invalid or expired verification code.',
    };
  }
  const session: AuthSession = { token: String(data.token), user: data.user as AuthUser };
  const pass = normalizePass(data.pass);
  persistAuth(session, pass);
  return { ok: true, session, pass, message: data.message };
}

export async function resendEmailOtp(email: string): Promise<AuthResult> {
  const { data } = await postJson('auth_resend.php', { email });
  if (!data?.ok) {
    return { ok: false, error: data?.error || 'Could not resend verification code.' };
  }
  return { ok: true, message: data.message || 'A new 6-digit code was sent.' };
}

export async function loginAccount(email: string, password: string): Promise<AuthResult> {
  const { data } = await postJson('auth_login.php', { email, password });
  if (!data?.ok) {
    return {
      ok: false,
      needsVerification: Boolean(data?.needsVerification),
      email: data?.email || email.trim().toLowerCase(),
      error: data?.error || 'Invalid email or password.',
    };
  }
  const session: AuthSession = { token: String(data.token), user: data.user as AuthUser };
  const pass = normalizePass(data.pass);
  persistAuth(session, pass);
  return { ok: true, session, pass };
}

export async function fetchSession(token: string): Promise<AuthResult> {
  try {
    const { status, data } = await postJson('auth_session.php', {}, token);
    if (status === 401 || status === 403 || !data?.ok || !data?.user) {
      return { ok: false, error: data?.error || 'Session expired.' };
    }
    const session: AuthSession = { token, user: data.user as AuthUser };
    const pass = normalizePass(data.pass);
    persistAuth(session, pass);
    return { ok: true, session, pass };
  } catch {
    return { ok: false, error: 'Network error while verifying session.' };
  }
}

export async function logoutSession(): Promise<void> {
  const current = loadStoredAuth();
  clearStoredAuth();
  if (current?.token) {
    try {
      await postJson('auth_session.php', { action: 'logout' }, current.token);
    } catch {
      // ignore network error during logout
    }
  }
}

export async function requestPasswordReset(email: string): Promise<AuthResult> {
  const { data } = await postJson('auth_forgot.php', { email });
  if (!data?.ok) {
    return { ok: false, error: data?.error || 'Could not send reset code.' };
  }
  return {
    ok: true,
    email: String(data.email || email.trim().toLowerCase()),
    message: data.message || 'If an account exists, a 6-digit recovery code has been sent.',
  };
}

export async function resetPasswordWithOtp(
  email: string,
  code: string,
  newPassword: string
): Promise<AuthResult> {
  const { data } = await postJson('auth_reset_password.php', { email, code, newPassword });
  if (!data?.ok || !data?.token || !data?.user) {
    return {
      ok: false,
      error: data?.error || 'Could not reset password. Please check your code.',
    };
  }
  const session: AuthSession = { token: String(data.token), user: data.user as AuthUser };
  const pass = normalizePass(data.pass);
  persistAuth(session, pass);
  return { ok: true, session, pass, message: data.message };
}

export interface InstitutionMember {
  full_name: string;
  email: string;
  designation?: string;
  joined_at: string;
}

export interface InstitutionConsoleData {
  ok: boolean;
  error?: string;
  joinCode?: string;
  seatLimit?: number;
  seatsUsed?: number;
  isActive?: boolean;
  members?: InstitutionMember[];
  pass?: PassState;
}

export async function fetchInstitutionConsole(
  token: string,
  action?: 'regenerate'
): Promise<InstitutionConsoleData> {
  const { data } = await postJson('institution_manage.php', action ? { action } : {}, token);
  if (!data?.ok) {
    return { ok: false, error: data?.error || 'Could not load institution seat console.' };
  }
  return {
    ok: true,
    joinCode: String(data.joinCode || ''),
    seatLimit: Number(data.seatLimit || 25),
    seatsUsed: Number(data.seatsUsed || 0),
    isActive: Boolean(data.isActive),
    members: Array.isArray(data.members) ? data.members : [],
    pass: normalizePass(data.pass),
  };
}

export async function redeemJoinCode(token: string, joinCode: string): Promise<AuthResult> {
  const { data } = await postJson('institution_join.php', { joinCode }, token);
  if (!data?.ok) {
    return { ok: false, error: data?.error || 'Could not redeem join code.' };
  }
  const pass = normalizePass(data.pass);
  const current = loadStoredAuth();
  if (current && pass) persistAuth(current, pass);
  return { ok: true, pass, message: data.message || 'Joined institution successfully!' };
}
