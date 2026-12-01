import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient } from "./test-project";
import { createWorld, type World } from "./world";

// What a customer can still book and pay (2026-12-01): an agency sells no more overlapping jobs than it
// has cleaners, whatever its windows' capacity (20261202090000), and ordering, payment
// (20261202100000) and the first assignment close 1.5 hours before the window.

const minute = 60_000;
let world: World;
/** Agency B has one cleaner, so one job at a time. */
let first: Date;

const iso = (date: Date) => date.toISOString();
const inMinutes = (count: number) => new Date(Date.now() + count * minute);

async function slot(agency: "A" | "B", start: Date, capacity = 5, hours = 2) {
  const { error } = await adminClient().from("availability_slots").insert({
    agency_id: world.agencies[agency], area_id: world.area, starts_at: iso(start), ends_at: iso(new Date(start.getTime() + hours * 60 * minute)), capacity,
  });
  if (error) throw new Error(error.message);
}

const book = (start: Date, user = world.users.customer) =>
  user.client.rpc("book_slot", {
    p_service: world.serviceId, p_area: world.area, p_starts_at: iso(start), p_address: "Jl. Uji Coba No. 1, Jakarta Selatan", p_phone: "+6281234567890", p_consent: true,
  });

async function windows() {
  const range = { p_area: world.area, p_from: iso(new Date()), p_to: iso(new Date(Date.now() + 20 * 24 * 60 * minute)) };
  const { data } = await world.users.customer.client.rpc("slot_windows", range);
  return new Map(((data ?? []) as { starts_at: string; is_full: boolean }[]).map((row) => [Date.parse(row.starts_at), row.is_full]));
}

beforeAll(async () => {
  world = await createWorld("cutoff");
  first = new Date(Math.ceil((Date.now() + 5 * 24 * 60 * minute) / (60 * minute)) * 60 * minute);
}, 120_000);
afterAll(async () => world?.cleanup(), 60_000);

describe("an agency's cleaners", { timeout: 30_000 }, () => {
  it("limit what it sells in overlapping windows, and free the others", async () => {
    const overlapping = new Date(first.getTime() + 60 * minute);
    const touching = new Date(first.getTime() + 120 * minute);
    for (const start of [first, overlapping, touching]) await slot("B", start);
    expect((await book(first)).error).toBeNull();
    expect((await book(first)).error?.message).toBe("slot_unavailable");
    expect((await book(overlapping)).error?.message).toBe("slot_unavailable");
    const now = await windows();
    expect(now.get(first.getTime())).toBe(true);
    expect(now.get(overlapping.getTime())).toBe(true);
    expect(now.get(touching.getTime())).toBe(false);
    expect((await book(touching)).error).toBeNull();
  });

  it("send the next customer to another agency that has one", async () => {
    await slot("A", first);
    const { data, error } = await book(first, world.users.otherCustomer);
    expect(error).toBeNull();
    const row = await adminClient().from("orders").select("agency_id").eq("id", data?.[0]?.order_id).single();
    expect(row.data?.agency_id).toBe(world.agencies.A);
  });

  it("never sell one cleaner twice to two customers at the same moment", async () => {
    const day = new Date(first.getTime() + 24 * 60 * minute);
    const later = new Date(day.getTime() + 60 * minute);
    await slot("B", day);
    await slot("B", later);
    await adminClient().from("orders").update({ status: "cancelled" }).eq("area_id", world.area);
    const results = await Promise.all([book(day), book(later, world.users.otherCustomer)]);
    expect(results.filter((result) => result.error === null)).toHaveLength(1);
  });
});

describe("1.5 hours before the window", { timeout: 30_000 }, () => {
  it("ordering closes", async () => {
    const closed = inMinutes(89);
    const open = inMinutes(95);
    await slot("A", closed, 1, 1);
    await slot("A", open, 1, 1);
    expect((await book(closed)).error?.message).toBe("slot_unavailable");
    const now = await windows();
    expect(now.get(closed.getTime())).toBe(true);
    expect(now.get(open.getTime())).toBe(false);
  });

  it("payment closes, and an unpaid order is cancelled", async () => {
    const late = await world.job({ startsAt: inMinutes(80), status: "pending_payment", cleaner: null });
    const pay = await world.users.customer.client.rpc("begin_payment_attempt", { p_order: late });
    expect(pay.error?.message).toBe("order_closed");
    await adminClient().rpc("release_unpaid_orders");
    const row = await adminClient().from("orders").select("status").eq("id", late).single();
    expect(row.data?.status).toBe("cancelled");
  });
});
