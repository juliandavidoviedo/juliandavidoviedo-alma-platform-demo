/**
 * MVP launch adapter — demo mode (in-memory, synthetic data, no network).
 *
 * Implements the `auth`, `catalog`, `enrollment`, `account`, `sessions` and
 * `attendance` namespaces of docs/09 §6 ("Superficie del cliente") with the
 * business rules of §5 in miniature, so every Gestión/teacher/student screen
 * is usable before the Apps Script backend is deployed. `pilot-api.ts`
 * exposes the same shape against the real backend.
 *
 * All people, phones and document numbers below are fictional. Dates are
 * relative to the real clock so the demo always has a "today". State lives
 * only in this tab and resets on reload.
 */
import { addDaysIso, daysUntil, isoToday } from '../format';
import { getSession } from './session';
import type {
  AccountItem,
  AccountItemStatus,
  AccountItemType,
  AccountStatement,
  AddDropInInput,
  AddDropInResult,
  AddMakeUpInput,
  AddMakeUpResult,
  AttendanceMark,
  AttendeeType,
  AuthRole,
  CashReport,
  ChangePinInput,
  CompleteEnrollmentInput,
  CompleteEnrollmentResult,
  CreateSessionInput,
  DateRange,
  EnrollmentCandidate,
  GenerateSessionsResult,
  Group,
  LoginInput,
  LoginResult,
  MarkAttendanceInput,
  MarkNotGivenInput,
  MarkNotGivenResult,
  MarkPaidInput,
  MarkPaidResult,
  MembershipSummary,
  MvpPaymentMethod,
  OverdueRow,
  PaymentConcept,
  PaymentInput,
  Plan,
  Receipt,
  RosterAlert,
  RosterAttendee,
  SessionRoster,
  SessionStatus,
  SessionSummary,
  VerifyResult,
  VoidItemInput,
  Weekday,
} from './mvp-types';

// ---- Rules (docs/09 §5, MVP_RULES) ----------------------------------------

export const MVP_RULES = {
  PLAN_VALIDITY_DAYS: 30,
  DROP_IN_PRICE_COP: 40000,
  MAX_MAKEUPS_PER_MONTH: null as number | null,
  MAKEUP_SAME_LEVEL: false,
  RECEIPT_PREFIX: 'RC-',
  RECEIPT_PAD: 6,
  RECEIPT_START: 1,
};

const WEEKDAYS: Weekday[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function weekdayOf(iso: string): Weekday {
  return WEEKDAYS[new Date(`${iso}T00:00:00`).getDay()];
}

function fail(code: string, message: string): never {
  throw new Error(`${code}: ${message}`);
}

function delay(ms = 260): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function formatReceipt(n: number): string {
  return MVP_RULES.RECEIPT_PREFIX + String(n).padStart(MVP_RULES.RECEIPT_PAD, '0');
}

function daysOverdue(dueDate: string, today: string): number {
  return Math.max(0, daysUntil(today, dueDate));
}

// ---- In-memory records ----------------------------------------------------

interface UserRec {
  id: string;
  phone: string;
  pin: string;
  firstName: string;
  lastName: string;
  role: AuthRole;
  studentId: string | null;
}
interface StudentRec {
  studentId: string;
  personId: string;
  documentNumber: string;
  fullName: string;
  phone: string | null;
  status: 'PENDING_REVIEW' | 'ACTIVE' | 'INACTIVE';
  isMinor: boolean;
  hasPrivacyConsent: boolean;
}
interface MembershipRec {
  membershipId: string;
  studentId: string;
  planId: string;
  groupId: string;
  status: 'ACTIVE' | 'SUPERSEDED' | 'WITHDRAWN';
  startsOn: string;
  endsOn: string;
  /** Classes used before this demo session started (synthetic history). */
  baseUsed: number;
}
type ItemRec = Omit<AccountItem, 'daysOverdue'>;
interface SessionRec {
  sessionId: string;
  groupId: string | null;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  teacherUserId: string;
  capacity: number;
  status: SessionStatus;
  replacementSessionId: string | null;
}
interface RosterEntryRec {
  rosterEntryId: string;
  sessionId: string;
  studentId: string;
  attendeeType: Exclude<AttendeeType, 'INSCRITO'>;
  sourceSessionId: string | null;
}
interface AttendanceRec {
  sessionId: string;
  studentId: string;
  status: AttendanceMark;
  decremented: boolean;
  membershipId: string | null;
  markedAt: number;
}

interface MvpState {
  users: UserRec[];
  students: StudentRec[];
  plans: Plan[];
  groups: Omit<Group, 'teacherName' | 'enrolledCount'>[];
  memberships: MembershipRec[];
  items: ItemRec[];
  receipts: Receipt[];
  sessions: SessionRec[];
  entries: RosterEntryRec[];
  attendance: AttendanceRec[];
  seq: number;
}

function nextId(state: MvpState, prefix: string): string {
  state.seq += 1;
  return `${prefix}-${String(state.seq).padStart(4, '0')}`;
}

// ---- Seed -----------------------------------------------------------------

function seed(): MvpState {
  const today = isoToday();
  const d = (n: number) => addDaysIso(today, n);

  const state: MvpState = {
    users: [
      { id: 'USR-STAFF-1', phone: '3000000001', pin: '1234', firstName: 'Camila', lastName: 'Rojas', role: 'STAFF', studentId: null },
      { id: 'USR-TEACH-1', phone: '3000000002', pin: '1234', firstName: 'Lucía', lastName: 'Ferrero', role: 'TEACHER', studentId: null },
      { id: 'USR-TEACH-2', phone: '3000000004', pin: '1234', firstName: 'Martín', lastName: 'Ocampo', role: 'TEACHER', studentId: null },
      { id: 'USR-STUD-1', phone: '3000000003', pin: '1234', firstName: 'Valentina', lastName: 'Ríos', role: 'STUDENT', studentId: 'EST-001' },
    ],
    plans: [
      { planId: 'PLAN-MENSUAL', name: 'Mensual ilimitado', planType: 'MONTHLY_UNLIMITED', classesIncluded: null, priceCop: 180000, validityDays: 30, active: true },
      { planId: 'PLAN-8', name: 'Paquete 8 clases', planType: 'PACKAGE', classesIncluded: 8, priceCop: 150000, validityDays: 30, active: true },
      { planId: 'PLAN-4', name: 'Paquete 4 clases', planType: 'PACKAGE', classesIncluded: 4, priceCop: 85000, validityDays: 30, active: true },
    ],
    groups: [
      { groupId: 'GRP-01', name: 'Tango Inicial A', level: 'Inicial', weekday: 'MON', startTime: '19:00', endTime: '20:30', room: 'Salón Principal', teacherUserId: 'USR-TEACH-1', capacity: 16, active: true },
      { groupId: 'GRP-02', name: 'Tango Intermedio', level: 'Intermedio', weekday: 'TUE', startTime: '19:00', endTime: '20:30', room: 'Salón Principal', teacherUserId: 'USR-TEACH-2', capacity: 14, active: true },
      { groupId: 'GRP-03', name: 'Tango Inicial B', level: 'Inicial', weekday: 'WED', startTime: '18:00', endTime: '19:30', room: 'Salón Espejos', teacherUserId: 'USR-TEACH-1', capacity: 12, active: true },
      { groupId: 'GRP-04', name: 'Milonga y vals', level: 'Intermedio', weekday: 'THU', startTime: '19:30', endTime: '21:00', room: 'Salón Principal', teacherUserId: 'USR-TEACH-2', capacity: 16, active: true },
      { groupId: 'GRP-05', name: 'Técnica y musicalidad', level: 'Avanzado', weekday: 'FRI', startTime: '18:30', endTime: '20:00', room: 'Salón Espejos', teacherUserId: 'USR-TEACH-1', capacity: 10, active: true },
      { groupId: 'GRP-06', name: 'Tango Sábado', level: 'Inicial', weekday: 'SAT', startTime: '10:00', endTime: '11:30', room: 'Salón Principal', teacherUserId: 'USR-TEACH-1', capacity: 3, active: true },
    ],
    students: [
      { studentId: 'EST-001', personId: 'PER-001', documentNumber: '1000000001', fullName: 'Valentina Ríos', phone: '3000000003', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-002', personId: 'PER-002', documentNumber: '1000000002', fullName: 'Andrés Molina', phone: '3000000102', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-003', personId: 'PER-003', documentNumber: '1000000003', fullName: 'Sofía Castaño', phone: '3000000103', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-004', personId: 'PER-004', documentNumber: '1000000004', fullName: 'Julián Pardo', phone: '3000000104', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-005', personId: 'PER-005', documentNumber: '1000000005', fullName: 'Mariana Gil', phone: '3000000105', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-006', personId: 'PER-006', documentNumber: '1000000006', fullName: 'Camilo Restrepo', phone: '3000000106', status: 'PENDING_REVIEW', isMinor: false, hasPrivacyConsent: false },
      { studentId: 'EST-007', personId: 'PER-007', documentNumber: '1000000007', fullName: 'Laura Benítez', phone: '3000000107', status: 'PENDING_REVIEW', isMinor: true, hasPrivacyConsent: false },
      { studentId: 'EST-008', personId: 'PER-008', documentNumber: '1000000008', fullName: 'Tomás Herrera', phone: '3000000108', status: 'INACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-009', personId: 'PER-009', documentNumber: '1000000009', fullName: 'Daniela Vélez', phone: '3000000109', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-010', personId: 'PER-010', documentNumber: '1000000010', fullName: 'Felipe Arango', phone: '3000000110', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-011', personId: 'PER-011', documentNumber: '1000000011', fullName: 'Isabel Duque', phone: '3000000111', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
      { studentId: 'EST-012', personId: 'PER-012', documentNumber: '1000000012', fullName: 'Samuel Rendón', phone: '3000000112', status: 'ACTIVE', isMinor: false, hasPrivacyConsent: true },
    ],
    memberships: [],
    items: [],
    receipts: [],
    sessions: [],
    entries: [],
    attendance: [],
    seq: 0,
  };

  // studentId, planId, groupId, startsOn offset (days from today), classes already used
  const seedMemberships: [string, string, string, number, number][] = [
    ['EST-001', 'PLAN-8', 'GRP-01', -10, 3],
    ['EST-002', 'PLAN-MENSUAL', 'GRP-01', -35, 0],
    ['EST-003', 'PLAN-4', 'GRP-03', -20, 4],
    ['EST-004', 'PLAN-MENSUAL', 'GRP-06', -50, 0],
    ['EST-005', 'PLAN-MENSUAL', 'GRP-02', -5, 0],
    ['EST-008', 'PLAN-8', 'GRP-04', -70, 6],
    ['EST-009', 'PLAN-MENSUAL', 'GRP-06', 0, 0],
    ['EST-010', 'PLAN-8', 'GRP-06', -3, 1],
    ['EST-011', 'PLAN-MENSUAL', 'GRP-05', -12, 0],
    ['EST-012', 'PLAN-4', 'GRP-05', -2, 1],
  ];
  for (const [studentId, planId, groupId, offset, used] of seedMemberships) {
    const plan = state.plans.find((p) => p.planId === planId)!;
    const student = state.students.find((s) => s.studentId === studentId)!;
    const startsOn = d(offset);
    const endsOn = addDaysIso(startsOn, plan.validityDays - 1);
    const m: MembershipRec = {
      membershipId: nextId(state, 'MEM'),
      studentId,
      planId,
      groupId,
      status: 'ACTIVE',
      startsOn,
      endsOn,
      baseUsed: used,
    };
    state.memberships.push(m);
    const receipt = writeReceipt(state, student, 'ENROLLMENT', `${plan.name} · ${startsOn} a ${endsOn}`, {
      amountCop: plan.priceCop,
      method: offset % 2 === 0 ? 'CASH' : 'BANK_TRANSFER',
    }, `${startsOn}T18:00:00`, 'Camila Rojas');
    state.items.push({
      accountItemId: nextId(state, 'ITM'),
      studentId,
      itemType: 'PLAN_FEE',
      description: `${plan.name} · ${groupName(state, groupId)}`,
      amountCop: plan.priceCop,
      dueDate: startsOn,
      periodStart: startsOn,
      periodEnd: endsOn,
      status: 'PAID',
      paymentId: receipt.paymentId,
      receiptLabel: receipt.receiptLabel,
    });
    state.items.push(openFeeAfter(state, m, plan));
  }

  generateSessions(state, d(-14), d(14));
  return state;
}

function groupName(state: MvpState, groupId: string | null): string | null {
  if (!groupId) return null;
  return state.groups.find((g) => g.groupId === groupId)?.name ?? null;
}

function openFeeAfter(state: MvpState, m: MembershipRec, plan: Plan): ItemRec {
  const periodStart = addDaysIso(m.endsOn, 1);
  return {
    accountItemId: nextId(state, 'ITM'),
    studentId: m.studentId,
    itemType: 'PLAN_FEE',
    description: `Mensualidad ${plan.name} · ${groupName(state, m.groupId) ?? ''}`.trim(),
    amountCop: plan.priceCop,
    dueDate: periodStart,
    periodStart,
    periodEnd: addDaysIso(periodStart, plan.validityDays - 1),
    status: 'OPEN',
    paymentId: null,
    receiptLabel: null,
  };
}

function writeReceipt(
  state: MvpState,
  student: StudentRec,
  concept: PaymentConcept,
  description: string,
  payment: PaymentInput,
  receivedAt: string,
  receivedBy: string,
): Receipt {
  const max = state.receipts.reduce((acc, r) => Math.max(acc, r.receiptNumber), 0);
  const receiptNumber = state.receipts.length ? max + 1 : MVP_RULES.RECEIPT_START;
  const receipt: Receipt = {
    paymentId: nextId(state, 'PAY'),
    receiptNumber,
    receiptLabel: formatReceipt(receiptNumber),
    studentId: student.studentId,
    studentName: student.fullName,
    concept,
    description,
    amountCop: payment.amountCop,
    method: payment.method,
    reference: payment.reference?.trim() || null,
    externalReceiptRef: payment.externalReceiptRef?.trim() || null,
    receivedBy,
    receivedAt,
  };
  state.receipts.push(receipt);
  return receipt;
}

function generateSessions(state: MvpState, fromDate: string, toDate: string): GenerateSessionsResult {
  let created = 0;
  let skipped = 0;
  for (let date = fromDate; date <= toDate; date = addDaysIso(date, 1)) {
    const wd = weekdayOf(date);
    for (const g of state.groups) {
      if (!g.active || g.weekday !== wd) continue;
      const sessionId = `SES-${g.groupId}-${date}`;
      if (state.sessions.some((s) => s.sessionId === sessionId)) {
        skipped += 1;
        continue;
      }
      state.sessions.push({
        sessionId,
        groupId: g.groupId,
        date,
        startTime: g.startTime,
        endTime: g.endTime,
        room: g.room,
        teacherUserId: g.teacherUserId,
        capacity: g.capacity,
        status: 'SCHEDULED',
        replacementSessionId: null,
      });
      created += 1;
    }
  }
  return { created, skipped };
}

let state: MvpState | null = null;
function S(): MvpState {
  if (!state) state = seed();
  return state;
}

// ---- Derived views --------------------------------------------------------

function userName(id: string): string {
  const u = S().users.find((x) => x.id === id);
  return u ? `${u.firstName} ${u.lastName}` : 'Sin asignar';
}

function actorName(): string {
  const p = getSession()?.profile;
  return p ? `${p.firstName} ${p.lastName}` : 'Gestión (demo)';
}

function findPlan(planId: string): Plan {
  return S().plans.find((p) => p.planId === planId) ?? fail('NOT_FOUND', 'Plan no encontrado.');
}

function findStudent(studentId: string): StudentRec {
  return S().students.find((s) => s.studentId === studentId) ?? fail('NOT_FOUND', 'Estudiante no encontrado.');
}

function findSession(sessionId: string): SessionRec {
  return S().sessions.find((s) => s.sessionId === sessionId) ?? fail('NOT_FOUND', 'Sesión no encontrada.');
}

function isValidOn(m: MembershipRec, date: string): boolean {
  return m.status !== 'WITHDRAWN' && m.startsOn <= date && date <= m.endsOn;
}

function latestAttendance(sessionId: string, studentId: string): AttendanceRec | null {
  let latest: AttendanceRec | null = null;
  for (const a of S().attendance) {
    if (a.sessionId === sessionId && a.studentId === studentId && (!latest || a.markedAt >= latest.markedAt)) latest = a;
  }
  return latest;
}

function classesUsed(m: MembershipRec): number {
  const st = S();
  const seen = new Set<string>();
  let used = m.baseUsed;
  for (const a of st.attendance) {
    const key = `${a.sessionId}|${a.studentId}`;
    if (a.studentId !== m.studentId || seen.has(key)) continue;
    seen.add(key);
    const latest = latestAttendance(a.sessionId, a.studentId);
    if (latest && latest.status === 'PRESENT' && latest.decremented && latest.membershipId === m.membershipId) used += 1;
  }
  return used;
}

function classesRemaining(m: MembershipRec, plan: Plan): number | null {
  if (plan.planType === 'MONTHLY_UNLIMITED' || plan.classesIncluded === null) return null;
  return Math.max(0, plan.classesIncluded - classesUsed(m));
}

/** Latest non-withdrawn membership of a student (by start date). */
function currentMembershipRec(studentId: string): MembershipRec | null {
  const list = S()
    .memberships.filter((m) => m.studentId === studentId && m.status !== 'WITHDRAWN')
    .sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1));
  return list[0] ?? null;
}

function toMembership(m: MembershipRec): MembershipSummary {
  const today = isoToday();
  const plan = findPlan(m.planId);
  const validToday = isValidOn(m, today);
  return {
    membershipId: m.membershipId,
    planId: m.planId,
    planName: plan.name,
    planType: plan.planType,
    groupId: m.groupId,
    groupName: groupName(S(), m.groupId) ?? '',
    status: m.status,
    startsOn: m.startsOn,
    endsOn: m.endsOn,
    validToday,
    daysLeft: validToday ? Math.max(0, daysUntil(m.endsOn, today)) : 0,
    classesIncluded: plan.classesIncluded,
    classesUsed: classesUsed(m),
    classesRemaining: classesRemaining(m, plan),
  };
}

function toItem(item: ItemRec): AccountItem {
  return { ...item, daysOverdue: item.status === 'OPEN' ? daysOverdue(item.dueDate, isoToday()) : 0 };
}

/** groupRoster_: latest membership per student in the group, excluding WITHDRAWN. */
function groupRoster(groupId: string): MembershipRec[] {
  const latest = new Map<string, MembershipRec>();
  for (const m of S().memberships) {
    if (m.groupId !== groupId) continue;
    const prev = latest.get(m.studentId);
    if (!prev || m.startsOn >= prev.startsOn) latest.set(m.studentId, m);
  }
  return [...latest.values()].filter((m) => m.status !== 'WITHDRAWN');
}

function toGroup(g: MvpState['groups'][number]): Group {
  return { ...g, teacherName: userName(g.teacherUserId), enrolledCount: groupRoster(g.groupId).length };
}

function rosterAttendees(session: SessionRec): RosterAttendee[] {
  const st = S();
  const out: RosterAttendee[] = [];
  if (session.groupId) {
    for (const m of groupRoster(session.groupId)) {
      const plan = findPlan(m.planId);
      const remaining = classesRemaining(m, plan);
      let alert: RosterAlert = null;
      if (!isValidOn(m, session.date)) alert = 'PLAN_EXPIRED';
      else if (remaining === 0) alert = 'NO_CLASSES_LEFT';
      out.push({
        studentId: m.studentId,
        fullName: findStudent(m.studentId).fullName,
        attendeeType: 'INSCRITO',
        rosterEntryId: null,
        sourceSessionId: null,
        attendance: latestAttendance(session.sessionId, m.studentId)?.status ?? null,
        classesRemaining: remaining,
        alert,
      });
    }
  }
  for (const e of st.entries) {
    if (e.sessionId !== session.sessionId || out.some((a) => a.studentId === e.studentId)) continue;
    const m = currentMembershipRec(e.studentId);
    out.push({
      studentId: e.studentId,
      fullName: findStudent(e.studentId).fullName,
      attendeeType: e.attendeeType,
      rosterEntryId: e.rosterEntryId,
      sourceSessionId: e.sourceSessionId,
      attendance: latestAttendance(session.sessionId, e.studentId)?.status ?? null,
      classesRemaining: m ? classesRemaining(m, findPlan(m.planId)) : null,
      alert: null,
    });
  }
  const order: Record<AttendeeType, number> = { INSCRITO: 0, SUELTA: 1, REPOSICION: 2 };
  return out.sort((a, b) => order[a.attendeeType] - order[b.attendeeType] || a.fullName.localeCompare(b.fullName, 'es'));
}

function toSessionSummary(s: SessionRec): SessionSummary {
  return {
    sessionId: s.sessionId,
    groupId: s.groupId,
    groupName: groupName(S(), s.groupId),
    date: s.date,
    startTime: s.startTime,
    endTime: s.endTime,
    room: s.room,
    teacherUserId: s.teacherUserId,
    teacherName: userName(s.teacherUserId),
    capacity: s.capacity,
    attendeeCount: rosterAttendees(s).length,
    status: s.status,
    replacementSessionId: s.replacementSessionId,
  };
}

function toRoster(s: SessionRec): SessionRoster {
  const attendees = rosterAttendees(s);
  return { session: toSessionSummary(s), attendees, capacityLeft: Math.max(0, s.capacity - attendees.length) };
}

/** TEACHER* rule: a signed-in teacher only sees their own sessions. */
function assertCanSeeSession(s: SessionRec) {
  const p = getSession()?.profile;
  if (p?.role === 'TEACHER' && s.teacherUserId !== p.id) fail('FORBIDDEN', 'Esta sesión no es tuya.');
}

function validatePayment(payment: PaymentInput | undefined, expected: number) {
  if (!payment || !Number.isFinite(payment.amountCop) || payment.amountCop <= 0) {
    fail('VALIDATION_ERROR', 'Falta el valor del pago.');
  }
  if (!(['CASH', 'BANK_TRANSFER', 'CARD', 'QR'] as MvpPaymentMethod[]).includes(payment.method)) {
    fail('VALIDATION_ERROR', 'Medio de pago inválido.');
  }
  if (payment.amountCop !== expected) {
    fail('AMOUNT_MISMATCH', `El valor debe ser ${expected.toLocaleString('es-CO')} COP.`);
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

// ---- Public adapter -------------------------------------------------------

export const mvpMockApi = {
  auth: {
    async login(input: LoginInput): Promise<LoginResult> {
      await delay();
      const phone = input.phone.replace(/\D/g, '');
      const user = S().users.find((u) => u.phone === phone && u.pin === input.pin);
      if (!user) fail('INVALID_CREDENTIALS', 'Teléfono o PIN incorrectos.');
      return {
        token: `demo.${user.id}.${Date.now()}`,
        expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
        profile: { id: user.id, studentId: user.studentId, firstName: user.firstName, lastName: user.lastName, role: user.role },
      };
    },
    async verify(): Promise<VerifyResult> {
      await delay(120);
      const s = getSession();
      if (!s) fail('UNAUTHORIZED', 'Inicia sesión de nuevo.');
      return { expiresAt: s.expiresAt, profile: s.profile };
    },
    async changePin(input: ChangePinInput): Promise<{ ok: true }> {
      await delay();
      const s = getSession();
      if (!s) fail('UNAUTHORIZED', 'Inicia sesión de nuevo.');
      const user = S().users.find((u) => u.id === s.profile.id) ?? fail('UNAUTHORIZED', 'Inicia sesión de nuevo.');
      if (user.pin !== input.currentPin) fail('INVALID_CREDENTIALS', 'El PIN actual no coincide.');
      if (!/^\d{4}$/.test(input.newPin)) fail('VALIDATION_ERROR', 'El PIN nuevo debe tener 4 dígitos.');
      user.pin = input.newPin;
      return { ok: true };
    },
  },

  catalog: {
    async plans(): Promise<Plan[]> {
      await delay(150);
      return clone(S().plans.filter((p) => p.active));
    },
    async groups(): Promise<Group[]> {
      await delay(150);
      return S().groups.filter((g) => g.active).map(toGroup);
    },
  },

  enrollment: {
    async search(documentNumber: string): Promise<EnrollmentCandidate> {
      await delay();
      const doc = documentNumber.replace(/\D/g, '');
      const st = S().students.find((s) => s.documentNumber === doc);
      if (!st) {
        return {
          found: false, studentId: null, personId: null, fullName: null, phone: null,
          studentStatus: null, isMinor: false, hasPrivacyConsent: false, currentMembership: null,
        };
      }
      const m = currentMembershipRec(st.studentId);
      return {
        found: true,
        studentId: st.studentId,
        personId: st.personId,
        fullName: st.fullName,
        phone: st.phone,
        studentStatus: st.status,
        isMinor: st.isMinor,
        hasPrivacyConsent: st.hasPrivacyConsent,
        currentMembership: m ? toMembership(m) : null,
      };
    },

    async complete(input: CompleteEnrollmentInput): Promise<CompleteEnrollmentResult> {
      await delay(500);
      const st = S();
      if (input.privacyNoticeAccepted !== true) fail('CONSENT_REQUIRED', 'Falta aceptar el aviso de privacidad.');
      const student = findStudent(input.studentId);
      const today = isoToday();
      const current = currentMembershipRec(student.studentId);
      if (student.status === 'ACTIVE' || (current && isValidOn(current, today))) {
        fail('ALREADY_ENROLLED', 'El estudiante ya tiene una inscripción activa.');
      }
      const plan = findPlan(input.planId);
      if (!plan.active) fail('VALIDATION_ERROR', 'El plan no está activo.');
      const group = st.groups.find((g) => g.groupId === input.groupId && g.active) ?? fail('NOT_FOUND', 'Grupo no encontrado.');
      const others = groupRoster(group.groupId).filter((m) => m.studentId !== student.studentId).length;
      if (others >= group.capacity) fail('GROUP_FULL', 'El grupo no tiene cupo.');
      if (input.priceOverrideCop !== undefined && !input.overrideReason?.trim()) {
        fail('VALIDATION_ERROR', 'Indica el motivo del precio especial.');
      }
      validatePayment(input.payment, input.priceOverrideCop ?? plan.priceCop);

      student.hasPrivacyConsent = true;
      const startsOn = today;
      const endsOn = addDaysIso(startsOn, plan.validityDays - 1);
      const receipt = writeReceipt(st, student, 'ENROLLMENT', `Inscripción ${plan.name} · ${group.name}`, input.payment, nowIso(), actorName());
      st.items.push({
        accountItemId: nextId(st, 'ITM'),
        studentId: student.studentId,
        itemType: 'PLAN_FEE',
        description: `${plan.name} · ${group.name}`,
        amountCop: input.payment.amountCop,
        dueDate: today,
        periodStart: startsOn,
        periodEnd: endsOn,
        status: 'PAID',
        paymentId: receipt.paymentId,
        receiptLabel: receipt.receiptLabel,
      });
      for (const m of st.memberships) if (m.studentId === student.studentId && m.status === 'ACTIVE') m.status = 'SUPERSEDED';
      const membership: MembershipRec = {
        membershipId: nextId(st, 'MEM'), studentId: student.studentId, planId: plan.planId, groupId: group.groupId,
        status: 'ACTIVE', startsOn, endsOn, baseUsed: 0,
      };
      st.memberships.push(membership);
      student.status = 'ACTIVE';
      const nextDue = openFeeAfter(st, membership, plan);
      st.items.push(nextDue);

      let initialPin: string | null = null;
      if (!st.users.some((u) => u.studentId === student.studentId)) {
        initialPin = String(1000 + Math.floor(Math.random() * 9000));
        const [firstName, ...rest] = student.fullName.split(' ');
        st.users.push({
          id: nextId(st, 'USR'), phone: student.phone ?? '', pin: initialPin, firstName,
          lastName: rest.join(' '), role: 'STUDENT', studentId: student.studentId,
        });
      }
      return {
        studentId: student.studentId,
        studentStatus: 'ACTIVE',
        membership: toMembership(membership),
        receipt: clone(receipt),
        nextDue: toItem(nextDue),
        initialPin,
      };
    },
  },

  account: {
    async statement(studentId: string): Promise<AccountStatement> {
      await delay();
      const p = getSession()?.profile;
      const id = p?.role === 'STUDENT' && p.studentId ? p.studentId : studentId;
      const student = findStudent(id);
      const items = S()
        .items.filter((i) => i.studentId === id)
        .map(toItem)
        .sort((a, b) => (a.dueDate < b.dueDate ? 1 : a.dueDate > b.dueDate ? -1 : 0));
      const open = items.filter((i) => i.status === 'OPEN');
      const m = currentMembershipRec(id);
      return {
        studentId: id,
        fullName: student.fullName,
        studentStatus: student.status,
        currentMembership: m ? toMembership(m) : null,
        items,
        openBalanceCop: open.reduce((acc, i) => acc + i.amountCop, 0),
        overdueBalanceCop: open.filter((i) => i.daysOverdue > 0).reduce((acc, i) => acc + i.amountCop, 0),
      };
    },

    async overdue(): Promise<OverdueRow[]> {
      await delay();
      const today = isoToday();
      return S()
        .items.filter((i) => i.status === 'OPEN' && i.dueDate <= today)
        .map((i): OverdueRow => {
          const student = findStudent(i.studentId);
          const m = currentMembershipRec(i.studentId);
          return {
            accountItemId: i.accountItemId,
            studentId: i.studentId,
            fullName: student.fullName,
            phone: student.phone,
            groupName: m ? groupName(S(), m.groupId) : null,
            description: i.description,
            amountCop: i.amountCop,
            dueDate: i.dueDate,
            daysOverdue: daysOverdue(i.dueDate, today),
          };
        })
        .sort((a, b) => b.daysOverdue - a.daysOverdue || a.fullName.localeCompare(b.fullName, 'es'));
    },

    async markPaid(input: MarkPaidInput): Promise<MarkPaidResult> {
      await delay(450);
      const st = S();
      const item = st.items.find((i) => i.accountItemId === input.accountItemId) ?? fail('NOT_FOUND', 'Cobro no encontrado.');
      if (item.status !== 'OPEN') fail('ITEM_NOT_OPEN', 'Este cobro ya no está pendiente.');
      validatePayment(input.payment, item.amountCop);
      const student = findStudent(item.studentId);
      const concept: PaymentConcept = item.itemType === 'PLAN_FEE' ? 'MONTHLY_DUE' : item.itemType === 'DROP_IN' ? 'DROP_IN' : 'OTHER';
      const receipt = writeReceipt(st, student, concept, item.description, input.payment, nowIso(), actorName());
      item.status = 'PAID';
      item.paymentId = receipt.paymentId;
      item.receiptLabel = receipt.receiptLabel;

      let membership: MembershipSummary | null = null;
      let nextDue: AccountItem | null = null;
      if (item.itemType === 'PLAN_FEE') {
        const prev = currentMembershipRec(student.studentId);
        if (prev) {
          const plan = findPlan(prev.planId);
          prev.status = 'SUPERSEDED';
          const today = isoToday();
          const m: MembershipRec = {
            membershipId: nextId(st, 'MEM'), studentId: student.studentId, planId: prev.planId, groupId: prev.groupId,
            status: 'ACTIVE', startsOn: today, endsOn: addDaysIso(today, plan.validityDays - 1), baseUsed: 0,
          };
          st.memberships.push(m);
          item.periodStart = m.startsOn;
          item.periodEnd = m.endsOn;
          const next = openFeeAfter(st, m, plan);
          st.items.push(next);
          membership = toMembership(m);
          nextDue = toItem(next);
          student.status = 'ACTIVE';
        }
      }
      return { item: toItem(item), receipt: clone(receipt), membership, nextDue };
    },

    async voidItem(input: VoidItemInput): Promise<AccountItem> {
      await delay();
      const item = S().items.find((i) => i.accountItemId === input.accountItemId) ?? fail('NOT_FOUND', 'Cobro no encontrado.');
      if (item.status !== 'OPEN') fail('ITEM_NOT_OPEN', 'Este cobro ya no está pendiente.');
      if (!input.reason?.trim()) fail('VALIDATION_ERROR', 'Indica el motivo de la anulación.');
      item.status = 'VOID' satisfies AccountItemStatus;
      if (input.withdrawFromGroup) {
        const m = currentMembershipRec(item.studentId);
        if (m) m.status = 'WITHDRAWN';
      }
      return toItem(item);
    },

    async payments(range: DateRange): Promise<CashReport> {
      await delay();
      const byMethod: Record<MvpPaymentMethod, number> = { CASH: 0, BANK_TRANSFER: 0, CARD: 0, QR: 0 };
      const receipts = S()
        .receipts.filter((r) => {
          const day = r.receivedAt.length > 10 && r.receivedAt.endsWith('Z')
            ? new Date(r.receivedAt).toLocaleDateString('sv-SE')
            : r.receivedAt.slice(0, 10);
          return day >= range.fromDate && day <= range.toDate;
        })
        .sort((a, b) => b.receiptNumber - a.receiptNumber);
      for (const r of receipts) byMethod[r.method] += r.amountCop;
      return { receipts: clone(receipts), totalCop: receipts.reduce((acc, r) => acc + r.amountCop, 0), byMethod };
    },
  },

  sessions: {
    async list(range: DateRange): Promise<SessionSummary[]> {
      await delay(200);
      const p = getSession()?.profile;
      return S()
        .sessions.filter((s) => s.date >= range.fromDate && s.date <= range.toDate)
        .filter((s) => p?.role !== 'TEACHER' || s.teacherUserId === p.id)
        .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
        .map(toSessionSummary);
    },

    async generate(range: DateRange): Promise<GenerateSessionsResult> {
      await delay(400);
      if (range.fromDate > range.toDate) fail('VALIDATION_ERROR', 'El rango de fechas es inválido.');
      return generateSessions(S(), range.fromDate, range.toDate);
    },

    async create(input: CreateSessionInput): Promise<SessionSummary> {
      await delay();
      const st = S();
      if (!input.date || !input.startTime || !input.endTime || input.startTime >= input.endTime) {
        fail('VALIDATION_ERROR', 'Revisa la fecha y el horario.');
      }
      if (!(input.capacity > 0)) fail('VALIDATION_ERROR', 'El cupo debe ser mayor que cero.');
      const rec: SessionRec = {
        sessionId: nextId(st, 'SES'),
        groupId: input.groupId ?? null,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        room: input.room,
        teacherUserId: input.teacherUserId,
        capacity: input.capacity,
        status: 'SCHEDULED',
        replacementSessionId: null,
      };
      st.sessions.push(rec);
      return toSessionSummary(rec);
    },

    async roster(sessionId: string): Promise<SessionRoster> {
      await delay(200);
      const s = findSession(sessionId);
      assertCanSeeSession(s);
      return toRoster(s);
    },

    async addDropIn(input: AddDropInInput): Promise<AddDropInResult> {
      await delay(400);
      const st = S();
      const s = findSession(input.sessionId);
      const student = findStudent(input.studentId);
      if (s.status !== 'SCHEDULED') fail('SESSION_NOT_SCHEDULED', 'La sesión ya no está programada.');
      const roster = toRoster(s);
      if (roster.attendees.some((a) => a.studentId === student.studentId)) fail('ALREADY_IN_ROSTER', 'Ya está en la lista de esta clase.');
      if (roster.capacityLeft <= 0) fail('SESSION_FULL', 'La clase no tiene cupo.');
      validatePayment(input.payment, MVP_RULES.DROP_IN_PRICE_COP);
      const description = `Clase suelta · ${groupName(st, s.groupId) ?? 'Sesión'} · ${s.date}`;
      const receipt = writeReceipt(st, student, 'DROP_IN', description, input.payment, nowIso(), actorName());
      st.items.push({
        accountItemId: nextId(st, 'ITM'), studentId: student.studentId, itemType: 'DROP_IN' satisfies AccountItemType,
        description, amountCop: input.payment.amountCop, dueDate: isoToday(), periodStart: null, periodEnd: null,
        status: 'PAID', paymentId: receipt.paymentId, receiptLabel: receipt.receiptLabel,
      });
      st.entries.push({ rosterEntryId: nextId(st, 'RST'), sessionId: s.sessionId, studentId: student.studentId, attendeeType: 'SUELTA', sourceSessionId: null });
      return { roster: toRoster(s), receipt: clone(receipt) };
    },

    async addMakeUp(input: AddMakeUpInput): Promise<AddMakeUpResult> {
      await delay(400);
      const st = S();
      const s = findSession(input.sessionId);
      const student = findStudent(input.studentId);
      if (s.status !== 'SCHEDULED') fail('SESSION_NOT_SCHEDULED', 'La sesión ya no está programada.');
      const roster = toRoster(s);
      if (roster.attendees.some((a) => a.studentId === student.studentId)) fail('ALREADY_IN_ROSTER', 'Ya está en la lista de esta clase.');
      const m = currentMembershipRec(student.studentId);
      if (!m || !isValidOn(m, s.date)) fail('PLAN_NOT_VALID', 'No tiene un plan vigente en la fecha de la reposición.');
      if (roster.capacityLeft <= 0) fail('SESSION_FULL', 'La clase no tiene cupo.');
      st.entries.push({
        rosterEntryId: nextId(st, 'RST'), sessionId: s.sessionId, studentId: student.studentId,
        attendeeType: 'REPOSICION', sourceSessionId: input.sourceSessionId ?? null,
      });
      return { roster: toRoster(s) };
    },

    async markNotGiven(input: MarkNotGivenInput): Promise<MarkNotGivenResult> {
      await delay(450);
      const st = S();
      const s = findSession(input.sessionId);
      if (!input.reason?.trim()) fail('VALIDATION_ERROR', 'Indica el motivo.');
      if (st.attendance.some((a) => a.sessionId === s.sessionId)) fail('ATTENDANCE_ALREADY_MARKED', 'Ya se tomó asistencia en esta sesión.');
      if (s.status !== 'SCHEDULED') fail('SESSION_NOT_SCHEDULED', 'La sesión ya no está programada.');
      const rep = st.sessions.find((x) => x.sessionId === input.replacementSessionId);
      if (!rep || rep.sessionId === s.sessionId || rep.status !== 'SCHEDULED') {
        fail('INVALID_REPLACEMENT', 'La sesión de reemplazo no es válida.');
      }
      const source = rosterAttendees(s);
      const already = new Set(rosterAttendees(rep).map((a) => a.studentId));
      let copiedCount = 0;
      for (const a of source) {
        if (already.has(a.studentId)) continue;
        st.entries.push({ rosterEntryId: nextId(st, 'RST'), sessionId: rep.sessionId, studentId: a.studentId, attendeeType: 'REPOSICION', sourceSessionId: s.sessionId });
        copiedCount += 1;
      }
      s.status = 'NOT_GIVEN';
      s.replacementSessionId = rep.sessionId;
      const replacement = toRoster(rep);
      return {
        session: toSessionSummary(s),
        replacement,
        copiedCount,
        overCapacity: replacement.attendees.length > rep.capacity,
      };
    },
  },

  attendance: {
    async mark(input: MarkAttendanceInput): Promise<SessionRoster> {
      await delay(350);
      const st = S();
      const s = findSession(input.sessionId);
      assertCanSeeSession(s);
      if (s.status === 'NOT_GIVEN') fail('SESSION_NOT_GIVEN', 'Esta clase se marcó como no dictada.');
      if (s.date > isoToday()) fail('SESSION_IN_FUTURE', 'No se puede tomar asistencia de una clase futura.');
      const attendees = rosterAttendees(s);
      for (const mark of input.marks) {
        const a = attendees.find((x) => x.studentId === mark.studentId) ?? fail('NOT_IN_ROSTER', 'El estudiante no está en la lista.');
        if (a.attendance === mark.status) continue;
        let decremented = false;
        let membershipId: string | null = null;
        if (a.attendeeType === 'INSCRITO' && s.groupId) {
          const m = groupRoster(s.groupId).find((x) => x.studentId === a.studentId) ?? null;
          if (m) {
            membershipId = m.membershipId;
            const plan = findPlan(m.planId);
            const remaining = classesRemaining(m, plan);
            decremented = mark.status === 'PRESENT' && plan.planType === 'PACKAGE' && isValidOn(m, s.date) && (remaining ?? 0) > 0;
          }
        }
        st.attendance.push({ sessionId: s.sessionId, studentId: a.studentId, status: mark.status, decremented, membershipId, markedAt: Date.now() + st.attendance.length });
      }
      if (input.marks.length && s.status === 'SCHEDULED') s.status = 'GIVEN';
      return toRoster(s);
    },
  },
};
