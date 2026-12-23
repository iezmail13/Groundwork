import { test, expect, type Browser, type Page } from "@playwright/test";

// The tab strip and search (D119). Seeded Northside: Jordan is the owner.

const ORG = "/northside-youth-collective";

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as ${name}` }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  return page;
}

test("pages open as tabs that persist, switch with the keyboard and close to a neighbour", async ({ browser }) => {
  const page = await signIn(browser, "Jordan Ellis");
  const strip = page.getByRole("tablist", { name: "Open pages" });
  const nav = page.getByRole("navigation", { name: "Main" }).first();

  // Dashboard is pinned and selected, with no close button
  await expect(strip.getByRole("tab", { name: "Dashboard" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Close Dashboard" })).toHaveCount(0);

  // the sidebar opens a tab, and going back to it focuses it rather than opening another
  await nav.getByRole("link", { name: /^Tasks/ }).click();
  await expect(strip.getByRole("tab", { name: "Tasks" })).toHaveAttribute("aria-selected", "true");
  await nav.getByRole("link", { name: "Calendar" }).click();
  await expect(strip.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");
  await nav.getByRole("link", { name: /^Tasks/ }).click();
  await expect(strip.getByRole("tab")).toHaveCount(3);

  // they survive a reload
  await page.reload();
  await expect(strip.getByRole("tab")).toHaveText(["Dashboard", "Tasks", "Calendar"]);

  // arrow keys move along the strip; Enter opens; Delete closes
  await strip.getByRole("tab", { name: "Tasks" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(strip.getByRole("tab", { name: "Calendar" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(strip.getByRole("tab", { name: "Dashboard" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${ORG}/calendar`));
  await expect(strip.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");

  // closing the open page moves to its neighbour (the one before, at the end)
  await page.getByRole("button", { name: "Close Calendar" }).click();
  await expect(page).toHaveURL(new RegExp(`${ORG}/tasks`));
  await expect(strip.getByRole("tab", { name: "Tasks" })).toBeFocused();
  await page.keyboard.press("Delete");
  await expect(page).toHaveURL(new RegExp(`${ORG}/dashboard`));
  await expect(strip.getByRole("tab")).toHaveText(["Dashboard"]);

  // the + button opens any page
  await page.getByRole("button", { name: "Open a page" }).click();
  await page.getByRole("menuitem", { name: "Documents" }).click();
  await expect(strip.getByRole("tab", { name: "Documents" })).toHaveAttribute("aria-selected", "true");
});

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
