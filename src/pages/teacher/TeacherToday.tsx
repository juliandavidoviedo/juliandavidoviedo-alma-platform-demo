import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, LogOut, X } from 'lucide-react';
import { api, clearSession, useSession } from '../../lib/api';
import type { AttendanceMark, SessionRoster, SessionSummary } from '../../lib/api';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AlmaLoader } from '../../components/ui/AlmaLoader';
import { Notice, StatusBadge } from '../../components/mvp/shared';
import { ATTENDEE_TYPE_META, ROSTER_ALERT_LABELS, SESSION_STATUS_META, errorText } from '../../components/mvp/labels';
import { addDaysIso, formatDateWithWeekday, isoToday } from '../../lib/format';

function pickDefault(sessions: SessionSummary[], today: string): string | null {
  const todays = sessions.find((s) => s.date === today);
  const upcoming = sessions.find((s) => s.date > today);
  return (todays ?? upcoming ?? sessions[sessions.length - 1])?.sessionId ?? null;
}

/**
 * /teacher — mobile-first attendance. The teacher sees their sessions from
 * the last few days through next week, opens one, and marks each person
 * Presente/Ausente. Type badges tell INSCRITO / SUELTA / REPOSICION apart;
 * only INSCRITO on a package spends a class (decided by the backend).
 */
export function TeacherToday() {
  const session = useSession();
  const today = isoToday();
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roster, setRoster] = useState<SessionRoster | null>(null);
  const [draft, setDraft] = useState<Record<string, AttendanceMark>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    api.sessions
      .list({ fromDate: addDaysIso(today, -3), toDate: addDaysIso(today, 7) })
      .then((list) => {
        setSessions(list);
        setSelectedId((cur) => cur ?? pickDefault(list, today));
      })
      .catch((e) => setError(errorText(e)));
  }, [today]);

  const loadRoster = useCallback((sessionId: string) => {
    setRoster(null);
    setDraft({});
    setSaved(null);
    setError(null);
    api.sessions
      .roster(sessionId)
      .then(setRoster)
      .catch((e) => setError(errorText(e)));
  }, []);

  useEffect(() => {
    if (selectedId) loadRoster(selectedId);
  }, [selectedId, loadRoster]);

  const changes = useMemo(() => {
    if (!roster) return [];
    return roster.attendees
      .filter((a) => draft[a.studentId] && draft[a.studentId] !== a.attendance)
      .map((a) => ({ studentId: a.studentId, status: draft[a.studentId] }));
  }, [draft, roster]);

  async function save() {
    if (!roster || changes.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.attendance.mark({ sessionId: roster.session.sessionId, marks: changes });
      setRoster(updated);
      setDraft({});
      setSaved(`Asistencia guardada (${changes.length}).`);
      setSessions((list) => list?.map((s) => (s.sessionId === updated.session.sessionId ? updated.session : s)) ?? list);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  const s = roster?.session;
  const locked = !s || s.status === 'NOT_GIVEN' || s.date > today;

  return (
    <div className="mx-auto max-w-md px-4 pb-28 pt-6 sm:px-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-alma-text-muted">Profesor{session ? ` · ${session.profile.firstName}` : ''}</p>
          <h1 className="mt-1 font-display text-2xl text-alma-text">Asistencia</h1>
        </div>
        {session ? (
          <Button variant="ghost" onClick={() => clearSession()} aria-label="Cerrar sesión">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Salir
          </Button>
        ) : null}
      </header>

      {sessions === null && !error ? (
        <div className="mt-8">
          <AlmaLoader label="Cargando tus clases…" />
        </div>
      ) : null}

      {sessions && sessions.length === 0 ? (
        <p className="mt-6 text-sm text-alma-text-secondary">No tienes clases en estos días.</p>
      ) : null}

      {sessions && sessions.length > 0 ? (
        <nav aria-label="Tus clases" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-2">
          {sessions.map((x) => (
            <button
              key={x.sessionId}
              type="button"
              onClick={() => setSelectedId(x.sessionId)}
              aria-pressed={x.sessionId === selectedId}
              className={[
                'flex min-h-[56px] shrink-0 flex-col items-start justify-center rounded-xl border px-3.5 py-2 text-left transition-colors',
                x.sessionId === selectedId
                  ? 'border-alma-gold bg-alma-gold/10 text-alma-gold'
                  : 'border-alma-border bg-alma-surface text-alma-text-secondary',
              ].join(' ')}
            >
              <span className="text-xs">
                {x.date === today ? 'Hoy' : formatDateWithWeekday(x.date)} · {x.startTime}
              </span>
              <span className="text-sm font-medium">{x.groupName ?? 'Sesión extra'}</span>
            </button>
          ))}
        </nav>
      ) : null}

      {error ? (
        <div className="mt-4">
          <Notice tone="warning">{error}</Notice>
        </div>
      ) : null}

      {selectedId && !roster && !error ? (
        <div className="mt-6">
          <AlmaLoader label="Cargando lista…" />
        </div>
      ) : null}

      {roster && s ? (
        <section className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg text-alma-text">{s.groupName ?? 'Sesión extra'}</h2>
            <StatusBadge meta={SESSION_STATUS_META} value={s.status} />
          </div>
          <p className="text-sm text-alma-text-muted">
            {formatDateWithWeekday(s.date)} · {s.startTime}–{s.endTime} · {s.room} · {roster.attendees.length}/{s.capacity}
          </p>

          {s.status === 'NOT_GIVEN' ? (
            <div className="mt-3">
              <Notice tone="warning">Esta clase se marcó como no dictada. Los estudiantes pasaron a la sesión de reemplazo.</Notice>
            </div>
          ) : s.date > today ? (
            <div className="mt-3">
              <Notice>Podrás tomar asistencia el día de la clase.</Notice>
            </div>
          ) : null}

          {!locked && roster.attendees.length > 0 ? (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() =>
                setDraft(Object.fromEntries(roster.attendees.map((a) => [a.studentId, 'PRESENT' as AttendanceMark])))
              }
            >
              Marcar todos presentes
            </Button>
          ) : null}

          <ul className="mt-3 flex flex-col gap-2">
            {roster.attendees.map((a) => {
              const current = draft[a.studentId] ?? a.attendance;
              const type = ATTENDEE_TYPE_META[a.attendeeType];
              return (
                <li key={a.studentId} className="rounded-xl border border-alma-border bg-alma-surface p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-auto text-base font-medium text-alma-text">{a.fullName}</span>
                    <Badge tone={type.tone}>{type.label}</Badge>
                    {a.alert ? <Badge tone="danger">{ROSTER_ALERT_LABELS[a.alert]}</Badge> : null}
                  </div>
                  {a.attendeeType === 'INSCRITO' && a.classesRemaining !== null ? (
                    <p className="mt-0.5 text-xs text-alma-text-muted">Le quedan {a.classesRemaining} clases</p>
                  ) : null}
                  <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={`Asistencia de ${a.fullName}`}>
                    <button
                      type="button"
                      disabled={locked}
                      aria-pressed={current === 'PRESENT'}
                      onClick={() => setDraft((d) => ({ ...d, [a.studentId]: 'PRESENT' }))}
                      className={[
                        'inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-40',
                        current === 'PRESENT'
                          ? 'border-[#3a5a3a] bg-[#1c2b1c] text-[#8fd18f]'
                          : 'border-alma-border text-alma-text-secondary hover:text-alma-text',
                      ].join(' ')}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" /> Presente
                    </button>
                    <button
                      type="button"
                      disabled={locked}
                      aria-pressed={current === 'ABSENT'}
                      onClick={() => setDraft((d) => ({ ...d, [a.studentId]: 'ABSENT' }))}
                      className={[
                        'inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors disabled:opacity-40',
                        current === 'ABSENT'
                          ? 'border-alma-wine/60 bg-alma-wine/15 text-[#e4a3ab]'
                          : 'border-alma-border text-alma-text-secondary hover:text-alma-text',
                      ].join(' ')}
                    >
                      <X className="h-4 w-4" aria-hidden="true" /> Ausente
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {roster.attendees.length === 0 ? (
            <p className="mt-3 text-sm text-alma-text-muted">No hay estudiantes en esta lista.</p>
          ) : null}
          {saved ? (
            <div className="mt-3">
              <Notice tone="success">{saved}</Notice>
            </div>
          ) : null}
        </section>
      ) : null}

      {roster && !locked ? (
        <div className="fixed inset-x-0 bottom-0 border-t border-alma-border bg-alma-bg/95 p-4 backdrop-blur">
          <div className="mx-auto max-w-md">
            <Button className="w-full" disabled={saving || changes.length === 0} onClick={() => void save()}>
              {saving
                ? 'Guardando…'
                : changes.length === 0
                  ? 'Sin cambios por guardar'
                  : `Guardar asistencia (${changes.length})`}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
