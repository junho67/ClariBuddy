import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Tune } from '../data/catalog';

/**
 * Purchases: ClariBuddy Plus, saved ways to pay, and 1:1 lesson bookings.
 *
 * WHAT IS REAL AND WHAT IS NOT
 * Everything here (plans, entitlement, wallet, bookings) is the app's side of
 * billing. The step that actually moves money is `charge()` below, and no
 * payment processor is connected to it yet:
 *
 *   - 'test' mode (development builds, or EXPO_PUBLIC_BILLING_MODE=test):
 *     every charge succeeds without contacting anyone. The checkout says so.
 *   - 'off' (release builds by default): charges are refused, and the
 *     checkout says purchases are not open yet.
 *
 * 1:1 LESSONS ARE PAID BY BANK TRANSFER. Booking a lesson charges nothing
 * here. The server sets the price (in won) and, once the teacher confirms a
 * lesson, sends the teacher's bank account with it so the learner can pay by
 * 계좌이체. Apple allows paying outside the app for live one-to-one services
 * (App Review Guideline 3.1.3(d)).
 *
 * PLUS IS NOT FOR SALE IN RELEASE BUILDS (`PLUS_FOR_SALE`): its screens and
 * entry points are hidden, and Plus scores are left out of the Library.
 *
 * To sell Plus later, replace `charge()`:
 *   - Plus is a digital subscription. On iOS and Android it must be sold
 *     through the store's own in-app purchase (StoreKit / Play Billing, for
 *     example via RevenueCat or expo-iap). Cards are not allowed for it.
 *   - 1:1 lessons are a real-time service between two people, which the
 *     stores let you charge by card (for example Stripe PaymentSheet).
 *
 * Card numbers are never stored: a saved card keeps its brand, last four
 * digits and expiry only. A real processor would hand back a token to keep
 * instead. None of this is part of the cloud backup.
 */

const KEY = 'claribuddy:billing:v1';

export type BillingMode = 'test' | 'off';
export const BILLING_MODE: BillingMode =
  __DEV__ || process.env.EXPO_PUBLIC_BILLING_MODE === 'test' ? 'test' : 'off';

/**
 * Whether Plus can be bought in this build. Only test mode, until Plus is
 * sold through Apple and Google in-app purchase.
 */
export const PLUS_FOR_SALE = BILLING_MODE === 'test';

/**
 * Plus is free for everyone for now, in every build. Its prices are shown
 * struck through with "Free" beside them, and every Plus score is open
 * without paying or signing in. Set this to false to start charging again.
 */
export const PLUS_FREE = true;

/**
 * Whether Plus is offered at all: on sale, or free to claim. When it is,
 * Plus scores stay locked until the learner has Plus.
 */
export const PLUS_OFFERED = PLUS_FOR_SALE || PLUS_FREE;

export type PayBrand = 'visa' | 'mastercard' | 'amex' | 'paypal';

export interface PayMethod {
  id: string;
  brand: PayBrand;
  /** Cards only. */
  last4?: string;
  expMonth?: number;
  expYear?: number;
  /** PayPal only. */
  email?: string;
}

export type PlanId = 'monthly' | 'yearly';

export interface Plan {
  id: PlanId;
  /** US dollars. */
  price: number;
  /** What a month works out to. */
  perMonth: number;
  months: number;
}

export const PLANS: Record<PlanId, Plan> = {
  yearly: { id: 'yearly', price: 47.99, perMonth: 3.99, months: 12 },
  monthly: { id: 'monthly', price: 6.99, perMonth: 6.99, months: 1 },
};
/** How much less a year costs than twelve single months, as a whole percent. */
export const YEARLY_SAVING = Math.round((1 - PLANS.yearly.price / (PLANS.monthly.price * 12)) * 100);

export const LESSON_LENGTHS: (30 | 60)[] = [30, 60];

/** Lesson prices in won, as the server sets them. Null until known. */
export type LessonPrices = Record<30 | 60, number> | null;

/** Where to send a confirmed lesson's fee, from the server. */
export interface LessonPayment {
  bank: string;
  account: string;
  holder: string;
  /** Won. */
  amount: number;
}

export type LessonFocus = 'tone' | 'fingers' | 'piece' | 'start' | 'other';

/** How the lesson happens: on a video call, or face to face. */
export type LessonFormat = 'video' | 'in-person';

/**
 * A verified school: the learner proved with a code sent to their school
 * email that they study at a partner school (online/school.ts), so Plus and
 * 1:1 lessons are free. `pass` is the server's signed proof; lessons are only
 * free when the server accepts it, whatever the phone thinks.
 */
export interface SchoolPass {
  pass: string;
  school: string;
  domain: string;
  /** When the school email was confirmed. */
  since: string;
  /** Epoch ms; the learner confirms again after this (a year). */
  expiresAt: number;
}

/** A pass that is still good. Older app versions saved a typed school code here instead; that no longer counts. */
const livePass = (p: unknown): SchoolPass | null => {
  const x = p as Partial<SchoolPass> | null | undefined;
  return x && typeof x.pass === 'string' && typeof x.school === 'string' && typeof x.expiresAt === 'number' && x.expiresAt > Date.now() ? (x as SchoolPass) : null;
};

export interface Booking {
  id: string;
  /** ISO time the lesson starts. */
  startsAt: string;
  minutes: 30 | 60;
  focus: LessonFocus;
  /** Older bookings have none; they were all video calls. */
  format?: LessonFormat;
  note: string;
  /** How the teacher reaches the learner: an email address or a messenger name. */
  contact: string;
  /** Won, by bank transfer; 0 when free or not known yet. Older bookings were in dollars. */
  price: number;
  status: 'requested' | 'confirmed' | 'cancelled';
  /** The teacher's bank account and the fee, once the lesson is confirmed. */
  pay?: LessonPayment | null;
  createdAt: string;
  /** Null when nothing was charged on the device (all lessons now). */
  methodId: string | null;
  /** The verified school that covered it, if one did. */
  school?: string;
  /** The school pass sent with the request, which is what makes it free on the server. */
  schoolPass?: string;
  /** Whether the server has the request (it is retried until it does). */
  sent: boolean;
}

export interface Subscription {
  plan: PlanId;
  since: string;
  renewsAt: string;
  methodId: string;
  /** Set when the learner cancelled: Plus runs to `renewsAt` and then ends. */
  cancelled?: boolean;
}

export interface BillingState {
  methods: PayMethod[];
  defaultMethodId: string | null;
  plus: Subscription | null;
  bookings: Booking[];
  /** A verified school: Plus and lessons are free while it is here. */
  school: SchoolPass | null;
  /**
   * When the learner tapped "Claim Plus" while Plus is free. Until then the
   * Plus scores are locked, like any Plus the learner does not have.
   */
  plusClaimedAt?: string;
}

const EMPTY: BillingState = { methods: [], defaultMethodId: null, plus: null, bookings: [], school: null };

let current: BillingState = EMPTY;

/** Whether this device has booked any lesson, so asking the server for statuses is worth it. */
export const hasBookings = () => current.bookings.length > 0;
let loaded = false;
let loading: Promise<BillingState> | null = null;
const listeners = new Set<() => void>();

export function loadBilling(): Promise<BillingState> {
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const saved = raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
        current = { ...saved, school: livePass(saved.school) };
      } catch {
        current = EMPTY;
      }
      loaded = true;
      listeners.forEach((fn) => fn());
      return current;
    })();
  }
  return loading;
}

async function save(next: BillingState) {
  current = next;
  listeners.forEach((fn) => fn());
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export function useBilling(): BillingState & { ready: boolean } {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    void loadBilling();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return { ...current, ready: loaded };
}

/** Whether Plus is active right now: claimed while free, paid for, or through a verified school. */
export function hasPlus(state: Pick<BillingState, 'plus' | 'school' | 'plusClaimedAt'>): boolean {
  if (livePass(state.school)) return true;
  if (PLUS_FREE) return !!state.plusClaimedAt;
  return !!state.plus && new Date(state.plus.renewsAt).getTime() > Date.now();
}

/**
 * Whether this tune needs Plus that the learner does not have. Never while
 * Plus is not offered: there would be no way to get it.
 */
export function needsPlus(tune: Pick<Tune, 'premium'>, state: Pick<BillingState, 'plus' | 'school' | 'plusClaimedAt'>): boolean {
  return PLUS_OFFERED && tune.premium && !hasPlus(state);
}

/** Records that this learner claimed the free Plus. */
export async function claimPlus() {
  await loadBilling();
  if (!current.plusClaimedAt) await save({ ...current, plusClaimedAt: new Date().toISOString() });
}

/** Keeps a school pass the server signed (see online/school.ts). */
export async function setSchoolPass(pass: SchoolPass) {
  await loadBilling();
  await save({ ...current, school: pass });
}

export async function clearSchoolPass() {
  await loadBilling();
  await save({ ...current, school: null });
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export function cardBrand(digits: string): PayBrand | null {
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  return null;
}

/** The Luhn check every card number passes. */
export function luhnValid(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = parseInt(digits[digits.length - 1 - i], 10);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export interface CardInput {
  number: string;
  /** MM/YY. */
  expiry: string;
  cvc: string;
}

export type CardProblem = 'number' | 'expiry' | 'cvc';

/** What is wrong with a card as typed, or null when it can be saved. */
export function cardProblem(card: CardInput, now = new Date()): CardProblem | null {
  const digits = card.number.replace(/\D/g, '');
  const brand = cardBrand(digits);
  if (!brand || !luhnValid(digits) || digits.length !== (brand === 'amex' ? 15 : 16)) return 'number';
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.expiry.trim());
  if (!m) return 'expiry';
  const month = parseInt(m[1], 10);
  const year = 2000 + parseInt(m[2], 10);
  if (month < 1 || month > 12) return 'expiry';
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) return 'expiry';
  if (!new RegExp(`^\\d{${brand === 'amex' ? 4 : 3}}$`).test(card.cvc.trim())) return 'cvc';
  return null;
}

/**
 * Saves a card. Only the brand, last four digits and expiry are kept; the
 * number and security code are dropped here and never written anywhere.
 */
export async function addCard(card: CardInput): Promise<PayMethod> {
  const state = await loadBilling();
  const digits = card.number.replace(/\D/g, '');
  const [mm, yy] = card.expiry.split('/').map((p) => parseInt(p.trim(), 10));
  const method: PayMethod = { id: newId(), brand: cardBrand(digits) ?? 'visa', last4: digits.slice(-4), expMonth: mm, expYear: 2000 + yy };
  await save({ ...state, methods: [...state.methods, method], defaultMethodId: state.defaultMethodId ?? method.id });
  return method;
}

export async function addPayPal(email: string): Promise<PayMethod> {
  const state = await loadBilling();
  const method: PayMethod = { id: newId(), brand: 'paypal', email: email.trim() };
  await save({ ...state, methods: [...state.methods, method], defaultMethodId: state.defaultMethodId ?? method.id });
  return method;
}

export async function setDefaultMethod(id: string) {
  const state = await loadBilling();
  if (state.methods.some((m) => m.id === id)) await save({ ...state, defaultMethodId: id });
}

export async function removeMethod(id: string) {
  const state = await loadBilling();
  const methods = state.methods.filter((m) => m.id !== id);
  await save({ ...state, methods, defaultMethodId: state.defaultMethodId === id ? methods[0]?.id ?? null : state.defaultMethodId });
}

export function methodLabel(m: PayMethod): string {
  if (m.brand === 'paypal') return 'PayPal';
  const name = m.brand === 'visa' ? 'Visa' : m.brand === 'mastercard' ? 'Mastercard' : 'Amex';
  return `${name} •••• ${m.last4}`;
}

export function methodDetail(m: PayMethod): string {
  if (m.brand === 'paypal') return m.email ?? '';
  return `${m.expMonth}/${m.expYear}`;
}

/** Whether a card has passed its expiry month. */
export function methodExpired(m: PayMethod, now = new Date()): boolean {
  if (!m.expYear || !m.expMonth) return false;
  return m.expYear < now.getFullYear() || (m.expYear === now.getFullYear() && m.expMonth < now.getMonth() + 1);
}

// ---------------------------------------------------------------------------
// Charging
// ---------------------------------------------------------------------------

export type ChargeResult = { ok: true; test: boolean } | { ok: false; reason: 'unavailable' | 'no-method' | 'expired' };

/**
 * The one place money would move. See the note at the top of this file: no
 * processor is connected, so this approves in test mode and refuses otherwise.
 */
async function charge(methodId: string | null, _amount: number, _what: string): Promise<ChargeResult> {
  const method = current.methods.find((m) => m.id === methodId);
  if (!method) return { ok: false, reason: 'no-method' };
  if (methodExpired(method)) return { ok: false, reason: 'expired' };
  if (BILLING_MODE !== 'test') return { ok: false, reason: 'unavailable' };
  await new Promise((r) => setTimeout(r, 900));
  return { ok: true, test: true };
}

export async function subscribePlus(plan: PlanId, methodId: string | null): Promise<ChargeResult> {
  await loadBilling();
  const result = await charge(methodId, PLANS[plan].price, `plus:${plan}`);
  if (!result.ok) return result;
  const now = new Date();
  const renews = new Date(now.getFullYear(), now.getMonth() + PLANS[plan].months, now.getDate());
  await save({ ...current, plus: { plan, since: now.toISOString(), renewsAt: renews.toISOString(), methodId: methodId! } });
  return result;
}

/** Stops renewal. Plus stays on until the period already paid for runs out. */
export async function cancelPlus() {
  await loadBilling();
  if (current.plus) await save({ ...current, plus: { ...current.plus, cancelled: true } });
}

export async function resumePlus() {
  await loadBilling();
  if (current.plus) await save({ ...current, plus: { ...current.plus, cancelled: false } });
}

/** Told about a new booking so it can be sent to the teacher. Set by online/tutoring.ts. */
let onBooking: ((b: Booking) => Promise<boolean>) | null = null;
export function setBookingSender(fn: ((b: Booking) => Promise<boolean>) | null) {
  onBooking = fn;
}

export async function bookLesson(input: {
  startsAt: Date;
  minutes: 30 | 60;
  focus: LessonFocus;
  format: LessonFormat;
  note: string;
  contact: string;
  /** Won, as shown when booking; the server's own price is what counts. */
  price: number;
}): Promise<{ ok: true; booking: Booking }> {
  await loadBilling();
  // Nothing is charged: the learner pays by bank transfer once the teacher
  // confirms. A verified school covers the lesson entirely.
  const pass = livePass(current.school);
  const school = pass?.school;
  const booking: Booking = {
    id: newId(),
    startsAt: input.startsAt.toISOString(),
    minutes: input.minutes,
    focus: input.focus,
    format: input.format,
    note: input.note.trim().slice(0, 400),
    contact: input.contact.trim().slice(0, 120),
    price: school ? 0 : input.price,
    status: 'requested',
    createdAt: new Date().toISOString(),
    methodId: null,
    ...(pass ? { school: pass.school, schoolPass: pass.pass } : {}),
    sent: false,
  };
  await save({ ...current, bookings: [booking, ...current.bookings] });
  void sendPending();
  return { ok: true, booking };
}

export async function cancelBooking(id: string) {
  await loadBilling();
  await save({ ...current, bookings: current.bookings.map((b) => (b.id === id ? { ...b, status: 'cancelled', sent: false } : b)) });
  void sendPending();
}

/** Sends any booking the server has not got yet. Safe to call whenever. */
export async function sendPending() {
  await loadBilling();
  if (!onBooking) return;
  for (const b of current.bookings.filter((x) => !x.sent)) {
    const ok = await onBooking(b).catch(() => false);
    if (ok) await save({ ...current, bookings: current.bookings.map((x) => (x.id === b.id ? { ...x, sent: true } : x)) });
  }
}

/** Takes the teacher's answer (confirmed or cancelled) for bookings the server knows about. */
export async function applyBookingStatuses(statuses: { id: string; status: Booking['status']; pay?: LessonPayment | null }[]) {
  await loadBilling();
  const byId = new Map(statuses.map((s) => [s.id, s]));
  let changed = false;
  const bookings = current.bookings.map((b) => {
    const s = byId.get(b.id);
    // A cancellation made here that has not reached the server yet stays cancelled.
    if (!s || (b.status === 'cancelled' && !b.sent)) return b;
    const pay = s.pay ?? null;
    if (s.status === b.status && JSON.stringify(pay) === JSON.stringify(b.pay ?? null)) return b;
    changed = true;
    return { ...b, status: s.status, pay, price: pay?.amount ?? b.price };
  });
  if (changed) await save({ ...current, bookings });
}

/** Lessons still to come, soonest first. */
export function upcomingBookings(state: Pick<BillingState, 'bookings'>, now = Date.now()): Booking[] {
  return state.bookings
    .filter((b) => b.status !== 'cancelled' && new Date(b.startsAt).getTime() + b.minutes * 60000 > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** For development and tests only. */
export async function resetBilling() {
  await loadBilling();
  await save(EMPTY);
}
