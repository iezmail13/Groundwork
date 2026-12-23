import { test, expect, type Browser, type Page } from "@playwright/test";

// Search (D119). The open-pages tab strip was removed at the owner's request (D120). Seeded Northside: Jordan is the owner.

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as ${name}` }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  return page;
}

test("Ctrl K searches what the viewer can see", async ({ browser }) => {
  const page = await signIn(browser, "Jordan Ellis");
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox").fill("homework");
  await expect(dialog.getByRole("option", { name: /Homework Club/ }).first()).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Homework Club" })).toBeVisible();

  // Sofia isn't on Homework Club, so it doesn't come back for her
  const sofia = await signIn(browser, "Sofia Alvarez");
  await sofia.getByRole("button", { name: /Search/ }).first().click();
  const hers = sofia.getByRole("dialog", { name: "Search" });
  await hers.getByRole("combobox").fill("homework");
  await expect(hers.getByRole("status").first()).toContainText("Nothing matches");
});
