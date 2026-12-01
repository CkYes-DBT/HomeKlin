import { describe, expect, it } from "vitest";
import { orderStage } from "@/components/customer/order-stage";
import { splitOrders } from "@/components/customer/orders-overview-data";
import { jobProgress } from "@/lib/jobs/jobs";
import { isUrgent, orderClosed, orderCutoffAt } from "@/lib/jobs/order-cutoff";

// Starting at 13.00 WIB: urgent from 11.00, closed from 11.30 (the user's decision, 2026-12-01).
const startsAt = "2026-12-05T06:00:00.000Z";
const endsAt = "2026-12-05T08:00:00.000Z";
const at = (time: string) => new Date(`2026-12-05T${time}:00.000+07:00`);
const open = { startsAt, endsAt, cleanerName: null, checkedInAt: null, completedAt: null };

describe("the cutoff", () => {
  it("is 1.5 hours before the window", () => {
    expect(orderCutoffAt(startsAt)).toBe(at("11:30").toISOString());
    expect(orderClosed(startsAt, new Date(at("11:30").getTime() - 1))).toBe(false);
    expect(orderClosed(startsAt, at("11:30"))).toBe(true);
  });

  it("makes a job without a cleaner urgent from 2 hours before until then", () => {
    expect(isUrgent(open, new Date(at("11:00").getTime() - 1))).toBe(false);
    expect(isUrgent(open, at("11:00"))).toBe(true);
    expect(isUrgent(open, new Date(at("11:30").getTime() - 1))).toBe(true);
    expect(isUrgent(open, at("11:30"))).toBe(false);
    expect(isUrgent({ ...open, cleanerName: "Yuliana" }, at("11:10"))).toBe(false);
  });

  it("fails a job without a cleaner, for the agency and the customer, but not one that has one", () => {
    expect(jobProgress(open, new Date(at("11:30").getTime() - 1))).toBe("unassigned");
    expect(jobProgress(open, at("11:30"))).toBe("missed");
    expect(jobProgress({ ...open, cleanerName: "Yuliana" }, at("12:00"))).toBe("assigned");
    const order = { ...open, status: "paid" as const, assignedAt: null, createdAt: startsAt };
    expect(orderStage(order, at("11:29"))).toBe("paid");
    expect(orderStage(order, at("11:30"))).toBe("missed");
    expect(orderStage({ ...order, cleanerName: "Yuliana" }, at("12:00"))).toBe("assigned");
    expect(splitOrders([order], at("11:29")).upcoming).toHaveLength(1);
    expect(splitOrders([order], at("11:30")).history).toHaveLength(1);
  });
});
