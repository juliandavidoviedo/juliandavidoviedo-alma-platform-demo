/**
 * Labels, error mapping and payment helpers for the MVP launch screens
 * (non-component exports live here so `shared.tsx` stays Fast Refresh-safe).
 */
import type {
  AccountItemStatus,
  AttendeeType,
  MvpPaymentMethod,
  RosterAlert,
  SessionStatus,
  Weekday,
} from '../../lib/api';
import type { BadgeTone } from '../ui/Badge';

export const MVP_METHOD_LABELS: Record<MvpPaymentMethod, string> = {
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia',
  CARD: 'Tarjeta',
  QR: 'QR',
};

export const ATTENDEE_TYPE_META: Record<AttendeeType, { label: string; tone: BadgeTone }> = {
  INSCRITO: { label: 'Inscrito', tone: 'neutral' },
  SUELTA: { label: 'Suelta', tone: 'gold' },
  REPOSICION: { label: 'Reposición', tone: 'success' },
};

export const SESSION_STATUS_META: Record<SessionStatus, { label: string; tone: BadgeTone }> = {
  SCHEDULED: { label: 'Programada', tone: 'neutral' },
  GIVEN: { label: 'Dictada', tone: 'success' },
  NOT_GIVEN: { label: 'No dictada', tone: 'danger' },
};

export const ITEM_STATUS_META: Record<AccountItemStatus, { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Pendiente', tone: 'gold' },
  PAID: { label: 'Pagado', tone: 'success' },
  VOID: { label: 'Anulado', tone: 'neutral' },
};

export const ROSTER_ALERT_LABELS: Record<Exclude<RosterAlert, null>, string> = {
  PLAN_EXPIRED: 'Plan vencido',
  NO_CLASSES_LEFT: 'Sin clases',
};

const ERROR_COPY: Record<string, string> = {
  UNAUTHORIZED: 'Tu sesión terminó. Ingresa de nuevo.',
  FORBIDDEN: 'Tu usuario no tiene permiso para esta acción.',
  NOT_FOUND: 'No se encontró el registro.',
  INVALID_CREDENTIALS: 'Teléfono o PIN incorrectos.',
  ACCOUNT_LOCKED: 'La cuenta está bloqueada temporalmente. Intenta más tarde o pide ayuda en recepción.',
  CONSENT_REQUIRED: 'Falta confirmar que el estudiante aceptó el aviso de privacidad.',
  ALREADY_ENROLLED: 'El estudiante ya tiene una inscripción activa.',
  GROUP_FULL: 'El grupo no tiene cupo.',
  AMOUNT_MISMATCH: 'El valor no coincide con el precio.',
  ITEM_NOT_OPEN: 'Este cobro ya no está pendiente.',
  SESSION_NOT_SCHEDULED: 'La sesión ya no está programada.',
  SESSION_FULL: 'La clase no tiene cupo.',
  ALREADY_IN_ROSTER: 'Ya está en la lista de esta clase.',
  PLAN_NOT_VALID: 'No tiene un plan vigente en la fecha de la clase: no aplica reposición.',
  MAKEUP_LIMIT_REACHED: 'Ya usó el máximo de reposiciones del mes.',
  LEVEL_MISMATCH: 'La reposición debe ser en una clase de su mismo nivel.',
  ATTENDANCE_ALREADY_MARKED: 'Ya se tomó asistencia en esta sesión.',
  INVALID_REPLACEMENT: 'La sesión de reemplazo no es válida.',
  SESSION_NOT_GIVEN: 'Esta clase se marcó como no dictada.',
  NOT_IN_ROSTER: 'El estudiante no está en la lista.',
  SESSION_IN_FUTURE: 'Aún no se puede tomar asistencia: la clase es futura.',
};

/** `Error('<CODE>: <msg>')` → CODE (§6). */
export function errorCode(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /^([A-Z_]+):/.exec(msg);
  return m ? m[1] : 'INTERNAL_ERROR';
}

/** Spanish copy for a thrown API error: known codes get fixed copy, the rest keep the server text. */
export function errorText(e: unknown): string {
  const code = errorCode(e);
  if (ERROR_COPY[code]) return ERROR_COPY[code];
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/^[A-Z_]+:\s*/, '') || 'Ocurrió un error inesperado.';
}

export const INPUT_CLASS =
  'min-h-[48px] w-full rounded-xl border border-alma-border bg-alma-bg px-3.5 text-base text-alma-text placeholder:text-alma-text-muted focus:border-alma-gold focus:outline-none disabled:opacity-50';

export interface PaymentDraft {
  method: MvpPaymentMethod;
  reference: string;
  externalReceiptRef: string;
}

export const EMPTY_PAYMENT: PaymentDraft = { method: 'CASH', reference: '', externalReceiptRef: '' };

export function toPaymentInput(amountCop: number, draft: PaymentDraft) {
  return {
    amountCop,
    method: draft.method,
    ...(draft.reference.trim() ? { reference: draft.reference.trim() } : {}),
    ...(draft.externalReceiptRef.trim() ? { externalReceiptRef: draft.externalReceiptRef.trim() } : {}),
  };
}

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MON: 'Lunes',
  TUE: 'Martes',
  WED: 'Miércoles',
  THU: 'Jueves',
  FRI: 'Viernes',
  SAT: 'Sábado',
  SUN: 'Domingo',
};

/**
 * Drop-in price shown as the default amount. The backend owns the real value
 * (MVP_RULES.DROP_IN_PRICE_COP, open question Q2) and answers AMOUNT_MISMATCH
 * if it differs, so the field stays editable.
 */
export const DEFAULT_DROP_IN_PRICE_COP = 40000;
