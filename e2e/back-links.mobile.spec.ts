import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, type TestUser } from "../tests/integration/test-project";
import { lateWindow } from "./booking-test-data";
import { createJobWorld, sessionOf, type JobWorld } from "./job-test-data";
import type { StorageState } from "./setup/auth-state";

// The way back on every page (2026-12-01): it leads to where the customer came from, and the page just left
// does not come back with the browser's own back.

test.describe.configure({ timeout: 120_000 });

test.describe("a job under way", () => {
  let world: JobWorld;
  let session: StorageState;
  let live: Awaited<ReturnType<JobWorld["job"]>>;

  test.beforeAll(async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    world = await createJobWorld("back");
    const agency = await world.agency("Uji Agensi Kembali");
    const cleaner = await world.cleaner(agency.id, "Uji Petugas Kembali");
    live = await world.job({ agencyId: agency.id, cleaner, startsIn: -10, address: "Jl. Uji Kembali No. 1, Jakarta Timur", checkedInMinutesAgo: 5 });
    session = await sessionOf(browser, baseURL, world.customer);
  });
  test.afterAll(async () => world?.cleanup());

  test("the live view and the order lead back home, and stay behind", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, storageState: session });
    const page = await context.newPage();
    const main = page.getByRole("main");
    await page.goto("/support");
    await page.goto("/home");
    await main.getByRole("link", { name: "Tonton langsung" }).click();
    await expect(page).toHaveURL(`/orders/live?order=${live.id}&from=beranda`);
    await main.getByRole("link", { name: "Kembali ke Beranda" }).click();
    await expect(page).toHaveURL("/home");

    await main.getByRole("link", { name: "Lihat pesanan" }).click();
    await expect(page).toHaveURL(`/orders?order=${live.id}`);
    await main.getByRole("link", { name: "Kembali ke Beranda" }).click();
    await expect(page).toHaveURL("/home");
    await page.goBack();
    await expect(page).toHaveURL("/support");

    // Opened from the order, the live view leads back to it, and the order home: never to the live view again.
    await page.goto(`/orders?order=${live.id}`);
    await main.getByRole("link", { name: "Tonton langsung" }).first().click();
    await expect(page).toHaveURL(new RegExp("/orders/live"));
    await main.getByRole("link", { name: `Pesanan ${live.code}` }).click();
    await expect(page).toHaveURL(`/orders?order=${live.id}`);
    await main.getByRole("link", { name: "Kembali ke Beranda" }).click();
    await expect(page).toHaveURL("/home");
    await page.goBack();
    await expect(page).not.toHaveURL(/orders\/live/);
    await context.close();
  });
});

test.describe("a visitor who signs in halfway through ordering", () => {
  let customer: TestUser;
  test.use({ storageState: { cookies: [], origins: [] } });
  test.beforeAll(async () => {
    customer = await createTestUser("back-customer", { full_name: "Uji Pelanggan Kembali" });
  });
  test.afterAll(async () => deleteTestUsers([customer]));

  test("goes back through the steps to where they started, never round and round", async ({ page }) => {
    const window = await lateWindow("jakarta-barat", "13.00", 1);
    const services = `/services?area=jakarta-barat&layanan=regular&starts=${encodeURIComponent(window.startsAt)}`;
    await page.goto("/home");
    await page.getByRole("link", { name: "Layanan" }).last().click();
    await expect(page).toHaveURL(/\/services/);
    const next = `/pesan?layanan=regular&area=jakarta-barat&starts=${encodeURIComponent(window.startsAt)}`;
    await page.evaluate((href) => location.assign(href), next);
    await expect(page).toHaveURL(/\/login\?next=/);

    // The sign-in page leads back to the choice, kept.
    await page.getByRole("link", { name: "Kembali ke pilihan layanan" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(services);
    await page.evaluate((href) => location.assign(href), next);
    await expect(page).toHaveURL(/login/);
    await page.evaluate(() => location.assign(`${location.href}&cara=sandi`));
    await expect(page).toHaveURL(/cara=sandi/);
    await page.getByLabel("Email").fill(customer.email);
    await page.getByLabel("Kata sandi", { exact: true }).fill(customer.password);
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/pesan\?/, { timeout: 30_000 });

    const back = page.getByRole("banner").getByRole("link", { name: "Kembali" });
    await back.click();
    await expect(page).toHaveURL(/\/services\?/);
    await back.click();
    await expect(page).toHaveURL("/home");
  });
});
