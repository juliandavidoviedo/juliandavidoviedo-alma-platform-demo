import { useState } from 'react';
import { Link } from 'react-router-dom';
import { APP_MODE, clearSession, useSession } from '../../../lib/api';
import { EnrollmentPanel } from './EnrollmentPanel';
import { SessionsPanel } from './SessionsPanel';
import { AccountPanel } from './AccountPanel';
import { CashPanel } from './CashPanel';

type Panel = 'inscribir' | 'clases' | 'mensualidades' | 'caja';

const PANELS: [Panel, string][] = [
  ['inscribir', 'Inscribir estudiante'],
  ['clases', 'Lista de clase'],
  ['mensualidades', 'Mensualidades'],
  ['caja', 'Caja'],
];

const LINK_CLASS =
  'inline-flex min-h-[44px] items-center rounded-full border border-alma-border px-4 text-sm font-medium text-alma-text-secondary transition-colors hover:text-alma-gold';

/** Academia — the MVP launch operation (docs/09 §1), mounted as a tab of Gestión. */
export function MvpPanels() {
  const [panel, setPanel] = useState<Panel>('inscribir');
  const session = useSession();

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/teacher" className={LINK_CLASS}>
          Vista profesor
        </Link>
        {APP_MODE === 'demo' ? (
          <Link to="/student/cuenta" className={LINK_CLASS}>
            Vista estudiante
          </Link>
        ) : null}
        {session ? (
          <button type="button" className={LINK_CLASS} onClick={() => clearSession()}>
            Salir ({session.profile.firstName})
          </button>
        ) : (
          <Link to="/ingresar?next=/gestion" className={LINK_CLASS}>
            Ingresar
          </Link>
        )}
        {APP_MODE === 'demo' ? (
          <span className="text-xs text-alma-text-muted">Demo: datos ficticios en memoria, se reinician al recargar.</span>
        ) : null}
      </div>

      <nav aria-label="Operación de la academia" className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {PANELS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setPanel(value)}
            aria-pressed={panel === value}
            className={[
              'min-h-[44px] rounded-xl border px-4 text-sm font-medium transition-colors',
              panel === value
                ? 'border-alma-gold bg-alma-gold/10 text-alma-gold'
                : 'border-alma-border bg-alma-surface text-alma-text-secondary hover:text-alma-text',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-5">
        {panel === 'inscribir' && <EnrollmentPanel />}
        {panel === 'clases' && <SessionsPanel />}
        {panel === 'mensualidades' && <AccountPanel />}
        {panel === 'caja' && <CashPanel />}
      </div>
    </div>
  );
}
