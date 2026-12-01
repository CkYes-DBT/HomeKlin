import { describe, expect, it } from "vitest";
import { emptyFlowMemory, nextFlowMemory, bookingBack } from "@/components/customer/booking-flow";
import { originHref, parseOrigin, withOrigin } from "@/components/customer/order-back";

describe("the way back from a live view or a recording", () => {
  it("is the page it was opened from, else the order", () => {
    expect(withOrigin("/orders/live?order=1", "home")).toBe("/orders/live?order=1&from=beranda");
    expect(withOrigin("/orders/recording", "history")).toBe("/orders/recording?from=riwayat");
    expect(withOrigin("/orders/recording", null)).toBe("/orders/recording");
    expect(originHref(parseOrigin("beranda"), "1")).toBe("/home");
    expect(originHref(parseOrigin("riwayat"), "1")).toBe("/orders");
    expect(originHref(parseOrigin("https://evil.example"), "1")).toBe("/orders?order=1");
    expect(parseOrigin(["beranda", "riwayat"])).toBeNull();
  });
});

describe("signing in halfway through ordering", () => {
  const walk = (pages: string[]) =>
    pages.slice(1).reduce((memory, page, index) => nextFlowMemory(memory, pages[index], page), emptyFlowMemory);

  it("keeps the page the customer came from, so step 1 never leads back to the sign-in page", () => {
    const memory = walk(["/", "/services", "/login?next=%2Fpesan", "/pesan?layanan=regular", "/services?layanan=regular"]);
    expect(bookingBack(1, "", memory)).toEqual({ kind: "push", href: "/" });
  });

  it("does so by way of signing up too, and when ordering starts at the sign-in page", () => {
    expect(bookingBack(1, "", walk(["/home", "/services", "/login?next=%2Fpesan", "/signup?next=%2Fpesan", "/pesan", "/services"]))).toEqual({ kind: "push", href: "/home" });
    expect(bookingBack(1, "", walk(["/support", "/login", "/pesan", "/services"]))).toEqual({ kind: "push", href: "/support" });
  });

  it("starts afresh on any other page", () => {
    expect(walk(["/", "/services", "/login", "/home"])).toEqual(emptyFlowMemory);
  });
});
