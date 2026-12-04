import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../lib/api';
import type { CashReport, MvpPaymentMethod } from '../../../lib/api';
import { Card } from '../../../components/ui/Card';
import { AlmaLoader } from '../../../components/ui/AlmaLoader';
import { Field, Notice } from '../../../components/mvp/shared';
import { INPUT_CLASS, MVP_METHOD_LABELS, errorText } from '../../../components/mvp/labels';
import { formatCOP, formatDateTime, isoToday } from '../../../lib/format';

/** Caja: recibos del rango con total y desglose por medio de pago (`account.payments`). */
export function CashPanel() {
  const [fromDate, setFromDate] = useState(isoToday());
  const [toDate, setToDate] = useState(isoToday());
  const [report, setReport] = useState<CashReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!fromDate || !toDate) return;
    setReport(null);
    setError(null);
    api.account
      .payments({ fromDate, toDate })
      .then(setReport)
      .catch((e) => setError(errorText(e)));
  }, [fromDate, toDate]);

  useEffect(load, [load]);

  return (
    <div className="flex flex-col gap-4">
      <Card className="grid grid-cols-2 gap-3">
        <Field label="Desde">
          <input type="date" value={fromDate} max={toDate} onChange={(e) => setFromDate(e.target.value)} className={INPUT_CLASS} />
        </Field>
        <Field label="Hasta">
          <input type="date" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} className={INPUT_CLASS} />
        </Field>
      </Card>
      {error ? <Notice tone="warning">{error}</Notice> : null}
      {!report && !error ? <AlmaLoader label="Cargando caja…" /> : null}
      {report ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card elevated className="col-span-2 sm:col-span-1">
              <p className="text-xs text-alma-text-muted">Total</p>
              <p className="mt-1 font-display text-2xl text-alma-gold">{formatCOP(report.totalCop)}</p>
            </Card>
            {(Object.keys(MVP_METHOD_LABELS) as MvpPaymentMethod[]).map((m) => (
              <Card key={m}>
                <p className="text-xs text-alma-text-muted">{MVP_METHOD_LABELS[m]}</p>
                <p className="mt-1 text-lg text-alma-text">{formatCOP(report.byMethod[m] ?? 0)}</p>
              </Card>
            ))}
          </div>
          {report.receipts.length === 0 ? (
            <p className="text-sm text-alma-text-muted">No hay pagos en este rango.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-alma-border rounded-2xl border border-alma-border bg-alma-surface">
              {report.receipts.map((r) => (
                <li key={r.paymentId} className="flex flex-wrap items-baseline justify-between gap-2 p-4">
                  <div>
                    <p className="text-sm text-alma-text">
                      <span className="font-medium text-alma-gold">{r.receiptLabel}</span> · {r.studentName}
                    </p>
                    <p className="text-xs text-alma-text-muted">
                      {r.description} · {MVP_METHOD_LABELS[r.method]} · {formatDateTime(r.receivedAt)} · {r.receivedBy}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-alma-text">{formatCOP(r.amountCop)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}
