import { test, expect, type Browser, type Page } from "@playwright/test";

// Whiteboards (D119). Seeded Northside: "Winter term planning" is on Homework
// Club, which Jordan (owner) and Priya see and Sofia (staff, not on it) doesn't.

const ORG = "/northside-youth-collective";

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as ${name}` }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  return page;
}

test("a board updates live for everyone on it, with their cursors", async ({ browser }) => {
  const jordan = await signIn(browser, "Jordan Ellis");
  const priya = await signIn(browser, "Priya Shah");

  // pinned to the dashboard
  await jordan.getByRole("link", { name: "Winter term planning" }).click();
  await expect(jordan.getByRole("heading", { level: 1, name: "Winter term planning" })).toBeVisible();
  const url = jordan.url();
  await priya.goto(url);
  await expect(priya.getByRole("button", { name: /Sticky note: Chess club on Tuesdays/ })).toBeVisible();

  // each sees the other here
  await expect(jordan.getByRole("complementary").getByText("Priya Shah")).toBeVisible({ timeout: 15000 });
  await expect(priya.getByRole("complementary").getByText("Jordan Ellis")).toBeVisible();

  // Jordan's cursor shows on Priya's screen with his name
  const board = jordan.getByRole("group", { name: "Board" });
  const box = (await board.boundingBox())!;
  for (let i = 0; i < 5; i++) await jordan.mouse.move(box.x + 300 + i * 10, box.y + 60);
  await expect(priya.getByRole("group", { name: "Board" }).getByText("Jordan Ellis")).toBeVisible({ timeout: 15000 });

  // Jordan adds a sticky note and writes in it; it appears for Priya
  await jordan.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Sticky note" }).click();
  await board.click({ position: { x: 1100, y: 500 } });
  const editor = jordan.getByRole("textbox", { name: "Sticky note text" });
  await editor.fill("Field trip to the museum");
  await editor.press("Control+Enter");
  await expect(priya.getByRole("button", { name: "Sticky note: Field trip to the museum" })).toBeVisible({ timeout: 15000 });

  // and it's still there after a reload
  await priya.reload();
  const note = priya.getByRole("button", { name: "Sticky note: Field trip to the museum" });
  await expect(note).toBeVisible();

  // Priya deletes it from the keyboard; it's gone for Jordan too
  await note.focus();
  await priya.keyboard.press("Delete");
  await expect(jordan.getByRole("button", { name: "Sticky note: Field trip to the museum" })).toHaveCount(0, { timeout: 15000 });
});

test("boards open by join code only for people who can see them, and new ones start from the list", async ({ browser }) => {
  const jordan = await signIn(browser, "Jordan Ellis");
  await jordan.goto(`${ORG}/whiteboards`);
  const code = (await jordan.getByRole("row", { name: /Winter term planning/ }).getByRole("cell").nth(1).textContent())!.trim();
  expect(code).toMatch(/^\d{6}$/);

  // Sofia isn't on Homework Club: the board isn't listed and its code opens nothing
  const sofia = await signIn(browser, "Sofia Alvarez");
  await sofia.goto(`${ORG}/whiteboards`);
  await expect(sofia.getByRole("link", { name: /Winter term planning/ })).toHaveCount(0);
  await sofia.getByLabel("Join with a code").fill(code);
  await sofia.getByRole("button", { name: "Join" }).click();
  await expect(sofia.getByText("No whiteboard you can open has that code.")).toBeVisible();

  // Priya is on it: the code takes her there
  const priya = await signIn(browser, "Priya Shah");
  await priya.goto(`${ORG}/whiteboards`);
  await priya.getByLabel("Join with a code").fill(code);
  await priya.getByRole("button", { name: "Join" }).click();
  await expect(priya.getByRole("heading", { level: 1, name: "Winter term planning" })).toBeVisible();

  // Sofia starts an organization-wide board, which Priya can then see
  await sofia.getByRole("button", { name: "New whiteboard" }).click();
  const dialog = sofia.getByRole("dialog", { name: "New whiteboard" });
  await dialog.getByLabel("Name").fill("Volunteer ideas");
  await dialog.getByRole("button", { name: "Start whiteboard" }).click();
  await expect(sofia.getByRole("heading", { level: 1, name: "Volunteer ideas" })).toBeVisible();
  await priya.goto(`${ORG}/whiteboards`);
  await expect(priya.getByRole("link", { name: "Volunteer ideas" })).toBeVisible();
});

test("a board opens full screen and comes back (D129)", async ({ browser }) => {
  const priya = await signIn(browser, "Priya Shah");
  await priya.getByRole("link", { name: "Winter term planning" }).click();
  await expect(priya.getByRole("heading", { level: 1, name: "Winter term planning" })).toBeVisible();
  const open = priya.getByRole("button", { name: "Full screen" });
  await open.click();
  const close = priya.getByRole("button", { name: "Exit full screen" });
  await expect(close).toHaveAttribute("aria-pressed", "true");
  // the board fills the window
  const board = priya.getByRole("group", { name: "Board" });
  await expect(board).toBeVisible();
  await close.click();
  await expect(priya.getByRole("button", { name: "Full screen" })).toHaveAttribute("aria-pressed", "false");
  await priya.context().close();
});

test("on a phone a finger scrolls the board, moves a note, and full screen fits the window", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 412, height: 840 }, hasTouch: true, isMobile: true })).newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Jordan Ellis" }).click();
  await page.waitForURL(/\/dashboard$/);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByRole("link", { name: "Winter term planning" }).click();
  const board = page.getByRole("group", { name: "Board" });
  const note = page.getByRole("button", { name: "Sticky note: Chess club on Tuesdays" });
  await expect(note).toBeVisible();
  const frame = board.locator("..");
  const scrollLeft = () => frame.evaluate((el) => el.scrollLeft);

  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x: number, y: number, dx: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 8, y }] });
      await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };

  // full screen: nothing runs past the window
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
  const height = await page.evaluate(() => window.innerHeight);
  await expect.poll(async () => { const b = (await frame.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(height);

  // a finger on a note moves the note, not the board
  const before = (await note.boundingBox())!;
  const middle = before.y + before.height / 2;
  await swipe(before.x + 40, middle, 40);
  await expect.poll(async () => Math.round((await note.boundingBox())!.x - before.x)).toBe(40);
  expect(await scrollLeft()).toBe(0);
  await swipe(before.x + 80, middle, -40);
  await expect.poll(async () => Math.round((await note.boundingBox())!.x - before.x)).toBe(0);

  // a finger on the empty board scrolls it
  const b = (await frame.boundingBox())!;
  await swipe(b.x + b.width - 30, b.y + 15, -200);
  await expect.poll(scrollLeft).toBeGreaterThan(100);
  await page.context().close();
});
