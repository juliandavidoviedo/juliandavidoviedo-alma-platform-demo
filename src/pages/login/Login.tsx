import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, LogOut } from 'lucide-react';
import { APP_MODE, api, clearSession, HOME_BY_ROLE, saveSession, useSession } from '../../lib/api';
import type { AuthRole } from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Field, Notice } from '../../components/mvp/shared';
import { INPUT_CLASS, errorText } from '../../components/mvp/labels';

const ROLE_LABELS: Record<AuthRole, string> = {
  STAFF: 'Gestión',
  TEACHER: 'Profesor',
  STUDENT: 'Estudiante',
};

/** Synthetic demo accounts — they exist only in the in-memory mock adapter. */
const DEMO_ACCOUNTS: { role: AuthRole; phone: string }[] = [
  { role: 'STAFF', phone: '3000000001' },
  { role: 'TEACHER', phone: '3000000002' },
  { role: 'STUDENT', phone: '3000000003' },
];

/** Only same-app paths are accepted as `next`, never an absolute URL. */
function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

export function Login() {
  const session = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(p: string, code: string) {
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.auth.login({ phone: p.replace(/\D/g, ''), pin: code });
      saveSession(result);
      navigate(next ?? HOME_BY_ROLE[result.profile.role], { replace: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void signIn(phone, pin);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6">
      <p className="text-sm text-alma-text-muted">Equipo y estudiantes</p>
      <h1 className="mt-1 font-display text-3xl text-alma-text">Ingresar</h1>

      {session ? (
        <Card elevated className="mt-6 flex flex-col gap-3">
          <p className="text-sm text-alma-text-secondary">
            Sesión activa como{' '}
            <span className="font-medium text-alma-text">
              {session.profile.firstName} {session.profile.lastName}
            </span>{' '}
            ({ROLE_LABELS[session.profile.role]}).
          </p>
          <Link
            to={HOME_BY_ROLE[session.profile.role]}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-alma-gold px-5 text-[0.95rem] font-semibold text-alma-bg hover:bg-alma-gold/90"
          >
            Ir a mi espacio
          </Link>
          <Button variant="secondary" onClick={() => clearSession()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Cerrar sesión
          </Button>
        </Card>
      ) : (
        <Card className="mt-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field label="Teléfono celular">
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="username"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label="PIN" hint="4 dígitos">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                pattern="\d{4}"
                maxLength={4}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                className={[INPUT_CLASS, 'tracking-[0.4em]'].join(' ')}
              />
            </Field>
            {error ? <Notice tone="warning">{error}</Notice> : null}
            <Button type="submit" disabled={submitting}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Ingresando…' : 'Ingresar'}
            </Button>
          </form>
        </Card>
      )}

      {APP_MODE === 'demo' && !session ? (
        <Card className="mt-4">
          <p className="text-sm font-medium text-alma-text">Cuentas de demostración</p>
          <p className="mt-1 text-xs text-alma-text-muted">Datos ficticios, PIN 1234. Solo existen en esta demo.</p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {DEMO_ACCOUNTS.map((a) => (
              <Button key={a.role} variant="secondary" disabled={submitting} onClick={() => void signIn(a.phone, '1234')}>
                {ROLE_LABELS[a.role]}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
