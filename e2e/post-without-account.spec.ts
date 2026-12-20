// Posting an order without an account: the visitor fills in the form, then
// signs up on the 4th step with a 6-digit code read from the local inbox
// (Mailpit). Needs local Supabase (`npx supabase start`).
//
// Every send counts against the per-IP code limit (5 per hour, in-process on
// the dev server) and every verify against the local auth limits, so the
// tests keep the number of codes small and use a fresh address each run.
// Each test also sends from its own client IP (x-forwarded-for, which the
// send action reads), so the per-IP limit is never shared between tests.
import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { futureDate } from "./helpers";
import { countMessages, latestCode } from "./mailpit";

const RUN = Date.now();
const NAME = "Test Besucherin";
const PASSWORD = "Sicher-und-lang-2026";
const ANON_DRAFT_KEY = "rintakez:shoot-draft:anon";
const RESEND_LIMIT =
  "Bitte warte noch einen Moment, bevor du einen neuen Code anforderst. Der Code, den wir dir geschickt haben, gilt weiterhin.";

function visitorEmail(tag: string): string {
  return `visitor+${RUN}-${tag}@example.ch`;
}

/** This test's own client IP: 10.7.<n>.<run>. */
async function ownIp(page: Page, n: number): Promise<void> {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.7.${n}.${(RUN % 250) + 1}` });
}

/** A small JPEG made in the page, like a photo picked on the phone. */
async function referencePhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 600;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#b85c38";
    ctx.fillRect(0, 0, 800, 600);
    ctx.fillStyle = "#f4efe6";
    ctx.fillRect(100, 100, 300, 200);
    const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  });
  return Buffer.from(base64, "base64");
}

/**
 * Draft photos in the page's IndexedDB, per draft key. Never creates the
 * database (that would leave it without its store for the app).
 */
async function storedPhotos(page: Page): Promise<Record<string, number>> {
  return page.evaluate(
    () =>
      new Promise<Record<string, number>>((resolve) => {
        const open = indexedDB.open("rintakez-shoot-draft");
        open.onupgradeneeded = () => open.transaction?.abort();
        open.onerror = () => resolve({});
        open.onsuccess = () => {
          const db = open.result;
          const out: Record<string, number> = {};
          const tx = db.transaction("photos");
          const cursor = tx.objectStore("photos").openCursor();
          cursor.onsuccess = () => {
            const c = cursor.result;
            if (!c) return;
            out[String(c.key)] = Array.isArray(c.value) ? c.value.length : 0;
            c.continue();
          };
          tx.oncomplete = () => {
            db.close();
            resolve(out);
          };
        };
      })
  );
}

/** Draft keys in localStorage. */
async function draftKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith("rintakez:shoot-draft:"))
  );
}

/** Steps 1–3 as a visitor, then on to the account step ("Konto"). */
async function fillOrderAsVisitor(
  page: Page,
  title: string,
  { photo = false }: { photo?: boolean } = {}
): Promise<void> {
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
  if (photo) {
    await page.getByTestId("shoot-references-input").setInputFiles({
      name: "IMG_0001.jpg",
      mimeType: "image/jpeg",
      buffer: await referencePhoto(page),
    });
    await expect(page.getByTestId("shoot-ref-image")).toHaveCount(1);
  }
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
    await ownIp(page, 1);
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
    await expect(page.getByTestId("account-message")).toHaveText(RESEND_LIMIT);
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
      await ownIp(page, 2);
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

    // Phones often reload the tab after the switch to the mail app. The order,
    // its reference photo and the code already sent must all survive that.
    test("a reload on the code field keeps the order, the photo and the code", async ({
      page,
    }, testInfo) => {
      await ownIp(page, 3);
      const email = visitorEmail("reload-code");
      const title = `Ohne Konto ${RUN} C`;
      await fillOrderAsVisitor(page, title, { photo: true });
      await fillAccountDetails(page, email);
      await page.getByTestId("account-send-code").click();
      const code = page.getByTestId("account-code");
      await expect(code).toBeVisible();
      const sent = await latestCode(email);

      // Saved: the order with its photo count and the time the code was sent,
      // the photo itself in IndexedDB.
      await expect
        .poll(() =>
          page.evaluate(
            (key) => JSON.parse(localStorage.getItem(key) ?? "{}").account?.codeSentAt ?? null,
            ANON_DRAFT_KEY
          )
        )
        .not.toBeNull();
      await expect.poll(() => storedPhotos(page)).toEqual({ [ANON_DRAFT_KEY]: 1 });

      // Some time in the mail app, then the tab reloads.
      await page.waitForTimeout(2500);
      await page.reload();

      // Back on the code field, for the same address, and the countdown goes
      // on from where it was (it does not start over at 60 s).
      await expect(code).toBeVisible();
      await expect(page.getByText("04 / 04")).toBeVisible();
      await expect(page.getByText(email)).toBeVisible();
      const resend = page.getByTestId("account-resend");
      await expect(resend).toBeDisabled();
      await expect(resend).toHaveText(/\((5\d|[1-4]\d|\d) s\)/);
      await snap(page, testInfo, "reload-code-390");

      // Asking again for the same address within the minute says the code
      // already sent still works (not "too many codes"), and sends nothing.
      await page.getByTestId("account-change-email").click();
      await expect(page.getByTestId("account-name")).toHaveValue(NAME);
      await expect(page.getByTestId("account-email")).toHaveValue(email);
      await page.getByTestId("account-send-code").click();
      await expect(code).toBeVisible();
      await expect(page.getByTestId("account-message")).toHaveText(RESEND_LIMIT);
      expect(await countMessages(email)).toBe(1);

      // The order and its photo are still there.
      await page.getByTestId("shoot-back").click();
      await expect(page.getByTestId("shoot-title")).toHaveValue(title);
      await expect(page.getByTestId("shoot-ref-image")).toHaveCount(1);
      await snap(page, testInfo, "reload-photo-390");
      await page.getByTestId("shoot-next").click();

      await code.fill(sent);
      await page.getByTestId("account-verify").click();
      const password = page.getByTestId("account-password");
      await expect(password).toBeVisible({ timeout: 20_000 });
      await password.fill(PASSWORD);
      await page.getByTestId("account-publish").click();
      await expect(page).toHaveURL(/\/de\/shoots\/[0-9a-f-]{36}/, { timeout: 30_000 });

      // The shoot has the one photo, and the draft is gone with its photos.
      await expect(page.getByTestId("ref-upload-warning")).toHaveCount(0);
      await expect(page.locator('img[src*="shoot-refs"]')).toHaveCount(1);
      await expect.poll(() => draftKeys(page)).toEqual([]);
      await expect.poll(() => storedPhotos(page)).toEqual({});
    });
  });

  // Without IndexedDB (or when the browser dropped it) the draft still knows
  // there were photos, and asks for them again instead of losing them quietly.
  test("photos that could not be kept: the restored draft asks to add them again", async ({
    page,
  }) => {
    await fillOrderAsVisitor(page, `Ohne Konto ${RUN} E`, { photo: true });
    await expect
      .poll(() =>
        page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").photoCount, ANON_DRAFT_KEY)
      )
      .toBe(1);
    await expect.poll(() => storedPhotos(page)).toEqual({ [ANON_DRAFT_KEY]: 1 });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const del = indexedDB.deleteDatabase("rintakez-shoot-draft");
          del.onsuccess = del.onerror = () => resolve();
        })
    );

    await page.reload();
    await expect(page.getByTestId("shoot-photos-lost")).toHaveText(
      "Bitte füge deine Referenzfotos erneut hinzu."
    );
    await page.getByTestId("shoot-back").click();
    await expect(page.getByTestId("shoot-title")).toHaveValue(`Ohne Konto ${RUN} E`);
    await expect(page.getByTestId("shoot-ref-image")).toHaveCount(0);

    // "Entwurf verwerfen" clears it all.
    await page.getByTestId("shoot-draft-discard").click();
    await expect(page.getByText("01 / 04")).toBeVisible();
    await expect.poll(() => draftKeys(page)).toEqual([]);
  });

  // Spec: "a reload after verify still lands on the password step". The code
  // signed the visitor in, so the order now lives under the new account.
  test("a reload on the password step keeps the order, and publishing works", async ({
    page,
  }) => {
    await ownIp(page, 4);
    const email = visitorEmail("reload-password");
    const title = `Ohne Konto ${RUN} D`;
    await fillOrderAsVisitor(page, title);
    await fillAccountDetails(page, email);
    await page.getByTestId("account-send-code").click();
    await expect(page.getByTestId("account-code")).toBeVisible();
    await page.getByTestId("account-code").fill(await latestCode(email));
    await page.getByTestId("account-verify").click();
    const password = page.getByTestId("account-password");
    await expect(password).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('header a[href$="/de/login"]')).toHaveCount(0, {
      timeout: 20_000,
    });

    // The draft moved from the visitor's key to the account's.
    await expect
      .poll(() => draftKeys(page))
      .toEqual([expect.stringMatching(/^rintakez:shoot-draft:[0-9a-f-]{36}$/)]);

    await page.reload();
    await expect(password).toBeVisible();
    await expect(page.getByText("04 / 04")).toBeVisible();
    await expect(page.getByTestId("shoot-draft-discard")).toBeVisible();

    // Nothing of the order is lost.
    await page.getByTestId("shoot-back").click();
    await expect(page.getByTestId("shoot-title")).toHaveValue(title);
    await expect(page.getByTestId("shoot-brief")).toHaveValue(
      "Ein Auftrag ohne Konto, aus dem Test."
    );
    await expect(page.getByTestId("shoot-budget-unclear")).toBeChecked();
    await page.getByTestId("shoot-next").click();

    await password.fill(PASSWORD);
    await page.getByTestId("account-publish").click();
    await expect(page).toHaveURL(/\/de\/shoots\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await expect(page.getByText(title).first()).toBeVisible();
    await expect.poll(() => draftKeys(page)).toEqual([]);
  });
});
