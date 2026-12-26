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

test("the top bar's field searches what the viewer can see, in place (D126)", async ({ browser }) => {
  const page = await signIn(browser, "Jordan Ellis");
  // Ctrl K goes straight to the field: no second search box opens
  await page.keyboard.press("Control+k");
  const field = page.getByRole("combobox", { name: /^Search programs/ });
  await expect(field).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Search" })).toHaveCount(0);
  await page.keyboard.type("homework");
  await expect(page.getByRole("listbox", { name: "Results" }).getByRole("option", { name: /Homework Club/ }).first()).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Homework Club" })).toBeVisible();

  // Sofia isn't on Homework Club, so it doesn't come back for her
  const sofia = await signIn(browser, "Sofia Alvarez");
  const hers = sofia.getByRole("combobox", { name: /^Search programs/ });
  await hers.click();
  await hers.fill("homework");
  await expect(sofia.getByRole("status").filter({ hasText: "Nothing matches" })).toBeVisible();
  for (const p of [page, sofia]) await p.context().close();
});
