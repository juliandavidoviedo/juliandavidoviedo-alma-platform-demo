import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../lib/api';
import type { AccountStatement, EnrollmentCandidate, MarkPaidResult, OverdueRow } from '../../../lib/api';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { AlmaLoader } from '../../../components/ui/AlmaLoader';
import { Notice, PaymentFields, ReceiptSummary } from '../../../components/mvp/shared';
import { EMPTY_PAYMENT, errorText, toPaymentInput, type PaymentDraft } from '../../../components/mvp/labels';
import { formatCOP, formatDateLong } from '../../../lib/format';
import { StatementView } from '../../student/StudentAccount';
import { StudentLookup } from './StudentLookup';

/**
 * Mensualidades sin pagar (docs/09 §1.3): cobros abiertos ordenados por días
 * de mora, con "marcar pagado" (recibo consecutivo y renovación del plan),
 * más consulta del estado de cuenta de cualquier estudiante por cédula.
 */
export function AccountPanel() {
  const [rows, setRows] = useState<OverdueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lastPaid, setLastPaid] = useState<MarkPaidResult | null>(null);
  const [statement, setStatement] = useState<AccountStatement | null>(null);
  const [statementError, setStatementError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.account
      .overdue()
      .then((r) => setRows([...r].sort((a, b) => b.daysOverdue - a.daysOverdue || a.fullName.localeCompare(b.fullName, 'es'))))
      .catch((e) => {
        setRows([]);
        setError(errorText(e));
      });
  }, []);

  useEffect(load, [load]);

  function showStatement(studentId: string) {
    setStatement(null);
    setStatementError(null);
    api.account
      .statement(studentId)
      .then(setStatement)
      .catch((e) => setStatementError(errorText(e)));
  }

  function onLookup(c: EnrollmentCandidate | null) {
    setStatement(null);
    setStatementError(null);
    if (c && !c.found) setStatementError('No hay estudiante con esa cédula.');
    if (c?.studentId) showStatement(c.studentId);
  }

  const total = (rows ?? []).reduce((acc, r) => acc + r.amountCop, 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-xl text-alma-text">Mensualidades sin pagar</h3>
          {rows && rows.length > 0 ? (
            <span className="text-sm text-alma-text-secondary">
              {rows.length} · {formatCOP(total)}
            </span>
          ) : null}
        </div>
        {lastPaid ? (
          <div className="flex flex-col gap-2">
            <ReceiptSummary receipt={lastPaid.receipt} />
            {lastPaid.membership ? (
              <Notice tone="success">
                Plan renovado: {lastPaid.membership.planName}, vigente hasta {formatDateLong(lastPaid.membership.endsOn)}.
              </Notice>
            ) : null}
          </div>
        ) : null}
        {error ? <Notice tone="warning">{error}</Notice> : null}
        {rows === null ? (
          <AlmaLoader label="Cargando cobros…" />
        ) : rows.length === 0 && !error ? (
          <Card>
            <p className="text-sm text-alma-text-secondary">No hay mensualidades vencidas. Todo al día.</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.accountItemId}>
                <OverdueCard
                  row={r}
                  open={openId === r.accountItemId}
                  onToggle={() => setOpenId(openId === r.accountItemId ? null : r.accountItemId)}
                  onStatement={() => showStatement(r.studentId)}
                  onPaid={(res) => {
                    setLastPaid(res);
                    setOpenId(null);
                    load();
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Card>
          <p className="mb-2 text-sm font-medium text-alma-text">Estado de cuenta</p>
          <StudentLookup onResult={onLookup} />
        </Card>
        {statementError ? <Notice tone="warning">{statementError}</Notice> : null}
        {statement ? (
          <Card>
            <p className="mb-3 font-display text-lg text-alma-text">{statement.fullName}</p>
            <StatementView statement={statement} />
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function OverdueCard({
  row,
  open,
  onToggle,
  onStatement,
  onPaid,
}: {
  row: OverdueRow;
  open: boolean;
  onToggle: () => void;
  onStatement: () => void;
  onPaid: (r: MarkPaidResult) => void;
}) {
  const [payment, setPayment] = useState<PaymentDraft>(EMPTY_PAYMENT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      onPaid(await api.account.markPaid({ accountItemId: row.accountItemId, payment: toPaymentInput(row.amountCop, payment) }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={row.daysOverdue > 0 ? 'border-alma-wine/40' : ''}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-alma-text">{row.fullName}</p>
          <p className="text-sm text-alma-text-muted">
            {row.groupName ?? 'Sin grupo'}
            {row.phone ? ` · ${row.phone}` : ''}
          </p>
        </div>
        <Badge tone={row.daysOverdue > 0 ? 'danger' : 'gold'}>
          {row.daysOverdue > 0 ? `${row.daysOverdue} días de mora` : 'Vence hoy'}
        </Badge>
      </div>
      <p className="mt-2 text-sm text-alma-text-secondary">{row.description}</p>
      <p className="text-sm text-alma-text">
        {formatCOP(row.amountCop)} · venció el {formatDateLong(row.dueDate)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant={open ? 'secondary' : 'primary'} onClick={onToggle} aria-expanded={open}>
          {open ? 'Cancelar' : 'Marcar pagado'}
        </Button>
        <Button variant="secondary" onClick={onStatement}>
          Estado de cuenta
        </Button>
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-3 border-t border-alma-border pt-3">
          <PaymentFields value={payment} onChange={setPayment} />
          {error ? <Notice tone="warning">{error}</Notice> : null}
          <Button disabled={busy} onClick={() => void pay()}>
            {busy ? 'Registrando…' : `Registrar pago de ${formatCOP(row.amountCop)}`}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
