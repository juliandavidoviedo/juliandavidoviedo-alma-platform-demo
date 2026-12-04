import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useSession } from '../../lib/api';
import type { AccountStatement, MembershipSummary } from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AlmaLoader } from '../../components/ui/AlmaLoader';
import { BackLink } from '../../components/BackLink';
import { Notice, StatusBadge } from '../../components/mvp/shared';
import { ITEM_STATUS_META, errorText } from '../../components/mvp/labels';
import { formatCOP, formatDateLong } from '../../lib/format';

/** Synthetic student shown in demo mode when nobody is signed in. */
const DEMO_STUDENT_ID = 'EST-001';

export function MembershipCard({ membership }: { membership: MembershipSummary | null }) {
  if (!membership) {
    return (
      <Card>
        <p className="text-sm text-alma-text-secondary">Sin plan activo.</p>
      </Card>
    );
  }
  const isPackage = membership.planType === 'PACKAGE';
  return (
    <Card elevated>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-alma-text-muted">Plan</p>
          <p className="font-display text-xl text-alma-text">{membership.planName}</p>
          <p className="text-sm text-alma-text-secondary">{membership.groupName}</p>
        </div>
        <Badge tone={membership.validToday ? 'success' : 'danger'}>{membership.validToday ? 'Vigente' : 'Vencido'}</Badge>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-alma-text-muted">Vigencia</dt>
          <dd className="text-alma-text">
            {formatDateLong(membership.startsOn)} – {formatDateLong(membership.endsOn)}
          </dd>
        </div>
        <div>
          <dt className="text-alma-text-muted">{membership.validToday ? 'Días restantes' : 'Estado'}</dt>
          <dd className="text-alma-text">{membership.validToday ? membership.daysLeft : 'Renovar plan'}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-alma-text-muted">Clases</dt>
          <dd className="text-alma-text">
            {isPackage
              ? `${membership.classesRemaining ?? 0} de ${membership.classesIncluded ?? 0} disponibles (${membership.classesUsed} usadas)`
              : `Ilimitadas · ${membership.classesUsed} tomadas`}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

/** Estado de cuenta: balances + every charge with its status and receipt. Reused by Gestión. */
export function StatementView({ statement }: { statement: AccountStatement }) {
  return (
    <div className="flex flex-col gap-4">
      <MembershipCard membership={statement.currentMembership} />
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs text-alma-text-muted">Saldo pendiente</p>
          <p className="mt-1 font-display text-2xl text-alma-text">{formatCOP(statement.openBalanceCop)}</p>
        </Card>
        <Card className={statement.overdueBalanceCop > 0 ? 'border-alma-wine/50' : ''}>
          <p className="text-xs text-alma-text-muted">En mora</p>
          <p
            className={[
              'mt-1 font-display text-2xl',
              statement.overdueBalanceCop > 0 ? 'text-[#e4a3ab]' : 'text-alma-text',
            ].join(' ')}
          >
            {formatCOP(statement.overdueBalanceCop)}
          </p>
        </Card>
      </div>
      <section>
        <h2 className="font-display text-lg text-alma-text">Movimientos</h2>
        {statement.items.length === 0 ? (
          <p className="mt-2 text-sm text-alma-text-muted">Aún no hay cobros registrados.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {statement.items.map((item) => (
              <li key={item.accountItemId} className="rounded-xl border border-alma-border bg-alma-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-alma-text">{item.description}</p>
                  <StatusBadge meta={ITEM_STATUS_META} value={item.status} />
                </div>
                <p className="mt-1 text-sm text-alma-text">{formatCOP(item.amountCop)}</p>
                <p className="mt-1 text-xs text-alma-text-muted">
                  {item.status === 'OPEN' ? 'Vence' : 'Fecha'} {formatDateLong(item.dueDate)}
                  {item.receiptLabel ? ` · Recibo ${item.receiptLabel}` : ''}
                  {item.daysOverdue > 0 ? ` · ${item.daysOverdue} días de mora` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function StudentAccount() {
  const session = useSession();
  const studentId = session?.profile.studentId ?? DEMO_STUDENT_ID;
  const [statement, setStatement] = useState<AccountStatement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.account
      .statement(studentId)
      .then(setStatement)
      .catch((e) => setError(errorText(e)));
  }, [studentId]);

  useEffect(load, [load]);

  return (
    <div className="mx-auto max-w-md px-4 py-8 sm:px-6">
      <BackLink to="/student" label="Mi portal" />
      <p className="mt-2 text-sm text-alma-text-muted">Estado de cuenta</p>
      <h1 className="mt-1 font-display text-2xl text-alma-text">{statement?.fullName ?? 'Mi cuenta'}</h1>
      <div className="mt-6">
        {error ? (
          <div className="flex flex-col gap-3">
            <Notice tone="warning">{error}</Notice>
            <Button variant="secondary" onClick={load}>
              Reintentar
            </Button>
            <Link to="/ingresar" className="text-center text-sm text-alma-gold underline-offset-4 hover:underline">
              Ingresar
            </Link>
          </div>
        ) : statement ? (
          <StatementView statement={statement} />
        ) : (
          <AlmaLoader label="Cargando tu estado de cuenta…" />
        )}
      </div>
      <p className="mt-6 text-xs text-alma-text-muted">
        Los pagos se registran en recepción. Si ves algo que no corresponde, pregunta en Gestión.
      </p>
    </div>
  );
}
