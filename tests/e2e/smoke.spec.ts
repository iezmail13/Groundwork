import { readFileSync } from "node:fs";
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

// End-to-end smoke test of the main flows against a running app and the local
// Supabase stack. Sign-in goes through a real magic link, fetched from the
// local mail catcher (Mailpit).

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** A setting from the environment, or from the .env.local the dev server reads. */
function setting(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const line = readFileSync(".env.local", "utf8")
    .split("\n")
    .find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`${name} is not set`);
  return line.slice(name.length + 1).trim();
}

async function magicLinkFor(request: APIRequestContext, email: string): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const body = (await search.json()) as { messages?: { ID: string }[] };
    const id = body.messages?.[0]?.ID;
    if (id) {
      const message = (await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json()) as { HTML: string };
      const href = /href="([^"]+)"/.exec(message.HTML)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No magic-link email arrived for ${email}`);
}

async function signInWithMagicLink(page: Page, request: APIRequestContext, email: string) {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: /sign-in link/i }).click();
  await expect(page.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  await finishSignIn(page, await magicLinkFor(request, email));
}

/** Opens an emailed link: it lands on /auth/confirm, and nothing happens until the button is pressed. */
async function finishSignIn(page: Page, link: string) {
  expect(new URL(link).pathname).toBe("/auth/confirm");
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Finish signing in" })).toBeVisible();
  await page.getByRole("button", { name: "Continue to Groundwork" }).click();
}

/** Full-page navigation inside an organization, then wait until React has hydrated. */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
}

async function widgetOrder(page: Page): Promise<string[]> {
  return page.locator("li[data-widget]").evaluateAll((els) => els.map((el) => el.getAttribute("data-widget") ?? ""));
}

test.describe.configure({ mode: "serial" });

test("main flows: sign in, project, task, move, event, document, preset, dashboard layout", async ({ page, request }) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.org`;
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  // 1. Sign in with a magic link, then create an organization.
  await signInWithMagicLink(page, request, email);
  await expect(page).toHaveURL(/\/create-organization$/);
  await page.getByLabel("Your name").fill("Erin Tester");
  await page.getByLabel("Organization name").fill(`E2E Org ${stamp}`);
  await page.getByRole("radio", { name: /Business/ }).check();
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  const base = new URL(page.url()).pathname.replace(/\/dashboard$/, "");

  // 2. Create a project.
  await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(new RegExp(`${base}/projects$`));
  await page.getByRole("button", { name: "Add project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Name").fill("Launch plan");
  await dialog.getByLabel("Description").fill("Everything we need for the October launch.");
  // a server-side validation error keeps everything that was typed
  await dialog.getByLabel("Start date").fill("2026-10-10");
  await dialog.getByLabel("End date").fill("2026-10-01");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByText("The end date must be on or after the start date.")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue("Launch plan");
  await expect(dialog.getByLabel("Description")).toHaveValue("Everything we need for the October launch.");
  await dialog.getByLabel("End date").fill("2026-10-31");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Launch plan");

  // 3. Add a task with the inline quick-add.
  await page.getByLabel("New task title").fill("Draft the launch checklist");
  await page.getByLabel("Due date").fill("2026-11-02");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.locator('section[aria-labelledby="project-tasks"]').getByRole("link", { name: "Draft the launch checklist" })).toBeVisible();
  // quick-add starts fresh, so the next task doesn't inherit this one's due date
  await expect(page.getByLabel("New task title")).toHaveValue("");
  await expect(page.getByLabel("Due date")).toHaveValue("");

  // 4. The board (D101): reorder within a column with the keyboard, claim the task (it moves to
  // In progress), tick it done (it leaves the board, with Undo), and find it under Completed.
  await visit(page, `${base}/tasks`);
  const todo = page.locator('section[data-column="todo"]');
  const inProgress = page.locator('section[data-column="in_progress"]');
  const handle = page.getByRole("button", { name: "Reorder “Draft the launch checklist”" });
  await expect(handle).toBeVisible();
  const cards = () => todo.locator("li[data-task-id]").evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  const from = (await cards()).findIndex((text) => text.includes("Draft the launch checklist"));
  expect(from).toBeGreaterThan(0);
  // wait on dnd-kit's screen-reader announcements between keys, as a keyboard user would
  const announcer = page.locator("[aria-live]");
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await expect(announcer.filter({ hasText: `“Draft the launch checklist” is over position ${from + 1}` })).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  await expect(announcer.filter({ hasText: `is over position ${from}.` })).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(announcer.filter({ hasText: `Moved “Draft the launch checklist” to position ${from}` })).toHaveCount(1);
  await page.reload();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  expect((await cards()).findIndex((text) => text.includes("Draft the launch checklist"))).toBe(from - 1);

  await todo.getByRole("button", { name: "Claim Draft the launch checklist" }).click();
  await expect(inProgress.getByRole("link", { name: "Draft the launch checklist" })).toBeVisible();
  await expect(todo.getByRole("link", { name: "Draft the launch checklist" })).toHaveCount(0);
  await inProgress.getByRole("checkbox", { name: "Done: Draft the launch checklist" }).click();
  const toast = page.getByRole("status").filter({ hasText: "“Draft the launch checklist” is done." });
  await expect(toast).toBeVisible();
  await expect(inProgress.getByRole("link", { name: "Draft the launch checklist" })).toHaveCount(0);
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(inProgress.getByRole("link", { name: "Draft the launch checklist" })).toBeVisible();
  await inProgress.getByRole("checkbox", { name: "Done: Draft the launch checklist" }).click();
  await expect(inProgress.getByRole("link", { name: "Draft the launch checklist" })).toHaveCount(0);
  // filters sit behind one button (D110)
  await page.getByRole("button", { name: /^Filters/ }).click();
  // finished work is one checkbox; status is the board's columns (D112)
  await page.getByLabel("Include finished work").check();
  await expect(page.getByRole("button", { name: "Filters, 1 on" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Filters on" })).toContainText("Including finished work");
  const done = page.locator('section[data-column="done"]');
  await expect(done.getByRole("link", { name: "Draft the launch checklist" })).toBeVisible();
  // "include" keeps the open work beside it
  await expect(page.locator('section[data-column="todo"]')).toBeVisible();
  await expect(inProgress).toBeVisible();
  // open the task and edit it on its own page
  await done.getByRole("link", { name: "Draft the launch checklist" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Draft the launch checklist" })).toBeVisible();
  await page.getByLabel("Title").fill("Finalize the launch checklist");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Finalize the launch checklist" })).toBeVisible();

  // 5. Add an event from the calendar.
  await visit(page, `${base}/calendar`);
  await page.getByRole("button", { name: "New meeting" }).click();
  const eventDialog = page.getByRole("dialog", { name: "New meeting" });
  await eventDialog.getByLabel("Title").fill("Launch kickoff");
  await eventDialog.getByLabel("Starts").fill("10:00");
  await eventDialog.getByLabel("Ends").fill("11:00");
  await eventDialog.getByLabel("Location").fill("Boardroom");
  await eventDialog.getByRole("button", { name: "Add meeting" }).click();
  await expect(eventDialog).toBeHidden();
  // open it again from the grid and edit it
  await page.getByRole("button", { name: /Launch kickoff/ }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit meeting" });
  await expect(editDialog.getByLabel("Title")).toHaveValue("Launch kickoff");
  await expect(editDialog.getByLabel("Starts")).toHaveValue("10:00");
  await editDialog.getByLabel("Location").fill("Room 2");
  await editDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(editDialog).toBeHidden();
  await visit(page, `${base}/calendar?view=agenda`);
  await expect(page.getByText("Launch kickoff")).toBeVisible();
  await expect(page.getByText("Room 2")).toBeVisible();

  // 6. Upload a document, then find it by tag and by name.
  await visit(page, `${base}/documents`);
  await page.getByRole("button", { name: "Upload a document" }).first().click();
  const upload = page.getByRole("dialog", { name: "Upload a document" });
  await upload.getByLabel("File").setInputFiles({
    name: "launch-checklist.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("step,owner\nbook venue,erin\nsend invites,erin\n"),
  });
  // a bad tag is caught before anything is uploaded, and the dialog stays open to fix it
  await upload.getByLabel("Tags").fill("an-unreasonably-long-tag-name-that-goes-past-forty");
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload.getByText("Keep each tag under 40 characters.")).toBeVisible();
  await upload.getByLabel("Tags").fill("Launch, Checklists");
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload).toBeHidden();
  const docLink = page.getByRole("link", { name: "launch-checklist.csv" }).first();
  await expect(docLink).toBeVisible();
  // a file the browser types generically (Markdown on Windows) is stored under its real type
  await page.getByRole("button", { name: "Upload a document" }).first().click();
  await upload.getByLabel("File").setInputFiles({
    name: "meeting-notes.md",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("# Meeting notes\n- confirm the venue\n"),
  });
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload).toBeHidden();
  const notesLink = page.getByRole("link", { name: "meeting-notes.md" }).first();
  await expect(notesLink).toBeVisible();
  const notes = await page.request.get((await page.request.get((await notesLink.getAttribute("href"))!, { maxRedirects: 0 })).headers().location!);
  expect(notes.headers()["content-type"]).toContain("text/markdown");
  await page.getByLabel("Search by name or tag").fill("checklists");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=checklists/);
  await expect(docLink).toBeVisible();
  await page.getByLabel("Search by name or tag").fill("launch-check");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(docLink).toBeVisible();
  // downloading goes through a short-lived signed URL that serves the file
  const href = await docLink.getAttribute("href");
  const redirect = await page.request.get(href!, { maxRedirects: 0 });
  expect(redirect.status()).toBe(303);
  expect(redirect.headers().location).toContain("/storage/v1/object/sign/documents/");
  expect(await (await page.request.get(redirect.headers().location!)).text()).toContain("book venue");
  await page.getByLabel("Search by name or tag").fill("nonexistent-zebra");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("No documents match")).toBeVisible();

  // 7. Switch the preset and watch the whole UI relabel.
  await visit(page, `${base}/settings`);
  // settings are the preset, the people, the organization, its branding, your own
  // profile and your notifications (no accounting link for now, D110); words aren't
  // editable one by one
  const sections = page.getByRole("navigation", { name: "Settings sections" });
  await expect(sections.getByRole("link")).toHaveCount(6);
  await expect(sections.getByRole("link", { name: "Finance" })).toHaveCount(0);
  await expect(sections.getByRole("link", { name: "Notifications" })).toHaveCount(1);
  await expect(sections.getByRole("link", { name: "Branding" })).toHaveCount(1);
  await expect(sections.getByRole("link", { name: "Profile" })).toHaveCount(1);
  await expect(sections.getByRole("link", { name: "Terminology" })).toHaveCount(0);
  await expect(sections.getByRole("link", { name: "Theme" })).toHaveCount(0);
  await page.getByRole("radio", { name: /Tutoring/ }).check();
  await page.getByRole("button", { name: "Apply preset" }).click();
  await expect(page.getByText("Preset applied")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  // several programs make the heading a group that opens to list them (D111)
  await nav.getByRole("button", { name: /^Subjects/ }).click();
  await expect(nav.getByRole("link", { name: "All subjects" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Materials" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tutors" })).toBeVisible();

  // 8. Reorder a dashboard widget with the keyboard, reload, and confirm it persisted.
  await visit(page, `${base}/dashboard`);
  // the preset's words reach the dashboard too
  await expect(page.getByRole("heading", { name: "Subject progress" })).toBeVisible();
  const before = await widgetOrder(page);
  expect(before.slice(0, 2)).toEqual(["tasks", "priority"]);
  await page.getByRole("button", { name: "Customize" }).click();
  const moveHandle = page.getByRole("button", { name: "Move My tasks" });
  await moveHandle.focus();
  await page.keyboard.press("Space");
  await expect(moveHandle).toHaveAttribute("aria-pressed", "true");
  // move only once the drop positions are measured, which the first "over" announcement shows
  await expect(page.locator("[aria-live]").filter({ hasText: "My tasks is over position 1" })).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[aria-live]").filter({ hasText: "My tasks is over position 2" })).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").filter({ hasText: "Layout saved." })).toBeVisible();
  const after = await widgetOrder(page);
  expect(after.slice(0, 2)).toEqual(["priority", "tasks"]);
  // resize and hide too, so persistence covers every kind of change
  await page.getByRole("radio", { name: "Large" }).first().check({ force: true });
  await page.getByRole("button", { name: "Hide Coming up" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Layout saved." })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  expect(await widgetOrder(page)).toEqual(after.filter((id) => id !== "coming_up"));
  await expect(page.locator('li[data-widget="priority"]')).toHaveClass(/xl:col-span-12/);
  await expect(page.getByRole("heading", { name: "Coming up" })).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});

test("invitations: invite, accept by magic link, change role, remove, last-owner guard", async ({ page, browser, request }) => {
  const invitee = `invitee-${Date.now()}@example.org`;
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Jordan Ellis" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await visit(page, "/northside-youth-collective/settings?view=members");

  // existing members can't be invited again
  await page.getByLabel("Email", { exact: true }).fill("priya@northside.example.org");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText("That person is already in this organization.")).toBeVisible();

  await page.getByLabel("Email", { exact: true }).fill(invitee);
  // an owner can hand out every role, highest first
  await expect(page.getByLabel("Role", { exact: true }).locator("option")).toHaveText(["Owner", "Manager", "Admin", "Staff", "Viewer"]);
  await page.getByLabel("Role", { exact: true }).selectOption("manager");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const link = await page.getByLabel("Invite link", { exact: true }).inputValue();
  // the form starts fresh, so the next invite can't silently inherit a higher role
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Role", { exact: true })).toHaveValue("staff");
  expect(link).toMatch(/\/invite\/[0-9a-f]{64}$/);

  // the invitee opens the link in their own browser, signs in, and accepts
  const other = await browser.newContext();
  const guest = await other.newPage();
  await guest.goto(link);
  await expect(guest.getByRole("heading", { name: "Join Northside Youth Collective" })).toBeVisible();
  await expect(guest.getByLabel("Work email")).toHaveValue(invitee);
  await guest.getByRole("button", { name: /sign-in link/i }).click();
  await expect(guest.getByText(`Check ${invitee} for a sign-in link`)).toBeVisible();
  await finishSignIn(guest, await magicLinkFor(request, invitee));
  await expect(guest).toHaveURL(/\/invite\//);
  await guest.getByRole("button", { name: "Join Northside Youth Collective" }).click();
  await expect(guest).toHaveURL(/\/northside-youth-collective\/dashboard$/);
  await other.close();

  // they joined as a manager; demote them, then remove them
  await visit(page, "/northside-youth-collective/settings?view=members");
  const row = page.getByRole("row").filter({ hasText: invitee });
  await expect(row).toBeVisible();
  await expect(row.getByRole("combobox")).toHaveValue("manager");
  await row.getByRole("combobox").selectOption("staff");
  await row.getByRole("button", { name: "Update" }).click();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: invitee }).getByRole("combobox")).toHaveValue("staff");
  await page.getByRole("button", { name: `Remove ${invitee}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("row").filter({ hasText: invitee })).toHaveCount(0);

  // the owner can start a transfer to anyone who isn't already an owner, and back out
  await page.getByRole("button", { name: "Transfer ownership" }).click();
  const transfer = page.getByRole("dialog", { name: "Transfer ownership" });
  // everyone who isn't already an owner; seeded members share a join time, so compare without order
  const candidates = transfer.getByLabel("New owner").locator("option:not([disabled])");
  await expect(candidates).toHaveCount(3);
  expect((await candidates.allTextContents()).sort()).toEqual(["Marcus Chen", "Priya Shah", "Sofia Alvarez"]);
  await transfer.getByRole("button", { name: "Cancel" }).click();
  await expect(transfer).toBeHidden();

  // the only owner can't leave
  await page.getByRole("button", { name: "Leave the organization" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Leave" }).click();
  await expect(page.getByRole("dialog").getByText("An organization must keep at least one owner")).toBeVisible();
});

test("role ladder: managers grant only lower roles, staff see settings read-only", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Priya Shah" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await visit(page, "/northside-youth-collective/settings?view=members");
  // the owner outranks a manager, so their row is read-only
  const owner = page.getByRole("row").filter({ hasText: "Jordan Ellis" });
  await expect(owner.getByRole("combobox")).toHaveCount(0);
  await expect(owner.getByText("Owner", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Jordan Ellis" })).toHaveCount(0);
  // a manager can change and invite only the ranks below them
  await expect(page.getByLabel("Role for Marcus Chen").locator("option")).toHaveText(["Admin", "Staff", "Viewer"]);
  await expect(page.getByLabel("Role", { exact: true }).locator("option")).toHaveText(["Admin", "Staff", "Viewer"]);
  await expect(page.getByRole("button", { name: "Transfer ownership" })).toHaveCount(0);

  const context = await browser.newContext();
  const staff = await context.newPage();
  await staff.goto("/login");
  await staff.getByRole("button", { name: "Sign in as Sofia Alvarez" }).click();
  await expect(staff).toHaveURL(/dashboard$/);
  await visit(staff, "/northside-youth-collective/settings?view=members");
  await expect(staff.getByText("Only owners and managers can change settings.")).toBeVisible();
  await expect(staff.getByRole("main").getByRole("combobox")).toHaveCount(0);
  await expect(staff.getByRole("heading", { name: "Invite someone" })).toHaveCount(0);
  // staff can still leave on their own
  await expect(staff.getByRole("button", { name: "Leave the organization" })).toBeVisible();
  await context.close();
});

test("sign-in links work on another device and survive mail scanners", async ({ browser, request }) => {
  const email = `device-${Date.now()}@example.org`;
  // request the link on one "device"
  const laptop = await browser.newContext();
  const laptopPage = await laptop.newPage();
  await laptopPage.goto("/login?next=%2F%09%2Fevil.example");
  await laptopPage.getByLabel("Work email").fill(email);
  await laptopPage.getByRole("button", { name: /sign-in link/i }).click();
  await expect(laptopPage.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  const link = await magicLinkFor(request, email);
  await laptop.close();

  // a mail scanner opens the link first; that must not use up the token
  const scanned = await request.get(link);
  expect(scanned.status()).toBe(200);
  expect(await scanned.text()).toContain("Continue to Groundwork");

  // then the person opens it on a phone with no cookies from the first device
  const phone = await browser.newContext();
  const phonePage = await phone.newPage();
  await finishSignIn(phonePage, link);
  // signed in, and the smuggled off-site "next" was neutralised
  await expect(phonePage).toHaveURL(/\/create-organization$/);
  await phone.close();
});

test("sign-in links still work when Supabase swaps in the Site URL", async ({ browser, request }) => {
  const email = `fallback-${Date.now()}@example.org`;
  // a sign-in asked for from a host that isn't on the redirect allow-list
  // (say, a domain added after the last deploy): Supabase replaces the
  // redirect with its bare Site URL
  const otp = await request.post(
    `${setting("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/otp?redirect_to=${encodeURIComponent("https://not-allowed.example/auth/confirm?next=%2F")}`,
    { headers: { apikey: setting("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") }, data: { email, create_user: true } },
  );
  expect(otp.ok()).toBe(true);
  const link = await magicLinkFor(request, email);
  expect(new URL(link).host).not.toContain("&");
  expect(new URL(link).searchParams.get("token_hash")).toBeTruthy();

  const context = await browser.newContext();
  const page = await context.newPage();
  await finishSignIn(page, link);
  await expect(page).toHaveURL(/\/create-organization$/);
  await context.close();
});

test("links in Supabase's default email format still sign in", async ({ page, request }) => {
  // a code that can't be exchanged sends the person back to sign in again
  await page.goto("/auth/confirm?code=not-a-real-code&next=%2F");
  await expect(page).toHaveURL(/\/login\?error=link$/);

  // a real default-format link: Supabase verifies it, then redirects to /auth/confirm with ?code=
  const email = `default-format-${Date.now()}@example.org`;
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: /sign-in link/i }).click();
  await expect(page.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  const ours = new URL(await magicLinkFor(request, email));
  const redirectTo = `${ours.origin}/auth/confirm?next=%2F`;
  const verify =
    `${setting("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/verify?token=${ours.searchParams.get("token_hash")}` +
    `&type=magiclink&redirect_to=${encodeURIComponent(redirectTo)}`;
  await page.goto(verify);
  await expect(page).toHaveURL(/\/create-organization$/);
});

test("landing page: signed-out visitors see the hero, the features, the problems, and a way in", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Manage your work from the ground up");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByText("The operating system for nonprofits and community organizations.")).toBeVisible();
  await expect(page.getByText("No credit card needed.")).toBeVisible();
  await expect(page.getByRole("img", { name: /Groundwork dashboard/ })).toBeVisible();
  // the headline breaks onto two lines on a wide screen (D117)
  const lines = await page.locator("#hero-title > span").evaluateAll((spans) => spans.map((s) => s.getBoundingClientRect().top));
  const [first, second] = lines;
  expect(lines).toHaveLength(2);
  expect(second! - first!).toBeGreaterThan(0);
  for (const heading of ["Sound familiar?", "How it works", "Get your team on the same page"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("heading", { level: 2, name: /in one place$/ })).toBeVisible();
  for (const feature of ["Programs and projects", "Tasks and board", "Calendar and reminders", "Documents"]) {
    await expect(page.getByRole("heading", { level: 3, name: feature })).toBeVisible();
  }

  // the questions section is off the page for now (D117)
  await expect(page.getByRole("heading", { level: 2, name: "Questions" })).toHaveCount(0);

  // "Log in" opens the sign-in form over the page, at /login, without a page load (D117)
  let loads = 0;
  page.on("load", () => loads++);
  const site = page.getByRole("navigation", { name: "Site" });
  // Security is a footer link only; the masthead keeps Features, the demo and the ways in
  await expect(site.getByRole("link", { name: "Security" })).toHaveCount(0);
  const login = site.getByRole("link", { name: "Log in" });
  const signIn = page.getByRole("dialog", { name: "Sign in to Groundwork" });
  await login.focus();
  await page.keyboard.press("Enter");
  await expect(signIn).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "Manage your work from the ground up" })).toBeAttached();
  await expect(signIn.getByLabel("Work email")).toBeVisible();
  await expect(signIn.getByRole("link", { name: "Try the demo" })).toHaveAttribute("href", "/demo");
  // focus stays inside, and Escape goes back to / with focus on the link that opened it
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog")))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(signIn).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(login).toBeFocused();
  // the close button, and a click outside, close it too
  await login.click();
  await signIn.getByRole("button", { name: "Close" }).click();
  await expect(signIn).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await login.click();
  await expect(signIn).toBeVisible();
  await page.mouse.click(8, 450);
  await expect(signIn).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  // "Start free" opens the sign-up wording of the same form
  await site.getByRole("link", { name: "Start free" }).first().click();
  const signUp = page.getByRole("dialog", { name: "Create your free Groundwork account" });
  await expect(signUp).toBeVisible();
  await expect(page).toHaveURL(/\/signup$/);
  await page.keyboard.press("Escape");
  await expect(signUp).toHaveCount(0);
  expect(loads).toBe(0);

  // opened directly, /login is a full page in the landing frame, with a way home
  await page.goto("/login");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to Groundwork" })).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/signup");
  await expect(page.getByRole("heading", { level: 1, name: "Create your free Groundwork account" })).toBeVisible();
  await page.getByRole("link", { name: "Groundwork home" }).click();
  await expect(page).toHaveURL(/\/$/);

  // on a phone the links sit behind a menu button
  const phone = await browser.newPage({ viewport: { width: 360, height: 740 } });
  await phone.goto("/");
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await phone.waitForLoadState("networkidle");
  const menu = phone.getByRole("button", { name: "Open menu" });
  await menu.click();
  await expect(phone.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
  await phone.locator("#site-menu").getByRole("link", { name: "Log in" }).click();
  await expect(phone).toHaveURL(/\/login$/);
  await expect(phone.getByRole("dialog", { name: "Sign in to Groundwork" })).toBeVisible();
  await phone.goto("/login");
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await phone.close();
  await context.close();
});

test("sign-in from the modal on the landing page, with an emailed link", async ({ page, request }) => {
  const email = `modal-${Date.now()}@example.org`;
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Log in" }).click();
  const signIn = page.getByRole("dialog", { name: "Sign in to Groundwork" });
  await signIn.getByLabel("Work email").fill(email);
  await signIn.getByRole("button", { name: /sign-in link/i }).click();
  await expect(signIn.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  await finishSignIn(page, await magicLinkFor(request, email));
  await expect(page).toHaveURL(/\/create-organization$/);
});

test("public pages load signed out, at phone width, with the footer links", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  for (const [path, title] of [
    ["/security", "Security"],
    ["/privacy", "Privacy"],
    ["/terms", "Terms"],
  ] as const) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const footer = page.getByRole("navigation", { name: "Footer" });
    for (const link of ["Security", "Privacy", "Terms"]) await expect(footer.getByRole("link", { name: link })).toBeVisible();
  }
  // where data lives is stated as verified
  await page.goto("/security");
  await expect(page.getByText(/US East region in the United States/).first()).toBeVisible();
  await expect(page.getByText(/doesn't offer restorable backups yet/)).toBeVisible();
  await context.close();
});

test("Start free: a new person signs up, then creates their organization", async ({ page, request }) => {
  const email = `signup-${Date.now()}@example.org`;
  // straight to /signup, the full page (the modal over / is covered above)
  await page.goto("/signup");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a link to get started" }).click();
  await expect(page.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  await finishSignIn(page, await magicLinkFor(request, email));
  await expect(page).toHaveURL(/\/create-organization$/);
});

test("sign-in works before JavaScript loads (progressive enhancement)", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const email = `nojs-${Date.now()}@example.org`;
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: /sign-in link/i }).click();
  await expect(page.getByText(`Check ${email} for a sign-in link`)).toBeVisible();
  // the email address wasn't put in the URL by a native GET fallback
  expect(page.url()).not.toContain(encodeURIComponent(email));
  await context.close();
});

test("seeded demo: dev sign-in shortcut, reminders and private layouts", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Priya Shah" }).click();
  await expect(page).toHaveURL(/\/northside-youth-collective\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Reminders" })).toBeVisible();
  // the seeded overdue work belongs to people she oversees, so it shows under "All work"
  await page.getByRole("navigation", { name: "Dashboard scope" }).getByRole("link", { name: "All work" }).click();
  await expect(page).toHaveURL(/scope=all/);
  const deadlines = page.locator('li[data-widget="deadlines"]');
  await expect(deadlines.getByText("overdue", { exact: true })).toBeVisible();
  await expect(deadlines.locator(".text-3xl").first()).toHaveText(/^[1-9]\d*$/);
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  await expect(nav.getByRole("button", { name: /^Programs/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Program progress" })).toBeVisible();
  // tasks appear on the calendar by due date, and clicking one opens it
  await visit(page, "/northside-youth-collective/calendar");
  await expect(page.locator('td[aria-current="date"]')).toHaveCount(1);
  await page.getByRole("link", { name: /Post the drive on community boards/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Post the drive on community boards" })).toBeVisible();
});

test("reduced motion disables animation", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Marcus Chen" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  const animation = await page
    .locator("li[data-widget]")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animation).toBe("none");
  // nothing on the page is left animating (the logo's own motion went with the old mark, D114)
  await page.waitForLoadState("networkidle");
  const running = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.playState === "running" && a instanceof CSSAnimation).length,
  );
  expect(running).toBe(0);
  await context.close();
});

// Phase 2: project membership, invitations with project access, Google sign-in.
// These run last because they add people to the seeded organization.

test("projects are private to their people; leaving frees work for reassignment", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Priya Shah" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await visit(page, "/northside-youth-collective/projects");
  await page.getByRole("link", { name: "Homework Club" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Homework Club");
  const projectUrl = page.url();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });

  // the lead takes Marcus off the project: his open work there is flagged
  await page.getByRole("button", { name: "Remove Marcus Chen from this program" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("row").filter({ hasText: "marcus@northside.example.org" })).toHaveCount(0);
  const snacks = page.getByRole("row").filter({ hasText: "Restock snack cupboard" });
  await expect(snacks.getByText("Needs assignee")).toBeVisible();

  // and puts him back, then hands the task to him again from the task form
  await page.getByLabel("Person", { exact: true }).selectOption({ label: "Marcus Chen" });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "marcus@northside.example.org" })).toBeVisible();
  await snacks.getByRole("link", { name: "Restock snack cupboard" }).click();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByRole("checkbox", { name: "Marcus Chen" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByText("Needs assignee")).toHaveCount(0);

  // Sofia isn't on Homework Club: it's missing from her list and its page is not found
  const context = await browser.newContext();
  const staff = await context.newPage();
  await staff.goto("/login");
  await staff.getByRole("button", { name: "Sign in as Sofia Alvarez" }).click();
  await expect(staff).toHaveURL(/dashboard$/);
  await visit(staff, "/northside-youth-collective/projects");
  await expect(staff.getByRole("link", { name: "Winter Coat Drive" }).first()).toBeVisible();
  await expect(staff.getByRole("link", { name: "Homework Club" })).toHaveCount(0);
  await staff.goto(projectUrl);
  await expect(staff.getByRole("heading", { name: "Not found" })).toBeVisible();
  await visit(staff, "/northside-youth-collective/tasks?view=list");
  await expect(staff.getByRole("link", { name: "Restock snack cupboard" })).toHaveCount(0);
  await context.close();
});

test("invite from a task: a pending assignee, then join through the invitations page", async ({ page, browser, request }) => {
  const email = `robin-${Date.now()}@example.org`;
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Jordan Ellis" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await visit(page, "/northside-youth-collective/projects");
  await page.getByRole("link", { name: "Homework Club" }).first().click();
  await page.getByRole("link", { name: "Set up a quiet reading corner" }).click();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });

  // the assignee picker leads to the invite form, which grants the project and assigns the task
  await page.getByRole("link", { name: "Invite someone to assign" }).click();
  await expect(page).toHaveURL(/\/settings\?view=members&task=[0-9a-f-]{36}#invite$/);
  const invite = page.locator("#invite");
  await expect(invite.getByText("is assigned Set up a quiet reading corner")).toBeVisible();
  await expect(invite.getByLabel("Homework Club")).toHaveValue("staff");
  await invite.getByLabel("Name").fill("Robin Tester");
  await invite.getByLabel("Email").fill(email);
  await invite.getByRole("button", { name: "Invite" }).click();
  await expect(invite.getByLabel("Invite link")).toHaveValue(/\/invite\/[0-9a-f]{64}$/);
  await expect(invite.getByText(/assigned to them/)).toBeVisible();
  await invite.getByRole("link", { name: "Back to Set up a quiet reading corner" }).click();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByRole("checkbox", { name: "Robin Tester (pending)" })).toBeChecked();

  // the invitation shows its project in settings
  await visit(page, "/northside-youth-collective/settings?view=members");
  await expect(page.getByText(`Robin Tester · ${email}`)).toBeVisible();
  await expect(page.getByText("Joins Homework Club (Staff)").first()).toBeVisible();

  // Robin signs in normally and is shown the invitation before anything else
  const context = await browser.newContext();
  const guest = await context.newPage();
  await signInWithMagicLink(guest, request, email);
  await expect(guest).toHaveURL(/\/invitations$/);
  await expect(guest.getByText("Northside Youth Collective", { exact: true })).toBeVisible();
  await expect(guest.getByText("Program: Homework Club")).toBeVisible();
  await guest.getByRole("button", { name: "Join Northside Youth Collective" }).click();
  await expect(guest).toHaveURL(/\/northside-youth-collective\/dashboard$/);
  // they see only the project they were given, with the task waiting for them
  await visit(guest, "/northside-youth-collective/projects");
  await expect(guest.getByRole("link", { name: "Homework Club" }).first()).toBeVisible();
  await expect(guest.getByRole("link", { name: "Winter Coat Drive" })).toHaveCount(0);
  await visit(guest, "/northside-youth-collective/tasks?view=list&assignee=me");
  await expect(guest.getByRole("link", { name: "Set up a quiet reading corner" })).toBeVisible();
  await context.close();

  // removing them hands their open work to someone on the project
  await visit(page, "/northside-youth-collective/settings?view=members");
  await page.getByRole("button", { name: "Remove Robin Tester" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Hand over open tasks to").selectOption({ label: "Priya Shah" });
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Removed. 1 open task handed over." })).toBeVisible();
  await visit(page, "/northside-youth-collective/tasks?view=list");
  await expect(page.getByRole("row").filter({ hasText: "Set up a quiet reading corner" })).toContainText("Priya Shah");
});

test("Google sign-in hands off to Supabase and comes back to the callback", async ({ page }) => {
  let authorize: URL | undefined;
  // Google isn't configured locally: stop at the hand-off and check what was asked for
  await page.route("**/auth/v1/authorize**", async (route) => {
    authorize = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/plain", body: "stopped at the hand-off" });
  });
  await page.goto("/login?next=/invitations");
  await page.locator("button", { hasText: "Continue with Google" }).click();
  await expect.poll(() => authorize?.searchParams.get("provider")).toBe("google");
  const back = new URL(authorize!.searchParams.get("redirect_to")!);
  expect(back.pathname).toBe("/auth/callback");
  expect(back.searchParams.get("next")).toBe("/invitations");

  // if Google sends the person back with an error, they land on sign-in with a way forward
  await page.unroute("**/auth/v1/authorize**");
  await page.goto("/auth/callback?error=access_denied");
  await expect(page).toHaveURL(/\/login\?error=google/);
  // (Next.js renders its own, empty role=alert route announcer as well)
  await expect(page.getByRole("alert").filter({ hasText: "Google sign-in didn't finish" })).toBeVisible();
});

test("what a higher rank made is read-only for lower ranks, except that its assignee can finish it", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Sofia Alvarez" }).click();
  await expect(page).toHaveURL(/dashboard$/);

  // Marcus (admin) made this one and it's his: Sofia (staff) can read it, not change it
  await visit(page, "/northside-youth-collective/tasks?view=list");
  await expect(page.getByRole("checkbox", { name: /^Done: Book the van for collection days/ })).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("link", { name: "Book the van for collection days" }).click();
  await expect(page.getByText(/An admin made this, so only they or someone ranked admin or above can change it\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByLabel("Title")).toHaveCount(0);

  // Marcus made this one too, but it's assigned to Sofia, so she can mark it done
  await visit(page, "/northside-youth-collective/tasks?view=list");
  await page.getByRole("link", { name: "Recruit sorting-day volunteers" }).click();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByText(/As its assignee, you can still mark it done\./)).toBeVisible();
  const done = page.getByRole("checkbox", { name: "Done: Recruit sorting-day volunteers" });
  await done.click();
  await expect(done).toHaveAttribute("aria-checked", "true");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Done: Recruit sorting-day volunteers" })).toHaveAttribute("aria-checked", "true");
});

test("attendance: roster, check-in, reports, archiving and permanent deletion", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Priya Shah" }).click();
  await expect(page).toHaveURL(/dashboard$/);

  // Priya leads Homework Club, which keeps a roster
  await page.getByRole("link", { name: "Attendance", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Attendance" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Amara Okafor" })).toBeVisible();
  await page.getByLabel("Search by name").fill("Samir");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: "Samir Haddad" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Amara Okafor" })).toHaveCount(0);

  // add someone, then fill in their private details
  await visit(page, "/northside-youth-collective/attendance");
  await page.getByRole("button", { name: "Add participants" }).click();
  await page.getByRole("dialog").getByLabel("Full name, row 1").fill("Noor Ali");
  await page.getByRole("dialog").getByRole("button", { name: "Add participant", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Noor Ali" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Added." })).toBeVisible();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByLabel("Emergency contact").fill("Sara Ali, 416-555-0190");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  // check everyone in at the latest session (today's in Toronto, which may be
  // "Yesterday" in the test browser's UTC clock late in the evening)
  await visit(page, "/northside-youth-collective/attendance?view=take");
  await expect(page.getByRole("heading", { level: 2, name: /^(Today|Yesterday), .* · Homework Club$/ })).toBeVisible();
  await page.getByRole("group", { name: "Leo Tremblay" }).getByText("Late").click();
  await page.getByRole("button", { name: "Mark the rest present" }).click();
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText("Saved 7 marks.")).toBeVisible();

  // reports compare participants and download as CSV
  await visit(page, "/northside-youth-collective/attendance?view=reports");
  await expect(page.getByText("Attendance rate by participant")).toBeVisible();
  await expect(page.getByRole("row", { name: /Amara Okafor .* 100%/ })).toBeVisible();
  const csvHref = await page.getByRole("link", { name: "Download CSV" }).getAttribute("href");
  const csv = await (await page.request.get(csvHref!)).text();
  expect(csv).toContain("Amara Okafor");
  expect(csv.split("\r\n")[0]).toBe("Date,Session,Program,Participant,Mark,Note");

  // several at once (D112): every field on view, rows filled from a pasted list, all saved together
  await visit(page, "/northside-youth-collective/attendance");
  await page.getByRole("button", { name: "Add participants" }).click();
  const add = page.getByRole("dialog");
  await add.getByRole("button", { name: "Paste a list" }).click();
  await add.getByLabel("Paste a list").fill("Rae Kim, rae@example.org, 416-555-0111\nTeo Park\t\t\tMin Park\tMin, 416-555-0122");
  await add.getByRole("button", { name: "Fill the rows" }).click();
  await expect(add.getByLabel("Email, row 1")).toHaveValue("rae@example.org");
  await expect(add.getByLabel("Parent or guardian, row 2")).toHaveValue("Min Park");
  // details without a name are caught on their row, and nothing is added
  await add.getByRole("button", { name: "Add a row" }).click();
  await add.getByLabel("Email, row 3").fill("someone@example.org");
  await add.getByRole("button", { name: "Add 3 participants" }).click();
  await expect(add.getByText("Add a name.")).toBeVisible();
  await add.getByRole("button", { name: "Remove row 3" }).click();
  await add.getByRole("button", { name: "Add 2 participants" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added 2 participants." })).toBeVisible();
  // the dialog closes, so the same people can't be added twice by accident
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Rae Kim" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Teo Park" })).toBeVisible();

  // archiving hides someone from the roster and check-in; restoring brings them back
  await visit(page, "/northside-youth-collective/attendance");
  await page.getByRole("link", { name: "Noor Ali" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText(/hidden from rosters and check-in/)).toBeVisible();
  await visit(page, "/northside-youth-collective/attendance?view=take");
  await expect(page.getByRole("group", { name: "Noor Ali" })).toHaveCount(0);
  await visit(page, "/northside-youth-collective/attendance?show=archived");
  await page.getByRole("button", { name: "Restore Noor Ali" }).click();
  await expect(page.getByRole("button", { name: "Restore Noor Ali" })).toHaveCount(0);
  await visit(page, "/northside-youth-collective/attendance");
  await expect(page.getByRole("link", { name: "Noor Ali" })).toBeVisible();

  // a privacy request: Leo's details go, his marks stay without a name
  await visit(page, "/northside-youth-collective/attendance");
  await page.getByRole("link", { name: "Leo Tremblay" }).click();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Delete permanently" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type Leo Tremblay to confirm").fill("Leo");
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog.getByText("The name doesn't match.")).toBeVisible();
  await dialog.getByLabel("Type Leo Tremblay to confirm").fill("Leo Tremblay");
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Deleted permanently." })).toBeVisible();
  await visit(page, "/northside-youth-collective/attendance?view=reports");
  await expect(page.getByRole("row", { name: /Removed participants/ }).first()).toBeVisible();
  await expect(page.getByText("Leo Tremblay")).toHaveCount(0);

  // project staff never see participants
  const context = await browser.newContext();
  const staff = await context.newPage();
  await staff.goto("/login");
  await staff.getByRole("button", { name: "Sign in as Marcus Chen" }).click();
  await expect(staff).toHaveURL(/dashboard$/);
  await expect(staff.getByRole("link", { name: "Attendance", exact: true })).toHaveCount(0);
  await visit(staff, "/northside-youth-collective/attendance");
  await expect(staff.getByText("No programs keep a roster you can see")).toBeVisible();
  await context.close();
});

test("funds: owners and managers split a fund, see it on its project and the dashboard", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as Priya Shah" }).click();
  await expect(page).toHaveURL(/dashboard$/);
  // Funds sits under Finances in the sidebar (D110)
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByRole("button", { name: /^Finances/ }).click();
  await page.getByRole("link", { name: "Funds", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Funds" })).toBeVisible();
  await expect(page.getByRole("table").getByRole("link", { name: "Fall community grant", exact: true })).toBeVisible();

  // a new fund for a program, split in two
  await page.getByRole("button", { name: "New fund" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Spring bake sale");
  await dialog.getByLabel("Total").fill("2,000");
  await dialog.getByLabel("Linked program (optional)").selectOption({ label: "Teen Mentorship Circle" });
  await dialog.getByRole("button", { name: "Create fund" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Spring bake sale" })).toBeVisible();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await page.getByLabel("What it's for").fill("Ingredients");
  await page.getByLabel("Amount").fill("500");
  await page.getByRole("button", { name: "Allocate" }).click();
  await expect(page.getByText("Allocated to Ingredients.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Ingredients .*\$500\.00 25%/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Unallocated .*\$1,500\.00 75%/ })).toBeVisible();

  // the database won't allocate more than the fund holds
  await page.getByLabel("What it's for").fill("Too much");
  await page.getByLabel("Amount").fill("1600");
  await page.getByRole("button", { name: "Allocate" }).click();
  await expect(page.getByText("That's more than the fund has left to allocate.")).toBeVisible();

  // the program shows its funding, and so does the dashboard
  await visit(page, "/northside-youth-collective/projects");
  await page.getByRole("link", { name: "Teen Mentorship Circle" }).first().click();
  await expect(page.getByRole("heading", { level: 3, name: "Funding" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Spring bake sale" })).toBeVisible();
  await visit(page, "/northside-youth-collective/dashboard");
  await expect(page.getByRole("heading", { name: "Funding" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Spring bake sale: \d+% allocated, open the fund$/ })).toBeVisible();
  // and the change is in the activity log, for owners and managers
  await visit(page, "/northside-youth-collective/activity");
  await expect(page.getByRole("table", { name: "Activity, newest first" }).getByRole("link", { name: "Spring bake sale" }).first()).toBeVisible();

  // an admin sees none of it
  const context = await browser.newContext();
  const admin = await context.newPage();
  await admin.goto("/login");
  await admin.getByRole("button", { name: "Sign in as Marcus Chen" }).click();
  await expect(admin).toHaveURL(/dashboard$/);
  await expect(admin.getByRole("link", { name: "Funds", exact: true })).toHaveCount(0);
  await expect(admin.getByRole("heading", { name: "Funding" })).toHaveCount(0);
  await admin.goto("/northside-youth-collective/funds");
  await expect(admin.getByRole("heading", { name: "Not found" })).toBeVisible();
  await admin.goto("/northside-youth-collective/activity");
  await expect(admin.getByRole("heading", { level: 1, name: "Activity" })).toBeVisible();
  await expect(admin.getByText("Spring bake sale")).toHaveCount(0);
  await context.close();
});
