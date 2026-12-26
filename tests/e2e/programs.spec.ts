import { test, expect, type Browser, type Page } from "@playwright/test";

// The programs list (D128): each row shows work done against time used and
// says why it has its status; the filters are plain toggles, Mine and Needs
// attention. Seeded Northside: Priya is in charge of Homework Club.

const ORG = "/northside-youth-collective";

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as ${name}` }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  return page;
}

test("programs show work against time, say why, and filter by Mine", async ({ browser }) => {
  const page = await signIn(browser, "Priya Shah");
  await page.goto(`${ORG}/projects`);
  const filters = page.getByRole("navigation", { name: "Which programs" });
  await expect(filters.getByRole("link")).toHaveText(["Mine", "Needs attention"]);

  const row = page.getByRole("main").getByRole("row").filter({ has: page.getByRole("link", { name: "Homework Club", exact: true }) });
  const bar = row.getByRole("progressbar", { name: "Homework Club progress" });
  await expect(bar).toHaveAttribute("aria-valuetext", /% done: \d+ of \d+ done, \d+% of time used$/);
  await expect(row.getByText(/^\d+ of \d+ done · \d+% of time used$/)).toBeVisible();
  // the badge comes with its reason
  await expect(row.locator("[data-health]")).toBeVisible();
  await expect(row.getByText(/^(Starts .+|\d+ overdue|Behind: .+|Ended .+|Keeping pace|All done|No work yet)$/)).toBeVisible();

  // Mine turns on, then off again
  await filters.getByRole("link", { name: "Mine" }).click();
  await expect(page).toHaveURL(/who=mine/);
  await expect(filters.getByRole("link", { name: "Mine" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("main").getByRole("link", { name: "Homework Club", exact: true })).toBeVisible();
  await filters.getByRole("link", { name: "Mine" }).click();
  await expect(page).not.toHaveURL(/who=/);
  await page.context().close();
});
