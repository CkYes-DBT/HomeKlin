// How a live view looks while the cleaner's signal is weak (the user's wish, 2026-12-01): the picture turns
// blurred, more and less, and now and then stands still for a moment while it "loads". The demo clip itself
// always arrives whole, so the look follows the stream's status. Pure, tested in tests/weak-signal.test.ts.

export type WeakPhase = { ms: number; blur: number; stalled: boolean };

/** Repeated for as long as the signal stays weak. It starts blurred, so a change of status shows at once. */
export const weakPhases: readonly WeakPhase[] = [
  { ms: 2_600, blur: 5, stalled: false },
  { ms: 1_800, blur: 9, stalled: true },
  { ms: 3_400, blur: 3, stalled: false },
  { ms: 1_600, blur: 7, stalled: false },
  { ms: 2_400, blur: 10, stalled: true },
  { ms: 3_000, blur: 4, stalled: false },
];

/** For someone who asked for less motion: one steady blur, nothing that starts and stops. */
export const steadyWeakPhase: WeakPhase = { ms: Infinity, blur: 4, stalled: false };

export function phaseAt(index: number, reducedMotion: boolean): WeakPhase {
  return reducedMotion ? steadyWeakPhase : weakPhases[index % weakPhases.length];
}
