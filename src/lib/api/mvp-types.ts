/**
 * MVP launch DTOs — the single contract with the Apps Script backend.
 *
 * Source of truth: `docs/09-plan-mvp-lanzamiento.md` §6 in the backend repo.
 * Changing a shape here means changing that document first. Both adapters
 * (`mock-mvp.ts` and `pilot-api.ts`) return exactly these shapes; errors are
 * thrown as `Error('<CODE>: <msg>')` and the UI branches on the CODE prefix.
 */

export type AuthRole = 'STAFF' | 'TEACHER' | 'STUDENT';
export interface LoginResult {
  token: string;
  expiresAt: string;
  profile: { id: string; studentId: string | null; firstName: string; lastName: string; role: AuthRole };
}
export type PlanType = 'MONTHLY_UNLIMITED' | 'PACKAGE';
export type AttendanceMark = 'PRESENT' | 'ABSENT';
export type Weekday = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
export type MvpPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'QR';
export type PaymentConcept = 'ENROLLMENT' | 'MONTHLY_DUE' | 'DROP_IN' | 'OTHER';
export type AccountItemType = 'PLAN_FEE' | 'DROP_IN' | 'ADJUSTMENT';
export type AccountItemStatus = 'OPEN' | 'PAID' | 'VOID';
export type SessionStatus = 'SCHEDULED' | 'GIVEN' | 'NOT_GIVEN';
export type AttendeeType = 'INSCRITO' | 'SUELTA' | 'REPOSICION';
export type RosterAlert = 'PLAN_EXPIRED' | 'NO_CLASSES_LEFT' | null;

export interface Plan {
  planId: string;
  name: string;
  planType: PlanType;
  classesIncluded: number | null;
  priceCop: number;
  validityDays: number;
  active: boolean;
}
export interface Group {
  groupId: string;
  name: string;
  level: string;
  weekday: Weekday;
  startTime: string;
  endTime: string;
  room: string;
  teacherUserId: string;
  teacherName: string;
  capacity: number;
  enrolledCount: number;
  active: boolean;
}
export interface MembershipSummary {
  membershipId: string;
  planId: string;
  planName: string;
  planType: PlanType;
  groupId: string;
  groupName: string;
  status: 'ACTIVE' | 'SUPERSEDED' | 'WITHDRAWN';
  startsOn: string;
  endsOn: string;
  validToday: boolean;
  daysLeft: number;
  classesIncluded: number | null;
  classesUsed: number;
  classesRemaining: number | null;
}
export interface EnrollmentCandidate {
  found: boolean;
  studentId: string | null;
  personId: string | null;
  fullName: string | null;
  phone: string | null;
  studentStatus: 'PENDING_REVIEW' | 'ACTIVE' | 'INACTIVE' | null;
  isMinor: boolean;
  hasPrivacyConsent: boolean;
  currentMembership: MembershipSummary | null;
}
export interface PaymentInput {
  amountCop: number;
  method: MvpPaymentMethod;
  reference?: string;
  externalReceiptRef?: string;
}
export interface Receipt {
  paymentId: string;
  receiptNumber: number;
  receiptLabel: string;
  studentId: string;
  studentName: string;
  concept: PaymentConcept;
  description: string;
  amountCop: number;
  method: MvpPaymentMethod;
  reference: string | null;
  externalReceiptRef: string | null;
  receivedBy: string;
  receivedAt: string;
}
export interface AccountItem {
  accountItemId: string;
  studentId: string;
  itemType: AccountItemType;
  description: string;
  amountCop: number;
  dueDate: string;
  periodStart: string | null;
  periodEnd: string | null;
  status: AccountItemStatus;
  daysOverdue: number;
  paymentId: string | null;
  receiptLabel: string | null;
}
export interface CompleteEnrollmentInput {
  studentId: string;
  planId: string;
  groupId: string;
  privacyNoticeAccepted: true;
  policyVersion: string;
  payment: PaymentInput;
  priceOverrideCop?: number;
  overrideReason?: string;
}
export interface CompleteEnrollmentResult {
  studentId: string;
  studentStatus: 'ACTIVE';
  membership: MembershipSummary;
  receipt: Receipt;
  nextDue: AccountItem;
  initialPin: string | null;
}
export interface AccountStatement {
  studentId: string;
  fullName: string;
  studentStatus: 'PENDING_REVIEW' | 'ACTIVE' | 'INACTIVE';
  currentMembership: MembershipSummary | null;
  items: AccountItem[];
  openBalanceCop: number;
  overdueBalanceCop: number;
}
export interface OverdueRow {
  accountItemId: string;
  studentId: string;
  fullName: string;
  phone: string | null;
  groupName: string | null;
  description: string;
  amountCop: number;
  dueDate: string;
  daysOverdue: number;
}
export interface MarkPaidInput {
  accountItemId: string;
  payment: PaymentInput;
}
export interface MarkPaidResult {
  item: AccountItem;
  receipt: Receipt;
  membership: MembershipSummary | null;
  nextDue: AccountItem | null;
}
export interface VoidItemInput {
  accountItemId: string;
  reason: string;
  withdrawFromGroup?: boolean;
}
export interface CashReport {
  receipts: Receipt[];
  totalCop: number;
  byMethod: Record<MvpPaymentMethod, number>;
}
export interface SessionSummary {
  sessionId: string;
  groupId: string | null;
  groupName: string | null;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  teacherUserId: string;
  teacherName: string;
  capacity: number;
  attendeeCount: number;
  status: SessionStatus;
  replacementSessionId: string | null;
}
export interface RosterAttendee {
  studentId: string;
  fullName: string;
  attendeeType: AttendeeType;
  rosterEntryId: string | null;
  sourceSessionId: string | null;
  attendance: AttendanceMark | null;
  classesRemaining: number | null;
  alert: RosterAlert;
}
export interface SessionRoster {
  session: SessionSummary;
  attendees: RosterAttendee[];
  capacityLeft: number;
}
export interface CreateSessionInput {
  groupId?: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  teacherUserId: string;
  capacity: number;
}
export interface AddDropInInput {
  sessionId: string;
  studentId: string;
  payment: PaymentInput;
}
export interface AddMakeUpInput {
  sessionId: string;
  studentId: string;
  sourceSessionId?: string;
}
export interface MarkNotGivenInput {
  sessionId: string;
  reason: string;
  replacementSessionId: string;
}
export interface MarkNotGivenResult {
  session: SessionSummary;
  replacement: SessionRoster;
  copiedCount: number;
  overCapacity: boolean;
}
export interface MarkAttendanceInput {
  sessionId: string;
  marks: { studentId: string; status: AttendanceMark }[];
}

// ---- Client-side helper shapes (route inputs/outputs named in §4, not DTOs) ----

export interface LoginInput {
  phone: string;
  pin: string;
}
/** `auth.verify` returns a `LoginResult` without the token (§4). */
export type VerifyResult = Omit<LoginResult, 'token'>;
export interface ChangePinInput {
  currentPin: string;
  newPin: string;
}
export interface DateRange {
  fromDate: string;
  toDate: string;
}
export interface GenerateSessionsResult {
  created: number;
  skipped: number;
}
export interface AddDropInResult {
  roster: SessionRoster;
  receipt: Receipt;
}
export interface AddMakeUpResult {
  roster: SessionRoster;
}
