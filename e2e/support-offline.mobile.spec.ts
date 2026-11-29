import { expect, test, type Page } from "@playwright/test";
import { signedInAs } from "./setup/auth-state";

// QA run 2026-11-29 (LNJ_070): sending a question with no connection says so and keeps what was typed,
// instead of an error page. Nothing reaches the server.

const typed = "Apakah jadwal saya bisa dipindah?";
const notice = "Tidak ada koneksi internet, jadi pesan belum terkirim.";
const panel = (page: Page) => page.getByRole("region", { name: /Hubungi admin/ });

test("a visitor's question stays when the connection is gone", async ({ page, context }) => {
  await page.goto("/support?q=zzzzqq");
  await page.waitForLoadState("networkidle");
  await panel(page).getByLabel("Nama Anda").fill("Uji Offline");
  await panel(page).getByRole("textbox", { name: "Pertanyaan Anda" }).fill(typed);
  await context.setOffline(true);
  await panel(page).getByRole("button", { name: "Chat dengan admin" }).click();
  await expect(panel(page).getByRole("alert").filter({ hasText: notice })).toBeVisible();
  await expect(panel(page).getByRole("textbox", { name: "Pertanyaan Anda" })).toHaveValue(typed);
  await context.setOffline(false);
});

test.describe("as a signed-in customer", () => {
  test.use(signedInAs.customer);

  test("the question stays when the connection is gone", async ({ page, context }) => {
    await page.goto("/support?q=zzzzqq");
    await page.waitForLoadState("networkidle");
    await panel(page).getByRole("textbox", { name: "Pertanyaan Anda" }).fill(typed);
    await context.setOffline(true);
    await panel(page).getByRole("button", { name: "Kirim ke admin" }).click();
    await expect(panel(page).getByRole("alert").filter({ hasText: notice })).toBeVisible();
    await expect(panel(page).getByRole("textbox", { name: "Pertanyaan Anda" })).toHaveValue(typed);
    await context.setOffline(false);
  });
});
