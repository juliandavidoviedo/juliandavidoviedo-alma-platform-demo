import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, CalendarPlus } from 'lucide-react';
import { api } from '../../../lib/api';
import type { EnrollmentCandidate, MarkNotGivenResult, Receipt, SessionRoster, SessionSummary } from '../../../lib/api';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { AlmaLoader } from '../../../components/ui/AlmaLoader';
import { Field, Notice, PaymentFields, ReceiptSummary, StatusBadge } from '../../../components/mvp/shared';
import { ATTENDEE_TYPE_META, DEFAULT_DROP_IN_PRICE_COP, EMPTY_PAYMENT, INPUT_CLASS, ROSTER_ALERT_LABELS, SESSION_STATUS_META, errorText, toPaymentInput, type PaymentDraft } from '../../../components/mvp/labels';
import { addDaysIso, formatCOP, formatDateLong, formatDateWithWeekday, isoToday } from '../../../lib/format';
import { StudentLookup } from './StudentLookup';

function mondayOf(iso: string): string {
  const day = new Date(`${iso}T00:00:00`).getDay(); // 0 = Sunday
  return addDaysIso(iso, day === 0 ? -6 : 1 - day);
}

function sessionLabel(s: SessionSummary): string {
  return `${s.groupName ?? 'Sesión extra'} · ${formatDateWithWeekday(s.date)} ${s.startTime}`;
}

type Action = 'suelta' | 'reposicion' | 'noDictada' | null;

/**
 * Lista de clase (docs/09 §1.4 y §1.6): roster por sesión con INSCRITO /
 * SUELTA / REPOSICION, alta de suelta (pagada) y de reposición (plan
 * vigente + cupo), y "no dictada" con traslado a una sesión de reemplazo.
 */
export function SessionsPanel() {
  const today = isoToday();
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roster, setRoster] = useState<SessionRoster | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning'; text: string } | null>(null);
  const [generating, setGenerating] = useState(false);

  const weekEnd = addDaysIso(weekStart, 6);

  const loadSessions = useCallback(() => {
    setSessions(null);
    api.sessions
      .list({ fromDate: weekStart, toDate: weekEnd })
      .then((list) => {
        setSessions(list);
        setSelectedId((cur) => (cur && list.some((s) => s.sessionId === cur) ? cur : null));
      })
      .catch((e) => {
        setSessions([]);
        setNotice({ tone: 'warning', text: errorText(e) });
      });
  }, [weekStart, weekEnd]);

  useEffect(loadSessions, [loadSessions]);

  const loadRoster = useCallback((sessionId: string) => {
    setRoster(null);
    api.sessions
      .roster(sessionId)
      .then(setRoster)
      .catch((e) => setNotice({ tone: 'warning', text: errorText(e) }));
  }, []);

  useEffect(() => {
    setAction(null);
    if (selectedId) loadRoster(selectedId);
    else setRoster(null);
  }, [selectedId, loadRoster]);

  function applyRoster(r: SessionRoster) {
    setRoster(r);
    setSessions((list) => list?.map((s) => (s.sessionId === r.session.sessionId ? r.session : s)) ?? list);
  }

  async function generate() {
    setGenerating(true);
    setNotice(null);
    try {
      const r = await api.sessions.generate({ fromDate: weekStart, toDate: weekEnd });
      setNotice({ tone: 'success', text: `Sesiones creadas: ${r.created}. Ya existían: ${r.skipped}.` });
      loadSessions();
    } catch (e) {
      setNotice({ tone: 'warning', text: errorText(e) });
    } finally {
      setGenerating(false);
    }
  }

  const byDate = new Map<string, SessionSummary[]>();
  for (const s of sessions ?? []) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-3">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Button variant="secondary" aria-label="Semana anterior" onClick={() => setWeekStart(addDaysIso(weekStart, -7))}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <p className="text-center text-sm text-alma-text">
              {formatDateLong(weekStart)} – {formatDateLong(weekEnd)}
            </p>
            <Button variant="secondary" aria-label="Semana siguiente" onClick={() => setWeekStart(addDaysIso(weekStart, 7))}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <Button variant="secondary" disabled={generating} onClick={() => void generate()}>
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            {generating ? 'Generando…' : 'Generar sesiones de la semana'}
          </Button>
        </Card>

        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

        {sessions === null ? (
          <AlmaLoader label="Cargando sesiones…" />
        ) : sessions.length === 0 ? (
          <p className="text-sm text-alma-text-muted">No hay sesiones esta semana. Genéralas desde los grupos.</p>
        ) : (
          [...byDate.entries()].map(([date, list]) => (
            <section key={date}>
              <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-alma-text-muted">
                {date === today ? 'Hoy · ' : ''}
                {formatDateWithWeekday(date)}
              </h3>
              <ul className="flex flex-col gap-2">
                {list.map((s) => (
                  <li key={s.sessionId}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(s.sessionId)}
                      aria-pressed={s.sessionId === selectedId}
                      className={[
                        'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left transition-colors',
                        s.sessionId === selectedId
                          ? 'border-alma-gold bg-alma-gold/10'
                          : 'border-alma-border bg-alma-surface hover:border-alma-text-muted',
                      ].join(' ')}
                    >
                      <span>
                        <span className="block text-sm font-medium text-alma-text">
                          {s.startTime} · {s.groupName ?? 'Sesión extra'}
                        </span>
                        <span className="block text-xs text-alma-text-muted">
                          {s.teacherName} · {s.room} · {s.attendeeCount}/{s.capacity}
                        </span>
                      </span>
                      <StatusBadge meta={SESSION_STATUS_META} value={s.status} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div>
        {!selectedId ? (
          <Card>
            <p className="text-sm text-alma-text-secondary">Elige una sesión para ver su lista de clase.</p>
          </Card>
        ) : !roster ? (
          <AlmaLoader label="Cargando lista…" />
        ) : (
          <RosterCard
            roster={roster}
            action={action}
            setAction={setAction}
            onRoster={applyRoster}
            onSessionsChanged={loadSessions}
          />
        )}
      </div>
    </div>
  );
}

function RosterCard({
  roster,
  action,
  setAction,
  onRoster,
  onSessionsChanged,
}: {
  roster: SessionRoster;
  action: Action;
  setAction: (a: Action) => void;
  onRoster: (r: SessionRoster) => void;
  onSessionsChanged: () => void;
}) {
  const s = roster.session;
  const scheduled = s.status === 'SCHEDULED';
  const over = roster.attendees.length > s.capacity;

  return (
    <Card elevated className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto font-display text-xl text-alma-text">{s.groupName ?? 'Sesión extra'}</h3>
          <StatusBadge meta={SESSION_STATUS_META} value={s.status} />
        </div>
        <p className="text-sm text-alma-text-muted">
          {formatDateWithWeekday(s.date)} · {s.startTime}–{s.endTime} · {s.room} · {s.teacherName}
        </p>
        <p className={['mt-1 text-sm', over || roster.capacityLeft === 0 ? 'text-[#e4a3ab]' : 'text-alma-text-secondary'].join(' ')}>
          {roster.attendees.length}/{s.capacity} en lista ·{' '}
          {over ? 'sobrecupo' : roster.capacityLeft === 0 ? 'sin cupo' : `${roster.capacityLeft} cupos libres`}
        </p>
        {s.status === 'NOT_GIVEN' && s.replacementSessionId ? (
          <p className="mt-1 text-sm text-alma-text-secondary">Trasladada a la sesión de reemplazo.</p>
        ) : null}
      </div>

      <ul className="flex flex-col divide-y divide-alma-border rounded-xl border border-alma-border">
        {roster.attendees.length === 0 ? (
          <li className="p-3 text-sm text-alma-text-muted">Sin estudiantes en la lista.</li>
        ) : (
          roster.attendees.map((a) => (
            <li key={a.studentId} className="flex flex-wrap items-center gap-2 p-3">
              <span className="mr-auto text-sm text-alma-text">{a.fullName}</span>
              <Badge tone={ATTENDEE_TYPE_META[a.attendeeType].tone}>{ATTENDEE_TYPE_META[a.attendeeType].label}</Badge>
              {a.alert ? <Badge tone="danger">{ROSTER_ALERT_LABELS[a.alert]}</Badge> : null}
              {a.attendance ? (
                <Badge tone={a.attendance === 'PRESENT' ? 'success' : 'neutral'}>
                  {a.attendance === 'PRESENT' ? 'Presente' : 'Ausente'}
                </Badge>
              ) : null}
            </li>
          ))
        )}
      </ul>

      {scheduled ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {([
            ['suelta', 'Agregar suelta'],
            ['reposicion', 'Agregar reposición'],
            ['noDictada', 'Marcar no dictada'],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              variant={value === 'noDictada' ? 'danger' : 'secondary'}
              aria-pressed={action === value}
              className={action === value ? 'border-alma-gold text-alma-gold' : ''}
              onClick={() => setAction(action === value ? null : value)}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}

      {scheduled && action === 'suelta' ? <DropInForm roster={roster} onRoster={onRoster} /> : null}
      {scheduled && action === 'reposicion' ? <MakeUpForm roster={roster} onRoster={onRoster} /> : null}
      {scheduled && action === 'noDictada' ? (
        <NotGivenForm
          roster={roster}
          onDone={(updated) => {
            onRoster(updated);
            setAction(null);
            onSessionsChanged();
          }}
        />
      ) : null}
    </Card>
  );
}

function CandidateLine({ candidate }: { candidate: EnrollmentCandidate }) {
  return (
    <p className="text-sm text-alma-text">
      {candidate.fullName}
      <span className="text-alma-text-muted"> · {candidate.phone ?? 'sin teléfono'}</span>
    </p>
  );
}

function DropInForm({ roster, onRoster }: { roster: SessionRoster; onRoster: (r: SessionRoster) => void }) {
  const [candidate, setCandidate] = useState<EnrollmentCandidate | null>(null);
  const [amount, setAmount] = useState(String(DEFAULT_DROP_IN_PRICE_COP));
  const [payment, setPayment] = useState<PaymentDraft>(EMPTY_PAYMENT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const inRoster = !!candidate?.studentId && roster.attendees.some((a) => a.studentId === candidate.studentId);
  const value = Number(amount.replace(/\D/g, ''));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!candidate?.studentId) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.sessions.addDropIn({
        sessionId: roster.session.sessionId,
        studentId: candidate.studentId,
        payment: toPaymentInput(value, payment),
      });
      setReceipt(r.receipt);
      onRoster(r.roster);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (receipt) return <ReceiptSummary receipt={receipt} />;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-alma-border p-4">
      <p className="text-sm font-medium text-alma-text">Clase suelta (pagada, no descuenta)</p>
      <StudentLookup onResult={setCandidate} />
      {candidate && !candidate.found ? <Notice>No hay estudiante con esa cédula. Haz primero el pre-registro.</Notice> : null}
      {candidate?.found ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <CandidateLine candidate={candidate} />
          {inRoster ? <Notice tone="warning">Ya está en la lista de esta clase.</Notice> : null}
          {roster.capacityLeft === 0 ? <Notice tone="warning">La clase no tiene cupo.</Notice> : null}
          <Field label="Valor (COP)">
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
          <PaymentFields value={payment} onChange={setPayment} />
          {error ? <Notice tone="warning">{error}</Notice> : null}
          <Button type="submit" disabled={busy || inRoster || roster.capacityLeft === 0 || value <= 0}>
            {busy ? 'Registrando…' : `Cobrar ${value > 0 ? formatCOP(value) : ''} y agregar`}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function MakeUpForm({ roster, onRoster }: { roster: SessionRoster; onRoster: (r: SessionRoster) => void }) {
  const [candidate, setCandidate] = useState<EnrollmentCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const date = roster.session.date;
  const m = candidate?.currentMembership ?? null;
  const planValid = !!m && m.status !== 'WITHDRAWN' && m.startsOn <= date && date <= m.endsOn;
  const inRoster = !!candidate?.studentId && roster.attendees.some((a) => a.studentId === candidate.studentId);
  const hasRoom = roster.capacityLeft > 0;

  async function add() {
    if (!candidate?.studentId) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.sessions.addMakeUp({ sessionId: roster.session.sessionId, studentId: candidate.studentId });
      onRoster(r.roster);
      setDone(`${candidate.fullName} quedó como reposición.`);
      setCandidate(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-alma-border p-4">
      <p className="text-sm font-medium text-alma-text">Reposición (requiere plan vigente y cupo, no descuenta)</p>
      <StudentLookup onResult={(c) => { setCandidate(c); setDone(null); setError(null); }} />
      {done ? <Notice tone="success">{done}</Notice> : null}
      {candidate && !candidate.found ? <Notice>No hay estudiante con esa cédula.</Notice> : null}
      {candidate?.found ? (
        <div className="flex flex-col gap-2">
          <CandidateLine candidate={candidate} />
          <ul className="flex flex-col gap-1 text-sm">
            <li className={planValid ? 'text-[#8fd18f]' : 'text-[#e4a3ab]'}>
              {planValid && m
                ? `Plan vigente el ${formatDateLong(date)} (hasta ${formatDateLong(m.endsOn)}).`
                : m
                  ? m.endsOn < date
                    ? `Su plan vence el ${formatDateLong(m.endsOn)}, antes de esta clase: no aplica reposición.`
                    : `Su plan no cubre el ${formatDateLong(date)}: no aplica reposición.`
                  : 'No tiene plan: no aplica reposición.'}
            </li>
            <li className={hasRoom ? 'text-[#8fd18f]' : 'text-[#e4a3ab]'}>
              {hasRoom ? `Hay ${roster.capacityLeft} cupos libres.` : 'La clase no tiene cupo.'}
            </li>
            {inRoster ? <li className="text-[#e4a3ab]">Ya está en la lista de esta clase.</li> : null}
          </ul>
          {error ? <Notice tone="warning">{error}</Notice> : null}
          <Button disabled={busy || !planValid || !hasRoom || inRoster} onClick={() => void add()}>
            {busy ? 'Agregando…' : 'Agregar como reposición'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function NotGivenForm({ roster, onDone }: { roster: SessionRoster; onDone: (r: SessionRoster) => void }) {
  const s = roster.session;
  const [reason, setReason] = useState('');
  const [options, setOptions] = useState<SessionSummary[] | null>(null);
  const [replacementId, setReplacementId] = useState('');
  const [creating, setCreating] = useState(false);
  const [newDate, setNewDate] = useState(addDaysIso(s.date, 7));
  const [newStart, setNewStart] = useState(s.startTime);
  const [newEnd, setNewEnd] = useState(s.endTime);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MarkNotGivenResult | null>(null);

  useEffect(() => {
    api.sessions
      .list({ fromDate: s.date, toDate: addDaysIso(s.date, 28) })
      .then((list) => setOptions(list.filter((x) => x.sessionId !== s.sessionId && x.status === 'SCHEDULED')))
      .catch((e) => setError(errorText(e)));
  }, [s.date, s.sessionId]);

  async function createReplacement() {
    setBusy(true);
    setError(null);
    try {
      // No groupId on purpose: an extra session holds only the moved people (as REPOSICION),
      // so the group's INSCRITO list is not duplicated and nobody spends a class.
      const created = await api.sessions.create({
        date: newDate,
        startTime: newStart,
        endTime: newEnd,
        room: s.room,
        teacherUserId: s.teacherUserId,
        capacity: s.capacity,
      });
      setOptions((o) => [...(o ?? []), created]);
      setReplacementId(created.sessionId);
      setCreating(false);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.sessions.markNotGiven({ sessionId: s.sessionId, reason: reason.trim(), replacementSessionId: replacementId });
      setResult(r);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-alma-border p-4">
        <Notice tone="success">
          Clase marcada como no dictada. {result.copiedCount} estudiante(s) pasaron como reposición a{' '}
          {sessionLabel(result.replacement.session)}.
        </Notice>
        {result.overCapacity ? (
          <Notice tone="warning">
            La sesión de reemplazo quedó en sobrecupo ({result.replacement.attendees.length}/{result.replacement.session.capacity}).
          </Notice>
        ) : null}
        <Notice>Recuerda avisar a los estudiantes por WhatsApp (el aviso es manual).</Notice>
        <Button variant="secondary" onClick={() => onDone(result.replacement)}>
          Ver lista de reemplazo
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-alma-wine/40 p-4">
      <p className="text-sm font-medium text-alma-text">
        Nadie descuenta. Los {roster.attendees.length} de la lista pasan como reposición a la sesión de reemplazo.
      </p>
      <Field label="Motivo">
        <input type="text" required value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT_CLASS} />
      </Field>
      <Field label="Sesión de reemplazo">
        <select
          required
          value={replacementId}
          onChange={(e) => setReplacementId(e.target.value)}
          className={INPUT_CLASS}
          disabled={options === null}
        >
          <option value="">{options === null ? 'Cargando…' : 'Elige una sesión'}</option>
          {(options ?? []).map((o) => (
            <option key={o.sessionId} value={o.sessionId}>
              {sessionLabel(o)} · {o.attendeeCount}/{o.capacity}
            </option>
          ))}
        </select>
      </Field>
      {creating ? (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-alma-border p-3 sm:grid-cols-3">
          <Field label="Fecha">
            <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={INPUT_CLASS} />
          </Field>
          <Field label="Inicio">
            <input type="time" value={newStart} onChange={(e) => setNewStart(e.target.value)} className={INPUT_CLASS} />
          </Field>
          <Field label="Fin">
            <input type="time" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className={INPUT_CLASS} />
          </Field>
          <Button type="button" variant="secondary" className="sm:col-span-3" disabled={busy} onClick={() => void createReplacement()}>
            Crear sesión ({s.room}, {s.teacherName}, cupo {s.capacity})
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setCreating(true)}>
          Crear una sesión de reemplazo
        </Button>
      )}
      {error ? <Notice tone="warning">{error}</Notice> : null}
      <Button type="submit" variant="danger" disabled={busy || !reason.trim() || !replacementId}>
        {busy ? 'Guardando…' : 'Confirmar: no dictada y trasladar'}
      </Button>
    </form>
  );
}
