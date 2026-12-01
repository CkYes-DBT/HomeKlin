import { describe, expect, it } from "vitest";
import { phaseAt, steadyWeakPhase, weakPhases } from "@/components/stream/weak-signal";

describe("a weak signal's look", () => {
  it("is always blurred, starts playing, and loads only for a moment at a time", () => {
    expect(phaseAt(0, false)).toMatchObject({ stalled: false });
    for (const phase of weakPhases) expect(phase.blur).toBeGreaterThan(0);
    const stalls = weakPhases.filter((phase) => phase.stalled);
    expect(stalls.length).toBeGreaterThan(0);
    for (const stall of stalls) expect(stall.ms).toBeLessThanOrEqual(2_500);
    expect(phaseAt(weakPhases.length, false)).toEqual(weakPhases[0]);
  });

  it("is a steady blur with reduced motion", () => {
    for (const index of [0, 1, 4]) expect(phaseAt(index, true)).toBe(steadyWeakPhase);
    expect(steadyWeakPhase.stalled).toBe(false);
  });
});
