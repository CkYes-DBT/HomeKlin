import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readMyPoints } from "@/lib/points/points";
import { adminClient, type TestUser } from "./test-project";
import { createWorld, type World } from "./world";

// Refund points (20261202120000_refund_points.sql): a paid order that did not take place gives its price as
// points, which pay for a later order.

const minute = 60_000;
const inMinutes = (count: number) => new Date(Date.now() + count * minute);
let world: World;

const balance = async (user: TestUser) => (await readMyPoints(user.client)).balance;
const later = (n: number) => inMinutes(60 * 24 * (3 + n));
const use = (user: TestUser, order: string) => user.client.rpc("use_points", { p_order: order });
const row = async (order: string) => (await adminClient().from("orders").select("status, points_used, payment_type, price_idr").eq("id", order).single()).data;
const result = (order: string, status: string, amount: number, attempt = 0) =>
  adminClient().rpc("apply_payment_result", { p_order: order, p_status: status, p_amount: amount, p_payment_type: "qris", p_attempt: attempt });
const price = async (order: string, value: number) => adminClient().from("orders").update({ price_idr: value }).eq("id", order);
/** A paid job starting in an hour with no cleaner: past the cutoff, so it has failed. */
const failed = (user: TestUser, cleaner: TestUser | null = null) => world.job({ startsAt: inMinutes(60), customer: user, cleaner });

beforeAll(async () => {
  world = await createWorld("points");
}, 120_000);
afterAll(async () => world?.cleanup(), 60_000);

describe("refund points", { timeout: 30_000 }, () => {
  it("come from a failed order only, stay the customer's own, and pay for an order whole", async () => {
    const { customer, otherCustomer, cleanerA } = world.users;
    await failed(customer, cleanerA); // has a cleaner: still going to happen
    expect(await balance(customer)).toBe(0);
    await failed(customer);
    expect(await balance(customer)).toBe(world.price);
    expect(await balance(otherCustomer)).toBe(0);

    const order = await world.job({ startsAt: later(1), status: "pending_payment", cleaner: null });
    expect((await use(otherCustomer, order)).error?.message).toBe("order_not_payable");
    expect((await use(customer, order)).data).toEqual([{ status: "paid", points_used: world.price }]);
    expect(await row(order)).toMatchObject({ status: "paid", payment_type: "points" });
    expect(await balance(customer)).toBe(0);
    const another = await world.job({ startsAt: later(2), status: "pending_payment", cleaner: null });
    expect((await use(customer, another)).error?.message).toBe("no_points");
  });

  it("pay a part: the rest is charged, and a cancellation gives them back", async () => {
    const user = world.users.otherCustomer;
    await failed(user);
    const order = await world.job({ startsAt: later(3), customer: user, status: "pending_payment", cleaner: null });
    await price(order, 100_000);
    expect((await use(user, order)).data).toEqual([{ status: "pending_payment", points_used: world.price }]);
    expect((await use(user, order)).error?.message).toBe("points_refused");
    const { data } = await user.client.rpc("order_for_payment", { p_order: order });
    expect(data?.[0]?.price_idr).toBe(100_000 - world.price);
    expect(await balance(user)).toBe(0);

    expect((await result(order, "paid", 1)).error?.message).toBe("amount_mismatch");
    expect((await result(order, "cancelled", 100_000 - world.price)).data).toBe("cancelled");
    expect(await balance(user)).toBe(world.price);

    // The points went to another order since: the old payment can no longer bring this one back.
    const second = await world.job({ startsAt: later(4), customer: user, status: "pending_payment", cleaner: null });
    expect((await use(user, second)).data?.[0]?.status).toBe("paid");
    expect((await result(order, "paid", 100_000 - world.price)).data).toBe("cancelled");
  });

  it("are given back when the whole price arrives from a method charged before", async () => {
    const user = world.users.customer;
    await failed(user);
    const order = await world.job({ startsAt: later(5), customer: user, status: "pending_payment", cleaner: null });
    await price(order, 100_000);
    await use(user, order);
    expect((await result(order, "paid", 100_000)).data).toBe("paid");
    expect(await row(order)).toMatchObject({ status: "paid", points_used: 0 });
    expect(await balance(user)).toBe(world.price);
  });

  it("cannot be used twice at the same moment, and leave at least Rp 10.000 to pay", async () => {
    const user = world.users.customer; // one order's worth left from above
    const one = await world.job({ startsAt: later(6), customer: user, status: "pending_payment", cleaner: null });
    const two = await world.job({ startsAt: later(7), customer: user, status: "pending_payment", cleaner: null });
    const answers = await Promise.all([use(user, one), use(user, two)]);
    expect(answers.filter((answer) => answer.error === null)).toHaveLength(1);
    expect(await balance(user)).toBe(0);

    await failed(user);
    const third = await world.job({ startsAt: later(8), customer: user, status: "pending_payment", cleaner: null });
    await price(third, world.price + 1_000);
    expect((await use(user, third)).data?.[0]?.points_used).toBe(world.price - 9_000);
  });
});
