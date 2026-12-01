// Where the live view and the recordings lead back to (2026-12-01): the page they were opened from, named in
// the address (?from=), or the order itself. Pure, tested in tests/order-back.test.ts.

export type OrderOrigin = "home" | "history";
const values: Record<OrderOrigin, string> = { home: "beranda", history: "riwayat" };

export function parseOrigin(value: string | string[] | undefined): OrderOrigin | null {
  return (Object.keys(values) as OrderOrigin[]).find((origin) => values[origin] === value) ?? null;
}

/** The address with where it was opened from. */
export function withOrigin(href: string, origin: OrderOrigin | null): string {
  return origin ? `${href}${href.includes("?") ? "&" : "?"}from=${values[origin]}` : href;
}

export function originHref(origin: OrderOrigin | null, orderId: string): string {
  if (origin === "home") return "/home";
  return origin === "history" ? "/orders" : `/orders?order=${orderId}`;
}
