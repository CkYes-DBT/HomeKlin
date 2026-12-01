// When a window closes (the user's decision, 2026-12-01). 1.5 hours before it starts, it can no longer be
// ordered or paid for, and a job without a cleaner has failed; the half hour before that, such a job is
// "Urgent" at the agency. The database enforces it (order_cutoff() in
// supabase/migrations/20261202090000_cleaner_capacity_cutoff.sql); the pages use this copy to say so. Pure,
// tested in tests/order-cutoff.test.ts.

export const cutoffMinutes = 90;
export const urgentMinutes = 120;

const before = (startsAt: string, minutes: number) => Date.parse(startsAt) - minutes * 60_000;

/** The last moment to order, pay or assign a first cleaner. */
export function orderCutoffAt(startsAt: string): string {
  return new Date(before(startsAt, cutoffMinutes)).toISOString();
}

/** Whether the window can no longer be ordered, paid or given a first cleaner. */
export function orderClosed(startsAt: string, now: Date): boolean {
  return before(startsAt, cutoffMinutes) <= now.getTime();
}

type UrgentFields = { startsAt: string; cleanerName: string | null; checkedInAt: string | null; completedAt: string | null };

/** A job without a cleaner in the last half hour before it fails. */
export function isUrgent(job: UrgentFields, now: Date): boolean {
  if (job.cleanerName || job.checkedInAt || job.completedAt) return false;
  return before(job.startsAt, urgentMinutes) <= now.getTime() && !orderClosed(job.startsAt, now);
}
