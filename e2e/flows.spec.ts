import { expect, test } from "@playwright/test";
import { editor, saveStatus, signIn, unique } from "./helpers";

type ApiNote = { id: string; body: string; version: number };

// The list endpoint has no bodies, so fetch each Note.
async function notes(page: import("@playwright/test").Page): Promise<ApiNote[]> {
  const list: { id: string }[] = await (await page.request.get("/api/notes")).json();
  return Promise.all(list.map(async ({ id }) => (await page.request.get(`/api/notes/${id}`)).json()));
}

test("flow 1: sign in, write a note, autosave, and save with Ctrl+S / Meta+S", async ({ page }) => {
  await signIn(page);
  const text = unique("autosave-");
  await editor(page).fill(`# ${text}`);
  await expect(saveStatus(page)).toHaveText("Unsaved changes");
  await expect(saveStatus(page)).toHaveText("Saved"); // debounced autosave
  expect((await notes(page)).some((n) => n.body === `# ${text}`)).toBe(true);

  for (const key of ["Control+s", "Meta+s"]) {
    const edited = unique(`${key}-`);
    // Type without waiting for the debounce so the shortcut does the saving.
    await editor(page).fill(`# ${edited}`);
    await editor(page).press(key);
    await expect(saveStatus(page)).toHaveText("Saved");
    await expect.poll(async () => (await notes(page)).some((n) => n.body === `# ${edited}`)).toBe(true);
  }

  await page.reload();
  await expect(page.getByRole("button", { name: /Meta\+s-/ })).toBeVisible();
});

test("flow 2: two tabs edit one note and the stale tab shows the conflict banner", async ({ context, page }) => {
  await signIn(page);
  const first = unique("conflict-");
  await editor(page).fill(`# ${first}`);
  await expect(saveStatus(page)).toHaveText("Saved");

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: new RegExp(first) }).click();
  await expect(editor(other)).toHaveValue(`# ${first}`);
  await editor(other).fill(`# ${first} edited in tab two`);
  await expect(saveStatus(other)).toHaveText("Saved");

  await editor(page).fill(`# ${first} edited in tab one`);
  await expect(page.getByRole("alert")).toContainText("This note changed elsewhere");
  await expect(saveStatus(page)).toHaveText(/Conflict/);
});

test("flow 3: search finds a note and clicking the result opens it", async ({ page }) => {
  await signIn(page);
  const word = unique("zebracrossing");
  await editor(page).fill(`# Searchable\n\nthe ${word} is here`);
  await expect(saveStatus(page)).toHaveText("Saved");

  await page.getByLabel("Search notes").fill(word);
  const hit = page.locator(".search-results button", { hasText: word });
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(editor(page)).toHaveValue(new RegExp(word));
});
