import { expect, test } from "@playwright/test";
import { adminClient } from "../tests/integration/test-project";
import { createJobWorld, jakartaClock, sessionOf, type JobWorld } from "./job-test-data";
import type { StorageState } from "./setup/auth-state";

// Urgent jobs and refund points (2026-12-01) on a phone. A job without a cleaner is "Urgent" at its agency
// from 2 hours before its window; from 1.5 hours before it has failed, and the customer who paid for it gets
// its price as points, which pay for another order on step 3.

test.describe.configure({ mode: "serial", timeout: 120_000 });

let world: JobWorld;
let customerSession: StorageState;
let agencySession: StorageState;
let failed: Awaited<ReturnType<JobWorld["job"]>>;
let urgent: Awaited<ReturnType<JobWorld["job"]>>;
let unpaid: Awaited<ReturnType<JobWorld["job"]>>;

test.beforeAll(async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  world = await createJobWorld("points");
  const agency = await world.agency("Uji Agensi Poin");
  await world.cleaner(agency.id, "Uji Petugas Poin");
  const job = (startsIn: number, address: string) => world.job({ agencyId: agency.id, cleaner: null, startsIn, address });
  failed = await job(60, "Jl. Uji Gagal No. 1, Jakarta Timur");
  urgent = await job(110, "Jl. Uji Urgent No. 2, Jakarta Timur");
  unpaid = await job(60 * 24 * 3, "Jl. Uji Poin No. 3, Jakarta Timur");
  await adminClient().from("orders").update({ status: "pending_payment" }).eq("id", unpaid.id);
  customerSession = await sessionOf(browser, baseURL, world.customer);
  agencySession = await sessionOf(browser, baseURL, agency.user);
});

test.afterAll(async () => world?.cleanup());

test("the agency sees the urgent job with its deadline, and the failed one apart", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: agencySession });
  const page = await context.newPage();
  await page.goto("/agency");
  await expect(page.getByTestId("waiting-notice")).toContainText("1 pekerjaan urgent");
  await page.goto("/agency/orders");
  const deadline = jakartaClock(Date.parse(urgent.startsAt) - 90 * 60_000);
  await expect(page.locator(`[data-job="${urgent.id}"]`).getByText(`Urgent, tugaskan sebelum ${deadline} WIB`).first()).toBeVisible();
  await expect(page.locator(`[data-job="${failed.id}"]`)).toHaveCount(0);
  await page.goto("/agency/orders?status=missed");
  await expect(page.locator(`[data-job="${failed.id}"]`)).toHaveCount(1);
  await context.close();
});

test("the customer gets points for the failed order and pays another with them", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: customerSession });
  const page = await context.newPage();
  await page.goto(`/orders?order=${failed.id}`);
  const again = page.getByRole("region", { name: "Pesan jadwal lain" });
  await expect(again).toContainText("150.000 poin");
  await expect(again.getByRole("link", { name: "Pesan lagi" })).toHaveAttribute("href", /\/services$/);

  await page.goto("/home");
  const card = page.getByRole("region", { name: "Poin refund" });
  await expect(card).toContainText("150.000 poin");
  await expect(card).toContainText(`Pesanan ${failed.code} tidak terlaksana`);

  await page.goto(`/orders/pay?order=${unpaid.id}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Bayar dengan 150.000 poin" }).click();
  await expect(page.getByText("Poin refund", { exact: true })).toBeVisible({ timeout: 30_000 });
  const { data } = await adminClient().from("orders").select("status, payment_type, points_used").eq("id", unpaid.id).single();
  expect(data).toEqual({ status: "paid", payment_type: "points", points_used: 150_000 });

  await page.goto("/home");
  await expect(card).toContainText(`Dipakai untuk pesanan ${unpaid.code}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("home.png"), fullPage: true });
  await context.close();
});
