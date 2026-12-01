import { expect, test } from "@playwright/test";
import { adminClient, createTestUser, deleteTestUsers, type TestUser } from "../tests/integration/test-project";
import { cancelOrder, lateWindow } from "./booking-test-data";
import { createJobWorld, sessionOf, type JobWorld } from "./job-test-data";
import { bookSignedIn } from "./order-test-data";
import { createReplayWorld, type ReplayWorld } from "./recording-test-data";

// The way back (2026-12-01), where it depends on how a page was opened: recordings, the agency's lists, an
// admin's ticket, and the order form after ordering. The customer's other pages: back-links.mobile.spec.ts.

test.describe.configure({ timeout: 120_000 });

test("recordings lead back to the home, the history or the order they were opened from", async ({ browser, baseURL }) => {
  let world: ReplayWorld | undefined;
  try {
    world = await createReplayWorld("backrec");
    const context = await browser.newContext({ baseURL, storageState: await sessionOf(browser, baseURL, world.customer) });
    const page = await context.newPage();
    const main = page.getByRole("main");
    for (const [start, label] of [["/home", "Kembali ke Beranda"], ["/orders", "Kembali ke riwayat pesanan"]]) {
      await page.goto("/support");
      await page.goto(start);
      await main.getByRole("link", { name: "Lihat semua rekaman" }).click();
      await expect(page).toHaveURL(/\/orders\/recording\?from=/);
      await main.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(start);
      await page.goBack();
      await expect(page).toHaveURL("/support");
    }
    const order = world.orders.available;
    await page.goto(`/orders?order=${order}`);
    await main.locator(`a[href$="/orders/recording?order=${order}"]`).first().click();
    await expect(page).toHaveURL(`/orders/recording?order=${order}`);
    await main.getByRole("link", { name: /^Pesanan HK-/ }).first().click();
    await expect(page).toHaveURL(`/orders?order=${order}`);
    await context.close();
  } finally {
    await world?.cleanup();
  }
});

test.describe("the agency's lists and the admin's ticket", () => {
  let world: JobWorld;
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    world = await createJobWorld("backlist");
  });
  test.afterAll(async () => world?.cleanup());

  test("the agency comes back to its tab, search and filter", async ({ browser, baseURL }) => {
    const agency = await world.agency("Uji Agensi Daftar");
    const cleaner = await world.cleaner(agency.id, "Uji Petugas Daftar");
    const open = await world.job({ agencyId: agency.id, cleaner: null, startsIn: 600, address: "Jl. Uji Daftar No. 1, Jakarta Timur" });
    const done = await world.job({ agencyId: agency.id, cleaner, startsIn: -300, address: "Jl. Uji Daftar No. 2, Jakarta Timur", completedMinutesAgo: 60 });
    const context = await browser.newContext({ baseURL, storageState: await sessionOf(browser, baseURL, agency.user) });
    const page = await context.newPage();
    const main = page.getByRole("main");
    const cases = [
      [`/agency/orders?status=all&q=${open.code}`, open.id, "Kembali ke pekerjaan masuk"],
      ["/agency/orders?status=all", open.id, "Kembali ke pekerjaan masuk"],
      [`/agency/orders?status=unassigned&q=${open.code}`, open.id, "Kembali ke pekerjaan masuk"],
      [`/agency/past?q=${done.code}`, done.id, "Kembali ke pesanan selesai"],
    ];
    for (const [list, id, label] of cases) {
      await page.goto("/agency/services");
      await page.goto(list);
      await main.locator(`a[href*="order=${id}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`/job.order=${id}`));
      await main.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(list);
      await page.goBack();
      await expect(page).toHaveURL("/agency/services");
    }
    // Opened straight at a job: its own way back still leads to the list, kept filter included.
    await page.goto(`/agency/past/job?order=${done.id}&recording=available&q=HK`);
    await main.getByRole("link", { name: "Kembali ke pesanan selesai" }).click();
    await expect(page).toHaveURL("/agency/past?recording=available&q=HK");
    await context.close();
  });

  test("an order opened from a ticket leads back to the ticket, any other to the live monitor", async ({ browser, baseURL }) => {
    const agency = await world.agency("Uji Agensi Tiket");
    const order = await world.job({ agencyId: agency.id, cleaner: null, startsIn: 600, address: "Jl. Uji Tiket No. 1, Jakarta Timur" });
    const staff = await world.admin("Uji Admin Kembali");
    const { data: ticket, error } = await world.customer.client.rpc("open_ticket", { p_question: "Kapan Petugas datang?", p_urgency: "normal", p_order: order.id });
    expect(error).toBeNull();
    try {
      const context = await browser.newContext({ baseURL, storageState: await sessionOf(browser, baseURL, staff) });
      const page = await context.newPage();
      const main = page.getByRole("main");
      await page.goto(`/admin/tickets?ticket=${ticket}`);
      await main.locator(`a[href*="/admin/orders/${order.code}"]`).first().click();
      await expect(page).toHaveURL(`/admin/orders/${order.code}?tiket=${ticket}`);
      await main.getByRole("link", { name: "Kembali ke tiket" }).click();
      await expect(page).toHaveURL(`/admin/tickets?ticket=${ticket}`);
      await page.goto(`/admin/orders/${order.code}`);
      await main.getByRole("link", { name: "Kembali ke pemantauan langsung" }).click();
      await expect(page).toHaveURL("/admin/monitor");
      await context.close();
    } finally {
      await adminClient().from("support_tickets").delete().eq("id", ticket);
    }
  });
});

test("after ordering, the browser's back does not open the form again", async ({ browser, baseURL }) => {
  let customer: TestUser | undefined;
  let orderId = "";
  try {
    customer = await createTestUser("back-form", { full_name: "Uji Pelanggan Formulir" });
    const context = await browser.newContext({ baseURL, storageState: await sessionOf(browser, baseURL, customer) });
    const page = await context.newPage();
    await page.goto("/home");
    orderId = await bookSignedIn(page, "regular", "jakarta-barat", await lateWindow("jakarta-barat", "13.00", 2));
    await page.goBack();
    await expect(page).toHaveURL("/home");
    await context.close();
  } finally {
    if (orderId) await cancelOrder(orderId);
    await deleteTestUsers([customer]);
  }
});
