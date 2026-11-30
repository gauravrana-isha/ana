import { PrismaClient } from "@prisma/client";
import { test, expect } from "./fixtures";

/* Removing someone: only once they're paused, asked first, and everything of theirs goes. */

const ID = "e2eremoveme0000000000000";

test("a paused person can be removed for good, an active one can't", async ({ page }) => {
  const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL } } });
  try {
    await db.user.deleteMany({ where: { id: ID } });
    await db.user.create({ data: { id: ID, name: "Remove Me", email: "remove-me@example.test", status: "APPROVED", onboardedAt: new Date(), accounts: { create: { type: "oidc", provider: "google", providerAccountId: "e2e-remove-me" } }, practices: { create: { name: "Walk", iconName: "walk", tier: "CUSTOM", order: 0, fields: [] } } } });

    // Active: no Remove, and the API refuses.
    expect((await page.request.delete(`/api/admin/users/${ID}`)).status()).toBe(400);
    await page.goto("/admin");
    await page.getByRole("radio", { name: /^All/ }).click();
    const card = page.locator("article", { hasText: "Remove Me" });
    await card.getByRole("button", { name: "Show details" }).click();
    await expect(card.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);

    // Paused: Remove, asked once, and they're gone with what was theirs.
    await card.getByRole("button", { name: "Pause" }).click();
    await page.getByRole("button", { name: "Pause" }).last().click();
    await expect(card.getByRole("button", { name: "Make admin" })).toHaveCount(0);
    await card.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Remove Remove Me for good?")).toBeVisible();
    await page.getByRole("button", { name: "Remove", exact: true }).last().click();
    await expect(page.locator("article", { hasText: "Remove Me" })).toHaveCount(0);
    expect(await db.user.count({ where: { id: ID } })).toBe(0);
    expect(await db.practice.count({ where: { userId: ID } })).toBe(0);
  } finally {
    await db.user.deleteMany({ where: { id: ID } });
    await db.$disconnect();
  }
});
