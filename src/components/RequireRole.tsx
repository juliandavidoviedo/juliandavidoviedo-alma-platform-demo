import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { APP_MODE, hasRole, useSession } from '../lib/api';
import type { AuthRole } from '../lib/api';

/**
 * Route guard by role (docs/09 §7). In pilot mode a missing or wrong-role
 * session redirects to /ingresar. In demo mode it passes through, so the
 * public demo (and the RoleSwitcher) keeps working without credentials.
 *
 * This is navigation, not authorization: the backend checks the token's
 * role on every action.
 */
export function RequireRole({ roles, children }: { roles: readonly AuthRole[]; children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  if (APP_MODE === 'demo' || hasRole(session, roles)) return <>{children}</>;
  const next = encodeURIComponent(location.pathname + location.search);
  return <Navigate to={`/ingresar?next=${next}`} replace />;
}
