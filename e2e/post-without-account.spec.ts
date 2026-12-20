// Posting an order without an account: the visitor fills in the form, then
// signs up on the 4th step with a 6-digit code read from the local inbox
// (Mailpit). Needs local Supabase (`npx supabase start`).
//
// Every send counts against the per-IP code limit (5 per hour, in-process on
// the dev server) and every verify against the local auth limits, so the
// tests keep the number of codes small and use a fresh address each run.
import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { futureDate } from "./helpers";
import { countMessages, latestCode } from "./mailpit";

const RUN = Date.now();
const NAME = "Test Besucherin";
const PASSWORD = "Sicher-und-lang-2026";

function visitorEmail(tag: string): string {
  return `visitor+${RUN}-${tag}@example.ch`;
}

/** Steps 1–3 as a visitor, then on to the account step ("Konto"). */
async function fillOrderAsVisitor(page: Page, title: string): Promise<void> {
  await page.goto("/de/shoots/new");
  await expect(page).toHaveURL(/\/de\/shoots\/new$/);
  await expect(page.getByText("01 / 04")).toBeVisible();

  await page.getByTestId("shoot-type-portrait").click();
  await page.getByTestId("shoot-next").click();
  await page.getByTestId("shoot-city").fill("Bern");
  await page.getByTestId("shoot-canton").selectOption("BE");
  await page.getByTestId("shoot-date").fill(futureDate());
  await page.getByTestId("shoot-duration").fill("2");
  await page.getByTestId("shoot-next").click();
  await page.getByTestId("shoot-title").fill(title);
  await page.getByTestId("shoot-brief").fill("Ein Auftrag ohne Konto, aus dem Test.");
  await page.getByTestId("shoot-budget-unclear").check();
  // Visitors do not publish here: "Weiter" leads to the account step.
  await expect(page.getByTestId("shoot-submit")).toHaveCount(0);
  await page.getByTestId("shoot-next").click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Konto");
  await expect(page.getByText("04 / 04")).toBeVisible();
}

async function fillAccountDetails(page: Page, email: string): Promise<void> {
  await page.getByTestId("account-name").fill(NAME);
  await page.getByTestId("account-email").fill(email);
  await page.getByTestId("account-accept-terms").check();
}

/** Full-page screenshot in the test's output folder, for the 390px check. */
async function snap(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

test.describe("post a shoot without an account", () => {
  test.setTimeout(120_000);

  test("a wrong code says so and keeps everything; the code can be sent again after the countdown", async ({
    page,
  }) => {
    // The 60 s resend countdown runs on the page's clock.
    await page.clock.install();
    const email = visitorEmail("wrong-code");
    const title = `Ohne Konto ${RUN} A`;
    await fillOrderAsVisitor(page, title);
    await fillAccountDetails(page, email);
    await page.getByTestId("account-send-code").click();

    const code = page.getByTestId("account-code");
    await expect(code).toBeVisible();
    await expect(code).toBeFocused();
    await expect(page.getByText(email)).toBeVisible();
    const resend = page.getByTestId("account-resend");
    await expect(resend).toBeDisabled();
    await expect(resend).toHaveText(/\(\d+ s\)/);

    const first = await latestCode(email);
    await code.fill(first === "000000" ? "111111" : "000000");
    await page.getByTestId("account-verify").click();
    await expect(page.getByTestId("account-message")).toHaveText(
      "Der Code stimmt nicht oder ist abgelaufen. Bitte prüfe ihn oder fordere einen neuen an."
    );
    // Still on the code field, nothing lost: going back to the details and
    // forward again keeps the order and the account step as they were.
    await expect(code).toBeVisible();
    await page.getByTestId("shoot-back").click();
    await expect(page.getByTestId("shoot-title")).toHaveValue(title);
    await page.getByTestId("shoot-next").click();
    await expect(code).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByTestId("account-change-email").click();
    await expect(page.getByTestId("account-name")).toHaveValue(NAME);
    await expect(page.getByTestId("account-email")).toHaveValue(email);
    await expect(page.getByTestId("account-email")).toBeFocused();

    // Same address again during the countdown: no new send, back to the
    // code field with the note that the code already sent still works.
    await page.getByTestId("account-send-code").click();
    await expect(code).toBeVisible();
    await expect(page.getByTestId("account-message")).toHaveText(
      "Bitte warte noch einen Moment, bevor du einen neuen Code anforderst. Der Code, den wir dir geschickt haben, gilt weiterhin."
    );
    expect(await countMessages(email)).toBe(1);

    // After the countdown "Code erneut senden" works and a new code arrives.
    // The page clock skips the countdown; local GoTrue still applies its own
    // send interval (max_frequency = 1s) in real time, so let 1 s pass.
    await expect(resend).toBeDisabled();
    await page.waitForTimeout(1500);
    await page.clock.fastForward(61_000);
    await expect(resend).toBeEnabled();
    await expect(resend).toHaveText("Code erneut senden");
    await resend.click();
    await expect(page.getByTestId("account-message")).toHaveText(
      "Wir haben dir einen neuen Code gesendet. Bitte verwende den neuesten."
    );
    await expect(resend).toBeDisabled();
    const second = await latestCode(email, { count: 2 });

    await code.fill(second);
    await page.getByTestId("account-verify").click();
    // A new address: the account still needs its first password.
    await expect(page.getByTestId("account-password")).toBeVisible({ timeout: 20_000 });
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("a double click sends one code and publishes one shoot", async ({ page }, testInfo) => {
      const email = visitorEmail("double");
      const title = `Ohne Konto ${RUN} B`;
      await fillOrderAsVisitor(page, title);
      await fillAccountDetails(page, email);
      await snap(page, testInfo, "account-details-390");

      await page.getByTestId("account-send-code").dblclick();
      await expect(page.getByTestId("account-code")).toBeVisible();
      const code = await latestCode(email);
      // Give a second send time to arrive, then count.
      await page.waitForTimeout(3000);
      expect(await countMessages(email)).toBe(1);
      await snap(page, testInfo, "account-code-390");

      await page.getByTestId("account-code").fill(code);
      await page.getByTestId("account-verify").click();
      const password = page.getByTestId("account-password");
      await expect(password).toBeVisible({ timeout: 20_000 });
      // The code signed the visitor in, so the page re-renders as signed in
      // (the visitor header with "Anmelden" goes away). The form must survive
      // that: still step 4, still the password, nothing typed lost.
      await expect(page.locator('header a[href$="/de/login"]')).toHaveCount(0, {
        timeout: 20_000,
      });
      await page.waitForTimeout(500);
      await expect(password).toBeVisible();
      await expect(page.getByText("04 / 04")).toBeVisible();
      await snap(page, testInfo, "account-password-390");

      await password.fill(PASSWORD);
      await page.getByTestId("account-publish").dblclick();
      await expect(page).toHaveURL(/\/de\/shoots\/[0-9a-f-]{36}/, { timeout: 30_000 });

      // Signed in as the new client now: exactly one shoot.
      await page.goto("/de/my-shoots");
      const list = page.getByTestId("my-shoots-list");
      await expect(list).toBeVisible();
      await expect(list.locator('[data-testid^="my-shoot-"]')).toHaveCount(1);
      await expect(list).toContainText(title);
    });
  });
});
