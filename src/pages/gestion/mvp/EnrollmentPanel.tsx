import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck } from 'lucide-react';
import { api, REGISTRATION_POLICY_VERSION } from '../../../lib/api';
import type { CompleteEnrollmentResult, EnrollmentCandidate, Group, Plan } from '../../../lib/api';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Field, Notice, PaymentFields, ReceiptSummary } from '../../../components/mvp/shared';
import { EMPTY_PAYMENT, INPUT_CLASS, WEEKDAY_LABELS, errorText, toPaymentInput, type PaymentDraft } from '../../../components/mvp/labels';
import { formatCOP, formatDateLong } from '../../../lib/format';
import { StudentLookup } from './StudentLookup';

const STATUS_LABELS = { PENDING_REVIEW: 'Pre-registro', ACTIVE: 'Activo', INACTIVE: 'Inactivo' } as const;

/**
 * Inscribir estudiante (docs/09 §1.1): cédula → pre-registro → plan + grupo
 * → aviso de privacidad aceptado ante staff → cobro con recibo.
 */
export function EnrollmentPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<EnrollmentCandidate | null>(null);
  const [lookupKey, setLookupKey] = useState(0);
  const [planId, setPlanId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [payment, setPayment] = useState<PaymentDraft>(EMPTY_PAYMENT);
  const [override, setOverride] = useState(false);
  const [overrideAmount, setOverrideAmount] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompleteEnrollmentResult | null>(null);

  function loadCatalog() {
    setCatalogError(null);
    Promise.all([api.catalog.plans(), api.catalog.groups()])
      .then(([p, g]) => {
        setPlans(p.filter((x) => x.active));
        setGroups(g.filter((x) => x.active));
      })
      .catch((e) => setCatalogError(errorText(e)));
  }

  useEffect(loadCatalog, []);

  function reset() {
    setCandidate(null);
    setLookupKey((k) => k + 1);
    setPlanId('');
    setGroupId('');
    setPayment(EMPTY_PAYMENT);
    setOverride(false);
    setOverrideAmount('');
    setOverrideReason('');
    setConsent(false);
    setError(null);
    setResult(null);
  }

  const plan = plans.find((p) => p.planId === planId) ?? null;
  const overrideValue = Number(overrideAmount.replace(/\D/g, ''));
  const amount = override ? overrideValue : (plan?.priceCop ?? 0);
  const alreadyEnrolled =
    !!candidate?.found && (candidate.studentStatus === 'ACTIVE' || !!candidate.currentMembership?.validToday);
  const canSubmit =
    !!candidate?.studentId && !alreadyEnrolled && !!plan && !!groupId && consent && amount > 0 &&
    (!override || overrideReason.trim().length > 0) && !submitting;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit || !candidate?.studentId || !plan) return;
    setSubmitting(true);
    setError(null);
    try {
      const r = await api.enrollment.complete({
        studentId: candidate.studentId,
        planId: plan.planId,
        groupId,
        privacyNoticeAccepted: true,
        policyVersion: REGISTRATION_POLICY_VERSION,
        payment: toPaymentInput(amount, payment),
        ...(override ? { priceOverrideCop: overrideValue, overrideReason: overrideReason.trim() } : {}),
      });
      setResult(r);
      loadCatalog();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <Card elevated className="flex flex-col gap-4">
        <div className="flex items-center gap-2 text-alma-gold">
          <UserCheck className="h-5 w-5" aria-hidden="true" />
          <h3 className="font-display text-xl">Inscripción completa</h3>
        </div>
        <p className="text-sm text-alma-text-secondary">
          {result.membership.planName} en {result.membership.groupName}, vigente del{' '}
          {formatDateLong(result.membership.startsOn)} al {formatDateLong(result.membership.endsOn)}.
        </p>
        <ReceiptSummary receipt={result.receipt} />
        <p className="text-sm text-alma-text-secondary">
          Próximo pago: {formatCOP(result.nextDue.amountCop)} el {formatDateLong(result.nextDue.dueDate)}.
        </p>
        {result.initialPin ? (
          <div className="rounded-xl border border-alma-border bg-alma-bg p-4 text-center">
            <p className="text-xs text-alma-text-muted">PIN inicial del estudiante (se muestra una sola vez)</p>
            <p className="mt-2 font-display text-4xl tracking-[0.3em] text-alma-gold">{result.initialPin}</p>
            <p className="mt-2 text-xs text-alma-text-muted">Entrégalo en persona. Ingresa con su celular y este PIN.</p>
          </div>
        ) : null}
        <Button variant="secondary" onClick={reset}>
          Inscribir a otra persona
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <StudentLookup key={lookupKey} onResult={setCandidate} />
        {candidate && !candidate.found ? (
          <div className="mt-3 flex flex-col gap-2">
            <Notice>No hay pre-registro con esa cédula. Primero llena el formulario de registro con el estudiante.</Notice>
            <Link
              to="/registro-estudiante"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-alma-border bg-alma-surface-elevated px-5 text-sm font-semibold text-alma-text hover:border-alma-text-muted"
            >
              Ir al pre-registro
            </Link>
          </div>
        ) : null}
        {candidate?.found ? (
          <div className="mt-4 rounded-xl border border-alma-border bg-alma-bg p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto font-medium text-alma-text">{candidate.fullName}</p>
              {candidate.studentStatus ? <Badge>{STATUS_LABELS[candidate.studentStatus]}</Badge> : null}
              {candidate.isMinor ? <Badge tone="gold">Menor de edad</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-alma-text-muted">
              {candidate.phone ?? 'Sin teléfono'} · {candidate.hasPrivacyConsent ? 'Aviso de privacidad aceptado' : 'Sin aviso de privacidad'}
            </p>
            {candidate.currentMembership ? (
              <p className="mt-1 text-sm text-alma-text-secondary">
                Último plan: {candidate.currentMembership.planName} · {candidate.currentMembership.groupName} ·{' '}
                {candidate.currentMembership.validToday
                  ? `vigente hasta ${formatDateLong(candidate.currentMembership.endsOn)}`
                  : `venció el ${formatDateLong(candidate.currentMembership.endsOn)}`}
              </p>
            ) : null}
          </div>
        ) : null}
        {alreadyEnrolled ? (
          <div className="mt-3">
            <Notice tone="warning">
              Ya está inscrito. Para renovar, registra el pago en «Mensualidades».
            </Notice>
          </div>
        ) : null}
      </Card>

      {catalogError ? <Notice tone="warning">{catalogError}</Notice> : null}

      {candidate?.found && !alreadyEnrolled ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-alma-text-secondary">Plan</legend>
              <div className="flex flex-col gap-2">
                {plans.map((p) => (
                  <label
                    key={p.planId}
                    className={[
                      'flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2 transition-colors',
                      planId === p.planId ? 'border-alma-gold bg-alma-gold/10' : 'border-alma-border bg-alma-bg',
                    ].join(' ')}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="mvp-plan"
                        value={p.planId}
                        checked={planId === p.planId}
                        onChange={() => setPlanId(p.planId)}
                        className="h-5 w-5 accent-[#c9a227]"
                      />
                      <span>
                        <span className="block text-sm font-medium text-alma-text">{p.name}</span>
                        <span className="block text-xs text-alma-text-muted">
                          {p.planType === 'PACKAGE' ? `${p.classesIncluded} clases` : 'Clases ilimitadas en su grupo'} · {p.validityDays} días
                        </span>
                      </span>
                    </span>
                    <span className="text-sm font-semibold text-alma-text">{formatCOP(p.priceCop)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <Field label="Grupo">
              <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={INPUT_CLASS} required>
                <option value="">Elige un grupo</option>
                {groups.map((g) => {
                  const full = g.enrolledCount >= g.capacity;
                  return (
                    <option key={g.groupId} value={g.groupId} disabled={full}>
                      {g.name} · {WEEKDAY_LABELS[g.weekday]} {g.startTime} · {g.teacherName} · {g.enrolledCount}/{g.capacity}
                      {full ? ' (sin cupo)' : ''}
                    </option>
                  );
                })}
              </select>
            </Field>
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-alma-text-secondary">Valor a cobrar</span>
              <span className="font-display text-2xl text-alma-text">{amount > 0 ? formatCOP(amount) : '—'}</span>
            </div>
            <label className="flex min-h-[44px] items-center gap-3 text-sm text-alma-text-secondary">
              <input
                type="checkbox"
                checked={override}
                onChange={(e) => setOverride(e.target.checked)}
                className="h-5 w-5 accent-[#c9a227]"
              />
              Precio especial
            </label>
            {override ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Valor especial (COP)">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={overrideAmount}
                    onChange={(e) => setOverrideAmount(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </Field>
                <Field label="Motivo">
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </Field>
              </div>
            ) : null}
            <PaymentFields value={payment} onChange={setPayment} />
          </Card>

          <Card>
            <label className="flex min-h-[44px] items-start gap-3 text-sm text-alma-text">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#c9a227]"
              />
              <span>
                {candidate.isMinor ? 'El acudiente leyó y aceptó' : 'El estudiante leyó y aceptó'} el{' '}
                <Link to="/privacidad" target="_blank" className="text-alma-gold underline underline-offset-4">
                  aviso de privacidad
                </Link>{' '}
                (versión {REGISTRATION_POLICY_VERSION}).
              </span>
            </label>
          </Card>

          {error ? <Notice tone="warning">{error}</Notice> : null}
          <Button type="submit" disabled={!canSubmit}>
            {submitting ? 'Registrando…' : `Inscribir y cobrar${amount > 0 ? ` ${formatCOP(amount)}` : ''}`}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
