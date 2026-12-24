import { test, expect } from "@playwright/test";
import { SEED, login } from "./helpers";

test.describe("account settings", () => {
  test.setTimeout(90_000);

  test("the password opens in place and an e-mail switch saves", async ({ page }) => {
    await login(page, SEED.client.email, SEED.client.password);
    await page.goto("/de/profile");

    await page.getByTestId("password-edit").click();
    // It asks for the current password first.
    await expect(page.getByLabel("Aktuelles Passwort")).toBeFocused({ timeout: 20_000 });
    await page.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page.getByTestId("password-edit")).toBeFocused();

    // Turn an e-mail switch over; it persists (server action). And back again.
    const mails = page.getByTestId("mail-notifyBids");
    const before = (await mails.getAttribute("aria-checked"))!;
    const after = before === "true" ? "false" : "true";
    await mails.click();
    await expect(page.getByRole("status").getByText("Gespeichert.").first()).toBeVisible({
      timeout: 20_000,
    });
    await page.reload();
    await expect(mails).toHaveAttribute("aria-checked", after);
    // A click on the bare HTML, before React takes over, is lost: try again.
    await expect(async () => {
      await mails.click();
      await expect(mails).toHaveAttribute("aria-checked", before, { timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole("status").getByText("Gespeichert.").first()).toBeVisible({
      timeout: 20_000,
    });
  });

  test("a photographer changes their price where it stands", async ({ page }) => {
    await login(page, SEED.photographer.email, SEED.photographer.password);
    await page.goto("/de/profile");

    const row = page.locator('[id="profile.pro-rate"]');
    const field = page.getByTestId("pro-details-rate");
    await page.getByTestId("pro-details-price").click();
    const before = await field.inputValue();
    for (const rate of ["165", before]) {
      if (!(await field.isVisible())) await page.getByTestId("pro-details-price").click();
      await field.fill(rate);
      await page.getByTestId("pro-details-save").click();
      await expect(row).toContainText(`ab CHF ${rate} pro Stunde`, { timeout: 20_000 });
    }
  });

  // revFADP Art. 25: the export must contain everything we hold about the
  // user. Since 20261013120000 the verification note is no longer selectable
  // through the API, so the export reads it via my_verification_note(); a
  // plain select("*") would have dropped the photographer's details silently.
  test("a photographer's data export includes their details and verification note", async ({
    page,
  }) => {
    await login(page, SEED.photographer.email, SEED.photographer.password);
    await page.goto("/de/profile");

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 30_000 }),
      page.getByRole("button", { name: "Meine Daten herunterladen" }).click(),
    ]);
    const exported = JSON.parse(
      await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8"))
    );

    expect(exported.export_complete).toBe(true);
    expect(exported.photographer_details).toMatchObject({
      verification_note: "Website: markostudio.ch · Handelsregister CHE-123.456.789",
    });
    expect(exported.photographer_details.specialties.length).toBeGreaterThan(0);
  });
});
