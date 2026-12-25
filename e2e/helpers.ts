import { type Page, expect } from "@playwright/test";
import { E2E_PASSWORD } from "./global-setup";

export async function signIn(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();
}

export const editor = (page: Page) => page.getByLabel("Note body");
export const saveStatus = (page: Page) => page.getByRole("status");
export const unique = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
