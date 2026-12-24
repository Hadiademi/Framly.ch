// Posting an order without an account: the visitor fills in the form, then
// signs up on the 4th step with a 6-digit code read from the local inbox
// (Mailpit). Needs local Supabase (`npx supabase start`).
//
// Every send counts against the per-IP code limit (5 per hour, in-process on
// the dev server) and every verify against the local auth limits, so the
// tests keep the number of codes small and use a fresh address each run.
// Each test also sends from its own client IP (x-forwarded-for, which the
// send action reads), so the per-IP limit is never shared between tests.
//
// Also needs the local test accounts (`node scripts/seed-test-accounts.mjs`,
// gone after a db:reset): klient@test.ch and fotograf@test.ch, password
// test1234. The admin is seed.sql's admin@framly.ch. The service role key
// (env or .env.local) gives the admin test its funnel baseline and lets the
// spec delete the orders and visitor accounts it created afterwards.
import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { SEED, fillWhereAndWhen, login, openPublishedShoot } from "./helpers";
import { countMessages, latestCode, messageIds } from "./mailpit";
import { serviceRoleClient } from "./service-role";

const RUN = Date.now();
const NAME = "Test Besucherin";
const CORRECTED_NAME = "Test Besucherin Neu";
const PASSWORD = "Sicher-und-lang-2026";
const ANON_DRAFT_KEY = "rintakez:shoot-draft:anon";
const RESEND_LIMIT =
  "Bitte warte noch einen Moment, bevor du einen neuen Code anforderst. Der Code, den wir dir geschickt haben, gilt weiterhin.";
const TEST_CLIENT = { email: "klient@test.ch", password: "test1234" };
const TEST_PHOTOGRAPHER = { email: "fotograf@test.ch", password: "test1234" };
const MISSING_TEST_ACCOUNTS = "run `node scripts/seed-test-accounts.mjs` (gone after db:reset)";
/** The generated title for a portrait in Bern (title left empty). */
const AUTO_TITLE = "Porträt in Bern";
const DAY = 86_400_000;

type Counts = { visitors: number; clients: number };

/** "Auftrag veröffentlicht" in the admin funnel since `days` ago, read directly. */
async function publishedInFunnel(days: number): Promise<Counts | null> {
  const db = serviceRoleClient();
  if (!db) return null;
  const { data, error } = await db.rpc("admin_shoot_form_funnel", {
    p_since: new Date(Date.now() - days * DAY).toISOString(),
  });
  if (error) throw error;
  const row = data.find((r) => r.event === "published");
  return { visitors: row?.visitors ?? 0, clients: row?.clients ?? 0 };
}

/** The auth user id of an address (service role), or null. */
async function userIdOf(email: string): Promise<string | null> {
  const db = serviceRoleClient();
  if (!db) return null;
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user) return user.id;
    if (data.users.length < 200) return null;
  }
}

/**
 * Removes what this run created (R13): its orders, their reference photos,
 * and its visitor accounts (visitor+<run>-…@example.ch). Orders the test
 * client published carry the run number in their title. The test and seed
 * accounts themselves are never touched. Leftover orders pushed the seeded
 * ones off the first page of /shoots and broke other specs.
 */
async function cleanUpRun(): Promise<void> {
  const db = serviceRoleClient();
  if (!db) {
    console.warn("post-without-account: no service role key, nothing cleaned up");
    return;
  }
  const prefix = `visitor+${RUN}-`;
  const users: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email?.startsWith(prefix) && u.email.endsWith("@example.ch")) users.push(u.id);
    }
    if (data.users.length < 200) break;
  }

  const ofUsers = users.length
    ? ((await db.from("shoots").select("id").in("client_id", users)).data ?? [])
    : [];
  const ofRun = (await db.from("shoots").select("id").like("title", `%${RUN}%`)).data ?? [];
  const shootIds = [...new Set([...ofUsers, ...ofRun].map((s) => s.id))];
  if (shootIds.length > 0) {
    const { data: images } = await db
      .from("shoot_images")
      .select("storage_path")
      .in("shoot_id", shootIds);
    const paths = (images ?? []).map((i) => i.storage_path);
    if (paths.length > 0) await db.storage.from("shoot-refs").remove(paths);
    const { error } = await db.from("shoots").delete().in("id", shootIds);
    if (error) throw error;
  }
  for (const id of users) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}

/**
 * Orders this run published, by who started the visit: a visitor (signed up
 * with the code on the way) or a client signed in from the start. The admin
 * test checks the funnel grew by exactly these.
 */
const publishedThisRun = { visitors: 0, clients: 0 };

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

/**
 * Steps 1–3 as a visitor, then on to the account step ("Fast geschafft."). An empty
 * `title` leaves the field empty (the server generates one). With
 * `navigate: false` the page is already on the form.
 */
async function fillOrderAsVisitor(
  page: Page,
  title: string,
  { photo = false, navigate = true }: { photo?: boolean; navigate?: boolean } = {}
): Promise<void> {
  if (navigate) await page.goto("/de/shoots/new");
  await expect(page).toHaveURL(/\/de\/shoots\/new(\?|$)/);
  await expect(page.getByText("1 von 4")).toBeVisible();

  await page.getByTestId("shoot-type-portrait").click();
  await page.getByTestId("shoot-next").click();
  await expect(page.getByText("2 von 4")).toBeVisible();
  await fillWhereAndWhen(page, "Bern");
  await page.getByTestId("shoot-next").click();
  await page.getByTestId("shoot-duration").fill("2");
  await expect(page.getByText("3 von 4")).toBeVisible();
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

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fast geschafft.");
  await expect(page.getByText("4 von 4")).toBeVisible();
}

async function fillAccountDetails(page: Page, email: string): Promise<void> {
  await page.getByTestId("account-name").fill(NAME);
  await page.getByTestId("account-email").fill(email);
  await page.getByTestId("account-accept-terms").check();
}

/**
 * Sends the code to `email` and enters it. For a fixed address the codes of
 * earlier runs are still in Mailpit; only the one sent now counts.
 */
async function sendAndEnterCode(page: Page, email: string): Promise<void> {
  const before = await messageIds(email);
  await page.getByTestId("account-send-code").click();
  await expect(page.getByTestId("account-code")).toBeVisible();
  await page.getByTestId("account-code").fill(await latestCode(email, { ignore: before }));
}

/**
 * Runs `act` (the click that publishes) and waits for the new shoot's page
 * with ?published=1 ("Online."), then goes on to the shoot itself. Returns the shoot id.
 */
async function publishedShoot(page: Page, act: () => Promise<void>): Promise<string> {
  const landed = page.waitForURL(/\/de\/shoots\/[0-9a-f-]{36}\?published=1$/, {
    timeout: 30_000,
  });
  await act();
  await landed;
  const id = page.url().match(/\/shoots\/([0-9a-f-]{36})/)![1];
  await openPublishedShoot(page);
  return id;
}

/** The shoot's card on the public list, with the newest on page 1. */
async function browseCard(page: Page, id: string) {
  await page.goto("/de/shoots?near=Thun&sort=new");
  const card = page.getByTestId("browse-list").locator(`a[href$="/shoots/${id}"]`);
  await expect(card).toBeVisible();
  return card;
}

/** Full-page screenshot in the test's output folder, for the 390px check. */
async function snap(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

test.describe("post a shoot without an account", () => {
  test.setTimeout(120_000);

  // The funnel before this run's orders (null without a service role key).
  const funnelBefore: { days7: Counts | null; days30: Counts | null } = {
    days7: null,
    days30: null,
  };
  test.beforeAll(async () => {
    funnelBefore.days7 = await publishedInFunnel(7);
    funnelBefore.days30 = await publishedInFunnel(30);
  });
  test.afterAll(async () => {
    await cleanUpRun();
  });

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
    // The link in the email uses up the same code, so the message says so.
    await expect(page.getByTestId("account-message")).toHaveText(
      "Der Code stimmt nicht oder ist abgelaufen. Falls du den Link in der E-Mail geöffnet hast, ist dieser Code schon verbraucht: Bitte fordere einen neuen an."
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

    // Same address again during the countdown, with the name corrected: no
    // new send, back to the code field with the note that the code already
    // sent still works. The corrected name goes with the first password.
    await page.getByTestId("account-name").fill(CORRECTED_NAME);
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
    const password = page.getByTestId("account-password");
    await expect(password).toBeVisible({ timeout: 20_000 });
    await password.fill(PASSWORD);
    await publishedShoot(page, () => page.getByTestId("account-publish").click());
    publishedThisRun.visitors++;

    // The account carries the name as corrected, not the one first sent.
    const db = serviceRoleClient();
    expect(db, "needs SUPABASE_SERVICE_ROLE_KEY (env or .env.local)").not.toBeNull();
    const id = await userIdOf(email);
    const { data: profile } = await db!.from("profiles").select("display_name").eq("id", id!).single();
    expect(profile?.display_name).toBe(CORRECTED_NAME);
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
      await expect(page.getByText("4 von 4")).toBeVisible();
      await snap(page, testInfo, "account-password-390");

      await password.fill(PASSWORD);
      await page.getByTestId("account-publish").dblclick();
      await expect(page).toHaveURL(/\/de\/shoots\/[0-9a-f-]{36}/, { timeout: 30_000 });
      publishedThisRun.visitors++;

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
      await expect(page.getByText("4 von 4")).toBeVisible();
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
      // Signed in: the order and its photo moved to the account's key.
      const userKey = `rintakez:shoot-draft:${await userIdOf(email)}`;
      await expect.poll(() => draftKeys(page)).toEqual([userKey]);
      await expect.poll(() => storedPhotos(page)).toEqual({ [userKey]: 1 });
      await password.fill(PASSWORD);
      await publishedShoot(page, () => page.getByTestId("account-publish").click());
      publishedThisRun.visitors++;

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
    await ownIp(page, 12);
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
    await expect(page.getByText("1 von 4")).toBeVisible();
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
    await expect(page.getByText("4 von 4")).toBeVisible();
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
    publishedThisRun.visitors++;
    await expect(page.getByText(title).first()).toBeVisible();
    await expect.poll(() => draftKeys(page)).toEqual([]);
  });

  // The code email also carries a link with the same one-time token (the
  // production confirmation template links to /auth/confirm). Tapped on the
  // phone it opens a new tab of the same browser: that tab lands on the
  // order (password step), and the first tab, still on the code field, moves
  // on too when it is shown again, instead of waiting for a used-up code.
  test("the link in the code email, opened in another tab, moves the form on", async ({
    page,
    context,
  }) => {
    await ownIp(page, 13);
    const email = visitorEmail("link-tab");
    const title = `Ohne Konto ${RUN} G`;
    await fillOrderAsVisitor(page, title, { photo: true });
    await fillAccountDetails(page, email);
    await page.getByTestId("account-send-code").click();
    await expect(page.getByTestId("account-code")).toBeVisible();
    await latestCode(email);

    // The local templates have no such link, so the admin API makes the
    // same kind of token (it also replaces the emailed one, as a tap does).
    const db = serviceRoleClient();
    expect(db, "needs SUPABASE_SERVICE_ROLE_KEY (env or .env.local)").not.toBeNull();
    const { data: link, error } = await db!.auth.admin.generateLink({ type: "magiclink", email });
    expect(error).toBeNull();
    const tokenHash = link.properties?.hashed_token;
    expect(tokenHash).toBeTruthy();
    const tab = await context.newPage();
    await tab.goto(
      `/auth/confirm?token_hash=${tokenHash}&type=magiclink&next=${encodeURIComponent("/de/shoots/new")}`
    );
    await expect(tab).toHaveURL(/\/de\/shoots\/new/);
    await expect(tab.getByTestId("account-password")).toBeVisible({ timeout: 20_000 });
    // That tab took the order over, photo included, under the account's key.
    const userKey = `rintakez:shoot-draft:${await userIdOf(email)}`;
    await expect.poll(() => storedPhotos(tab)).toEqual({ [userKey]: 1 });
    await tab.close();

    // Back in the first tab: it notices the session and shows the password
    // step; the photo stays with the order under the account's key.
    await page.bringToFront();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const password = page.getByTestId("account-password");
    await expect(password).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("4 von 4")).toBeVisible();
    await expect.poll(() => storedPhotos(page)).toEqual({ [userKey]: 1 });

    await password.fill(PASSWORD);
    await publishedShoot(page, () => page.getByTestId("account-publish").click());
    publishedThisRun.visitors++;
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.locator('img[src*="shoot-refs"]')).toHaveCount(1);
  });

  // The whole way with a new address: four steps, the code, the first
  // password, publish. The title was left empty, so the server named it.
  test("a new email posts the order: code, password, published; the title is generated", async ({
    page,
  }) => {
    await ownIp(page, 5);
    const email = visitorEmail("new");
    await fillOrderAsVisitor(page, "");
    await fillAccountDetails(page, email);
    await page.getByTestId("account-send-code").click();
    await expect(page.getByTestId("account-code")).toBeVisible();
    await page.getByTestId("account-code").fill(await latestCode(email));
    await page.getByTestId("account-verify").click();

    const password = page.getByTestId("account-password");
    await expect(password).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("4 von 4")).toBeVisible();
    await password.fill(PASSWORD);
    const id = await publishedShoot(page, () => page.getByTestId("account-publish").click());
    publishedThisRun.visitors++;
    await expect(page.getByRole("heading", { level: 1, name: AUTO_TITLE })).toBeVisible();

    // The new account is a client: "Meine Aufträge" is client-only (others
    // are sent to /home) and lists this one shoot under the generated title.
    await page.goto("/de/my-shoots");
    await expect(page).toHaveURL(/\/de\/my-shoots$/);
    const list = page.getByTestId("my-shoots-list");
    await expect(list.locator('[data-testid^="my-shoot-"]')).toHaveCount(1);
    await expect(list.getByTestId(`my-shoot-${id}`)).toContainText(AUTO_TITLE);

    // The card on the public list shows the generated title too.
    const card = await browseCard(page, id);
    await expect(card).toContainText(AUTO_TITLE);
  });

  // An address that already has a client account: the code signs it in and
  // the order is published at once. A password step would stop the flow
  // before publishing, so landing on the shoot proves there was none.
  test("an existing client's email publishes right after the code, without a password step", async ({
    page,
  }) => {
    await ownIp(page, 6);
    const title = `Bestehende Kundin ${RUN}`;
    await fillOrderAsVisitor(page, title);
    await fillAccountDetails(page, TEST_CLIENT.email);
    await sendAndEnterCode(page, TEST_CLIENT.email);

    const id = await publishedShoot(page, async () => {
      await page.getByTestId("account-verify").click();
      // Whatever comes next must be the published page, not a password.
      const password = page.getByTestId("account-password");
      await expect(page.getByRole("heading", { name: /^Online\./ }).or(password)).toBeVisible({ timeout: 30_000 });
      await expect(
        password,
        `${TEST_CLIENT.email} must be an existing client: ${MISSING_TEST_ACCOUNTS}`
      ).toHaveCount(0);
    });
    // Started as a visitor (the code signed the client in on the way).
    publishedThisRun.visitors++;
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

    // Signed in as that client: the shoot is among theirs.
    await page.goto("/de/my-shoots");
    await expect(page.getByTestId(`my-shoot-${id}`)).toContainText(title);
  });

  // A photographer's address: the code signs them in, but only clients post.
  // They get the message, and no shoot exists.
  test("a photographer's email gets the photographer message and no shoot is created", async ({
    page,
  }) => {
    await ownIp(page, 7);
    const title = `Fotograf Versuch ${RUN}`;
    await fillOrderAsVisitor(page, title);
    await fillAccountDetails(page, TEST_PHOTOGRAPHER.email);
    await sendAndEnterCode(page, TEST_PHOTOGRAPHER.email);
    await page.getByTestId("account-verify").click();

    const message = page.getByTestId("photographer-cannot-post");
    await expect(message, `${TEST_PHOTOGRAPHER.email}: ${MISSING_TEST_ACCOUNTS}`).toBeVisible({
      timeout: 20_000,
    });
    await expect(message).toContainText("Du bist als Fotograf:in angemeldet");
    await expect(message).toContainText(
      "Aufträge erstellen nur Kund:innen. Mit deinem Fotografen-Konto kannst du Aufträge ansehen und Angebote senden."
    );
    await expect(page.getByTestId("account-password")).toHaveCount(0);
    await expect(page.getByTestId("account-publish")).toHaveCount(0);
    await expect(page.getByTestId("shoot-submit")).toHaveCount(0);
    // A stray publish would have navigated by now.
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/\/de\/shoots\/new$/);

    // No shoot with this title on the list of open shoots.
    await page.goto(`/de/shoots?q=${encodeURIComponent(title)}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("browse-list")).toHaveCount(0);
  });

  // "Noch unklar" sends no budget; wherever the budget shows it reads
  // "Budget offen" (here a signed-in client, so no code is needed).
  test("\"Noch unklar\" shows \"Budget offen\" on the shoot page and on the list", async ({
    page,
  }) => {
    await ownIp(page, 8);
    await login(page, TEST_CLIENT.email, TEST_CLIENT.password);
    await page.goto("/de/shoots/new");
    const discard = page.getByTestId("shoot-draft-discard");
    if (await discard.isVisible().catch(() => false)) await discard.click();

    // Signed in: three steps, no account step.
    await expect(page.getByText("1 von 3")).toBeVisible();
    await page.getByTestId("shoot-type-event").click();
    await page.getByTestId("shoot-next").click();
    await fillWhereAndWhen(page, "Thun");
    await page.getByTestId("shoot-next").click();
    await page.getByTestId("shoot-duration").fill("3");
    const title = `Budget offen Test ${RUN}`;
    await page.getByTestId("shoot-title").fill(title);
    await page.getByTestId("shoot-brief").fill("Das Budget ist noch nicht klar.");
    await page.getByTestId("shoot-budget-unclear").check();
    await expect(page.getByTestId("shoot-budget-min")).toHaveCount(0);
    await expect(page.getByTestId("shoot-budget-max")).toHaveCount(0);

    const id = await publishedShoot(page, () => page.getByTestId("shoot-submit").click());
    publishedThisRun.clients++;
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Budget offen").first()).toBeVisible();

    const card = await browseCard(page, id);
    await expect(card).toContainText(title);
    await expect(card).toContainText("Budget offen");
  });

  test("a signed-in photographer opening the form gets the photographer message", async ({
    page,
  }) => {
    await ownIp(page, 9);
    await login(page, TEST_PHOTOGRAPHER.email, TEST_PHOTOGRAPHER.password);
    await page.goto("/de/shoots/new");

    // The message, not a silent redirect, and no form.
    await expect(page).toHaveURL(/\/de\/shoots\/new$/);
    const message = page.getByTestId("photographer-cannot-post");
    await expect(message.getByRole("heading", { level: 1 })).toHaveText(
      "Du bist als Fotograf:in angemeldet"
    );
    await expect(page.getByTestId("shoot-type-portrait")).toHaveCount(0);
    await message.getByRole("link").click();
    await expect(page).toHaveURL(/\/de\/shoots$/);
  });

  // The visitor came from the landing page (client-side navigation), so Back
  // and Forward go through the browser history and the router's cache. After
  // the code the page belongs to the new account; coming back to it must
  // still show the order, not an empty visitor form.
  test("Back and Forward after the code keep the order", async ({ page }) => {
    await ownIp(page, 11);
    const email = visitorEmail("back-forward");
    const title = `Ohne Konto ${RUN} F`;
    await page.goto("/de");
    // Set on the landing page; it survives only in-app navigations.
    await page.evaluate(() => ((window as unknown as { inApp: boolean }).inApp = true));
    const inApp = () =>
      page.evaluate(() => (window as unknown as { inApp?: boolean }).inApp === true);
    await page.locator('#main a[href^="/de/shoots/new"]').first().click();
    await fillOrderAsVisitor(page, title, { navigate: false });
    expect(await inApp()).toBe(true);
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

    // Step by step out of the form, then to the page before it.
    await page.goBack();
    await expect(page.getByTestId("shoot-title")).toHaveValue(title);
    await page.goBack();
    await expect(page.getByTestId("shoot-place")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("shoot-type-portrait")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/de$/);
    await expect(page.locator('#main a[href^="/de/shoots/new"]').first()).toBeVisible();
    await page.goForward();
    // From the landing page, the address carries the chosen place.
    await expect(page).toHaveURL(/\/de\/shoots\/new\?ort=/);
    // Both ways stayed in the app (no page load), so this went through the
    // router's cache, not a reload (that case has its own test above).
    expect(await inApp()).toBe(true);

    // Back on the password step of the order, nothing typed lost.
    await expect(password).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("4 von 4")).toBeVisible();
    await page.getByTestId("shoot-back").click();
    await expect(page.getByTestId("shoot-title")).toHaveValue(title);
    await expect(page.getByTestId("shoot-brief")).toHaveValue(
      "Ein Auftrag ohne Konto, aus dem Test."
    );
    await page.getByTestId("shoot-next").click();

    await password.fill(PASSWORD);
    const id = await publishedShoot(page, () => page.getByTestId("account-publish").click());
    publishedThisRun.visitors++;
    await page.goto("/de/my-shoots");
    const list = page.getByTestId("my-shoots-list");
    await expect(list.locator('[data-testid^="my-shoot-"]')).toHaveCount(1);
    await expect(list.getByTestId(`my-shoot-${id}`)).toContainText(title);
  });

  // Runs after the tests above have published. The dashboard counts in the
  // database (not from a capped list of rows), and each visit once: the
  // visitors who signed up with the code on the way count as visitors in
  // "Auftrag veröffentlicht", the signed-in client as a client.
  test("the admin dashboard counts this run's orders as visitors and clients", async ({
    page,
  }) => {
    expect(
      funnelBefore.days7 && funnelBefore.days30,
      "needs SUPABASE_SERVICE_ROLE_KEY (env or .env.local) for the funnel baseline"
    ).toBeTruthy();
    await ownIp(page, 10);
    await login(page, SEED.admin.email, SEED.admin.password);
    await page.goto("/de/admin");

    const section = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { level: 2, name: "Auftragsformular" }) });
    await expect(section).toBeVisible({ timeout: 20_000 });
    const tables = section.locator("table");
    await expect(tables).toHaveCount(2);
    await expect(section.getByText("Letzte 7 Tage")).toBeVisible();
    await expect(section.getByText("Letzte 30 Tage")).toBeVisible();

    const windows = [
      { table: tables.nth(0), before: funnelBefore.days7! },
      { table: tables.nth(1), before: funnelBefore.days30! },
    ];
    for (const { table, before } of windows) {
      await expect(table.locator("tbody tr td:first-child")).toHaveText([
        "Schritt 1 gesehen",
        "Schritt 2 gesehen",
        "Schritt 3 gesehen",
        "Konto-Schritt gesehen",
        "Code gesendet",
        "Code bestätigt",
        "Passwort gesetzt",
        "Auftrag veröffentlicht",
      ]);
      const row = table.getByRole("row").filter({ hasText: "Auftrag veröffentlicht" });
      await expect(row.getByTestId("funnel-visitors")).toHaveText(
        String(before.visitors + publishedThisRun.visitors)
      );
      await expect(row.getByTestId("funnel-clients")).toHaveText(
        String(before.clients + publishedThisRun.clients)
      );
    }
    expect(publishedThisRun.visitors, "this run published as visitors").toBeGreaterThan(0);
  });
});
