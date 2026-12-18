import { applyBookingStatuses, hasBookings, sendPending, setBookingSender, type Booking, type LessonPayment, type LessonPrices } from '../billing/billing';
import { ensureSession, request, serverConfigured } from './client';

/**
 * Lesson bookings, to and from the server.
 *
 * A booking is made on the device first (billing/billing.ts) and sent here
 * for the teacher to see; the teacher's answer comes back as its status.
 * Nothing about payment is sent: only when, how long, what about, on video
 * or in person, how to reach the learner, and the school pass, if any.
 * The server sends back the price, and the teacher's bank account once a
 * lesson is confirmed.
 */
export interface TakenSlot {
  startsAt: number;
  minutes: number;
}

async function send(b: Booking): Promise<boolean> {
  if (!serverConfigured) return false;
  await ensureSession();
  await request('/api/tutoring/bookings', {
    method: 'POST',
    body: { id: b.id, startsAt: b.startsAt, minutes: b.minutes, focus: b.focus, format: b.format ?? 'video', schoolPass: b.schoolPass ?? null, note: b.note, contact: b.contact, status: b.status },
  });
  return true;
}

let started = false;
/** Wires bookings to the server and retries anything not sent yet. Safe to call more than once. */
export function startTutoringSync() {
  if (started) return;
  started = true;
  setBookingSender(send);
  // Send anything queued offline, then pull the teacher's answers.
  void refreshBookings();
}

/**
 * Times other learners already hold, so they can be greyed out, and the
 * lesson prices in won. Empty and null when offline.
 */
export async function lessonInfo(): Promise<{ taken: TakenSlot[]; prices: LessonPrices }> {
  if (!serverConfigured) return { taken: [], prices: null };
  try {
    await ensureSession();
    const res = await request<{ taken: TakenSlot[]; prices?: LessonPrices }>('/api/tutoring/taken', { timeout: 6000 });
    return { taken: res.taken, prices: res.prices ?? null };
  } catch {
    return { taken: [], prices: null };
  }
}

/** Pulls the teacher's confirmations and cancellations into the device's bookings. */
export async function refreshBookings(): Promise<void> {
  // No lessons on this device: nothing to ask, and no guest session to open.
  if (!serverConfigured || !hasBookings()) return;
  try {
    await sendPending();
    await ensureSession();
    const res = await request<{ bookings: { id: string; status: Booking['status']; pay?: LessonPayment | null }[] }>('/api/tutoring/bookings', { timeout: 6000 });
    await applyBookingStatuses(res.bookings);
  } catch {
    /* offline: the device's copy stands */
  }
}
