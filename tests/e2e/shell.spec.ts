import { test, expect, type Browser, type Page } from "@playwright/test";

// The shell (D126, D127): the sidebar's pages can be put in each person's own
// order, saved on their account; its foot is a plain Sign out button; the top
// bar has no help button. Seeded Northside: Marcus is staff.

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as ${name}` }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  return page;
}

const rail = (page: Page) => page.getByRole("complementary", { name: "Sidebar" });
const order = (page: Page) => rail(page).locator("[data-nav-key]").evaluateAll((els) => els.map((el) => el.getAttribute("data-nav-key")));

test("the sidebar's pages move by keyboard and stay in the new order", async ({ browser }) => {
  const page = await signIn(browser, "Marcus Chen");
  const before = await order(page);
  expect(before.indexOf("calendar")).toBeGreaterThan(before.indexOf("tasks"));

  // pick Calendar up, move it one place up, drop it, following what a
  // screen reader hears at each step
  const at = before.indexOf("calendar") + 1;
  const grip = rail(page).getByRole("button", { name: "Move Calendar" });
  await grip.focus();
  await page.keyboard.press("Space");
  // the live region says it's picked up, then where it is
  await expect(page.getByText(`Calendar is at place ${at}.`)).toBeAttached();
  await expect(grip).toHaveAttribute("aria-pressed", "true");
  // a key pressed while a busy runner is still settling the drag can go
  // unheard: press again only once the last press has had time to be announced
  await expect(async () => {
    await page.keyboard.press("ArrowUp");
    await expect(page.getByText(`Calendar is at place ${at - 1}.`)).toBeAttached({ timeout: 1500 });
  }).toPass({ intervals: [500, 1000, 2000], timeout: 15_000 });
  await page.keyboard.press("Space");
  await expect(page.getByText(`Dropped Calendar at place ${at - 1}.`)).toBeAttached();
  await expect(grip).not.toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => order(page)).toEqual(
    (() => {
      const next = [...before];
      const at = next.indexOf("calendar");
      [next[at - 1], next[at]] = [next[at]!, next[at - 1]!];
      return next;
    })(),
  );

  // it's saved on the account: a fresh visit keeps it
  await page.waitForTimeout(500);
  await page.reload();
  const after = await order(page);
  expect(after.indexOf("calendar")).toBeLessThan(after.indexOf("tasks"));

  // Reset order brings the usual one back, and that's saved too
  await rail(page).getByRole("button", { name: "Reset order" }).click();
  await expect.poll(() => order(page)).toEqual(before);
  await expect(rail(page).getByRole("button", { name: "Reset order" })).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  expect(await order(page)).toEqual(before);

  // rows can be dragged, yet a plain click still opens the page
  await rail(page).getByRole("link", { name: /^Calendar/ }).click();
  await page.waitForURL(/\/calendar/);
  await page.context().close();
});

test("the sidebar ends in Sign out, and the top bar has no help button", async ({ browser }) => {
  const page = await signIn(browser, "Marcus Chen");
  await expect(page.getByRole("button", { name: "Help and keyboard shortcuts" })).toHaveCount(0);
  await rail(page).getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login|\/$/);
  await page.context().close();
});
