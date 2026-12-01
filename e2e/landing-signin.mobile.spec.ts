import { expect, test, type Locator } from "@playwright/test";
import { signedInAs } from "./setup/auth-state";

// QA run 2026-11-29 (TAM_023), widened after a second finding: on a phone the landing header had no
// "Masuk" and the page no sign-up at all. Below 640 px a visitor now sees, in the header's one row, the
// language link, "Masuk" and "Daftar" (they take the place of "Pesan sekarang", which the hero still
// has big); a signed-in user keeps "Pesan sekarang" there.

test.use({ viewport: { width: 360, height: 740 } });

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  expect(result).not.toBeNull();
  return result!;
}

type Rect = { x: number; y: number; width: number; height: number };

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

for (const { path, signIn, signUp, signInTarget, signUpTarget, language, group } of [
  {
    path: "/",
    signIn: "Masuk",
    signUp: "Daftar",
    signInTarget: "/login",
    signUpTarget: "/signup",
    language: "EN English",
    group: "Bahasa",
  },
  {
    path: "/en",
    signIn: "Log in",
    signUp: "Sign up",
    signInTarget: "/en/login",
    signUpTarget: "/en/signup",
    language: "ID Bahasa Indonesia",
    group: "Language",
  },
]) {
  test.describe(`a visitor at ${path}`, () => {
    test("sees both links in the header, each a 44 px target, in one row without overlap or scroll", async ({
      page,
    }) => {
      await page.goto(path);
      const banner = page.getByRole("banner");
      const signInLink = banner.getByRole("link", { name: signIn, exact: true });
      const signUpLink = banner.getByRole("link", { name: signUp, exact: true });
      await expect(signInLink).toHaveCount(1);
      await expect(signUpLink).toHaveCount(1);
      await expect(signInLink).toBeVisible();
      await expect(signUpLink).toBeVisible();

      // One of each: the 640 px and wider header is display: none here.
      await expect(page.getByRole("link", { name: signIn, exact: true })).toHaveCount(1);
      await expect(page.getByRole("link", { name: signUp, exact: true })).toHaveCount(1);
      await expect(banner.getByRole("link", { name: /^(Pesan sekarang|Book now)$/ })).toHaveCount(0);

      const boxes = {
        wordmark: await box(banner.getByRole("link", { name: "HomeKlin" })),
        language: await box(banner.getByRole("group", { name: group }).getByRole("link", { name: language })),
        signIn: await box(signInLink),
        signUp: await box(signUpLink),
      };
      for (const [name, rect] of Object.entries(boxes)) {
        if (name === "wordmark") continue;
        expect(Math.round(rect.height), `${name} height`).toBeGreaterThanOrEqual(44); // sub-pixel layout
        expect(Math.round(rect.width), `${name} width`).toBeGreaterThanOrEqual(44);
      }
      // Left to right on one row, none leaving the screen, none touching another.
      const row = [boxes.wordmark, boxes.language, boxes.signIn, boxes.signUp];
      const middle = row[0].y + row[0].height / 2;
      for (const [index, rect] of row.entries()) {
        expect(Math.abs(rect.y + rect.height / 2 - middle), `item ${index} on the same row`).toBeLessThan(2);
        expect(rect.x, `item ${index} inside the screen`).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width, `item ${index} inside the screen`).toBeLessThanOrEqual(360);
        for (const other of row.slice(index + 1)) expect(overlaps(rect, other), `item ${index} overlaps`).toBe(false);
      }
      expect((await box(banner)).height).toBeLessThanOrEqual(65);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      // Neither label wraps onto a second line.
      for (const link of [signInLink, signUpLink]) {
        expect(await link.evaluate((element) => element.getClientRects().length)).toBe(1);
      }
    });

    test(`${signIn} opens the sign-in page`, async ({ page }) => {
      await page.goto(path);
      await page.getByRole("banner").getByRole("link", { name: signIn, exact: true }).click();
      await expect(page).toHaveURL(signInTarget);
    });

    test(`${signUp} opens the sign-up page`, async ({ page }) => {
      await page.goto(path);
      await page.getByRole("banner").getByRole("link", { name: signUp, exact: true }).click();
      await expect(page).toHaveURL(signUpTarget);
    });

    test("no longer has the sign-in line in the hero", async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("main").getByRole("link", { name: signIn, exact: true })).toHaveCount(0);
      await expect(page.getByText(/^(Sudah punya akun\?|Already have an account\?)$/)).toHaveCount(0);
    });
  });
}

test.describe("as a customer", () => {
  test.use(signedInAs.customer);

  for (const { path, signIn, signUp, cta } of [
    { path: "/", signIn: "Masuk", signUp: "Daftar", cta: "Pesan sekarang" },
    { path: "/en", signIn: "Log in", signUp: "Sign up", cta: "Book now" },
  ]) {
    test(`at ${path} sees no sign-in or sign-up, and "${cta}" stays in the header`, async ({ page }) => {
      await page.goto(path);
      const banner = page.getByRole("banner");
      await expect(banner.getByRole("link", { name: cta })).toBeVisible();
      await expect(page.getByRole("link", { name: signIn, exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: signUp, exact: true })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    });
  }
});
