/**
 * Small building blocks shared by the MVP launch screens (Gestión panels,
 * /teacher, /student/cuenta, /ingresar): form fields with ≥44px touch
 * targets, notices, payment fields and receipt summary.
 */
import type { ReactNode } from 'react';
import type { MvpPaymentMethod, Receipt } from '../../lib/api';
import { Badge, type BadgeTone } from '../ui/Badge';
import { formatCOP, formatDateLong } from '../../lib/format';
import { INPUT_CLASS, MVP_METHOD_LABELS, type PaymentDraft } from './labels';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-alma-text-secondary">{label}</span>
      {children}
      {hint ? <span className="text-xs text-alma-text-muted">{hint}</span> : null}
    </label>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  const classes = {
    info: 'border-alma-border bg-alma-surface-elevated text-alma-text-secondary',
    success: 'border-alma-gold/40 bg-alma-gold/10 text-alma-gold',
    warning: 'border-alma-wine/50 bg-alma-wine/10 text-[#e4a3ab]',
  }[tone];
  return (
    <div role={tone === 'warning' ? 'alert' : 'status'} className={['rounded-xl border p-4 text-sm', classes].join(' ')}>
      {children}
    </div>
  );
}

/** Payment method + optional references. The amount is shown by the caller (it is fixed by price). */
export function PaymentFields({ value, onChange }: { value: PaymentDraft; onChange: (v: PaymentDraft) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-alma-text-secondary">Medio de pago</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(MVP_METHOD_LABELS) as MvpPaymentMethod[]).map((m) => (
            <label
              key={m}
              className={[
                'flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border px-3 text-sm font-medium transition-colors',
                value.method === m
                  ? 'border-alma-gold bg-alma-gold/10 text-alma-gold'
                  : 'border-alma-border bg-alma-bg text-alma-text-secondary hover:text-alma-text',
              ].join(' ')}
            >
              <input
                type="radio"
                name="mvp-payment-method"
                value={m}
                checked={value.method === m}
                onChange={() => onChange({ ...value, method: m })}
                className="sr-only"
              />
              {MVP_METHOD_LABELS[m]}
            </label>
          ))}
        </div>
      </fieldset>
      {value.method !== 'CASH' && (
        <Field label="Referencia de la transacción (opcional)">
          <input
            type="text"
            value={value.reference}
            onChange={(e) => onChange({ ...value, reference: e.target.value })}
            className={INPUT_CLASS}
          />
        </Field>
      )}
      <Field label="Recibo externo / factura (opcional)">
        <input
          type="text"
          value={value.externalReceiptRef}
          onChange={(e) => onChange({ ...value, externalReceiptRef: e.target.value })}
          className={INPUT_CLASS}
        />
      </Field>
    </div>
  );
}

export function ReceiptSummary({ receipt }: { receipt: Receipt }) {
  return (
    <div className="rounded-xl border border-alma-gold/40 bg-alma-gold/5 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs uppercase tracking-wide text-alma-text-muted">Recibo</span>
        <span className="font-display text-xl text-alma-gold">{receipt.receiptLabel}</span>
      </div>
      <p className="mt-2 text-sm text-alma-text">{receipt.studentName}</p>
      <p className="text-sm text-alma-text-secondary">{receipt.description}</p>
      <p className="mt-2 text-sm text-alma-text">
        {formatCOP(receipt.amountCop)} · {MVP_METHOD_LABELS[receipt.method]}
        {receipt.reference ? ` · Ref. ${receipt.reference}` : ''}
      </p>
      <p className="mt-1 text-xs text-alma-text-muted">
        Recibido por {receipt.receivedBy} · {formatDateLong(receipt.receivedAt.slice(0, 10))}
      </p>
    </div>
  );
}

export function StatusBadge<K extends string>({ meta, value }: { meta: Record<K, { label: string; tone: BadgeTone }>; value: K }) {
  return <Badge tone={meta[value].tone}>{meta[value].label}</Badge>;
}
