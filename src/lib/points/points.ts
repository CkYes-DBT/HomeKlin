import type { SupabaseClient } from "@supabase/supabase-js";

// The signed-in customer's refund points (2026-12-01), through my_points()
// (supabase/migrations/20261202120000_refund_points.sql). 1 point = Rp 1. Pass the customer's own session.

export type PointsEntry = { orderId: string; orderCode: string; kind: "earned" | "used"; points: number; at: string };
export type MyPoints = { balance: number; entries: PointsEntry[] };

type Row = { order_id: string; order_code: string; kind: "earned" | "used"; points: number; happened_at: string };

/** What the entries leave, never below 0 (as points_balance() in the database). */
export function pointsBalance(entries: readonly Pick<PointsEntry, "kind" | "points">[]): number {
  return Math.max(0, entries.reduce((sum, entry) => sum + (entry.kind === "earned" ? entry.points : -entry.points), 0));
}

/** The least a bank takes: points never leave a smaller rest to pay (use_points() in the database). */
const leastPayment = 10_000;

/** How many points an order of this price would use; 0 when none can be. */
export function pointsFor(priceIdr: number, balance: number): number {
  return balance >= priceIdr ? priceIdr : Math.max(0, Math.min(balance, priceIdr - leastPayment));
}

/** Newest first. Points are beside the page's matter: when they cannot be read, there are none to show. */
export async function readMyPoints(client: SupabaseClient): Promise<MyPoints> {
  const { data, error } = await client.rpc("my_points");
  if (error) {
    console.error("[points] could not read the points:", error.message);
    return { balance: 0, entries: [] };
  }
  const entries = ((data ?? []) as Row[]).map((row) => ({
    orderId: row.order_id,
    orderCode: row.order_code,
    kind: row.kind,
    points: row.points,
    at: new Date(row.happened_at).toISOString(),
  }));
  return { balance: pointsBalance(entries), entries };
}
