/**
 * Staff/teacher/student session — the `LoginResult` from `auth.login`.
 *
 * Kept in `sessionStorage` (closing the tab signs out) and every access is
 * wrapped in try/catch: private windows and blocked storage must degrade to
 * "not signed in", never crash a screen. The token is opaque to the browser;
 * `pilot-api.ts` attaches it to each proxied call and the backend validates
 * it. Hiding a route here is navigation, not authorization.
 */
import { useSyncExternalStore } from 'react';
import type { AuthRole, LoginResult } from './mvp-types';

const STORAGE_KEY = 'alma.session.v1';

const listeners = new Set<() => void>();
let cached: LoginResult | null | undefined;

function read(): LoginResult | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LoginResult;
    if (!parsed?.token || !parsed.profile?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isExpired(session: LoginResult): boolean {
  const t = Date.parse(session.expiresAt);
  return Number.isFinite(t) && t <= Date.now();
}

function emit() {
  listeners.forEach((l) => l());
}

export function getSession(): LoginResult | null {
  if (cached === undefined) cached = read();
  if (cached && isExpired(cached)) {
    // No emit here: this runs inside React's getSnapshot.
    cached = null;
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return cached;
}

export function getToken(): string | undefined {
  return getSession()?.token;
}

export function saveSession(session: LoginResult): void {
  cached = session;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable: the session lives only in memory for this tab.
  }
  emit();
}

export function clearSession(): void {
  if (cached === null) return;
  cached = null;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React binding: re-renders on sign-in/sign-out. */
export function useSession(): LoginResult | null {
  return useSyncExternalStore(subscribe, getSession, () => null);
}

export function hasRole(session: LoginResult | null, roles: readonly AuthRole[]): boolean {
  return !!session && roles.includes(session.profile.role);
}

/** Where each role lands after signing in. */
export const HOME_BY_ROLE: Record<AuthRole, string> = {
  STAFF: '/gestion',
  TEACHER: '/teacher',
  STUDENT: '/student/cuenta',
};
