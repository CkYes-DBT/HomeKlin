import { describe, expect, it } from "vitest";
import { pointsBalance, pointsFor } from "@/lib/points/points";

describe("refund points", () => {
  it("leave what was earned less what was used, never below 0", () => {
    expect(pointsBalance([])).toBe(0);
    expect(pointsBalance([{ kind: "used", points: 30_000 }, { kind: "earned", points: 85_000 }])).toBe(55_000);
    expect(pointsBalance([{ kind: "used", points: 1 }])).toBe(0);
  });

  it("pay an order whole, or leave at least Rp 10.000 to pay", () => {
    expect(pointsFor(85_000, 85_000)).toBe(85_000);
    expect(pointsFor(85_000, 200_000)).toBe(85_000);
    expect(pointsFor(85_000, 50_000)).toBe(50_000);
    expect(pointsFor(85_000, 80_000)).toBe(75_000);
    expect(pointsFor(85_000, 0)).toBe(0);
  });
});
