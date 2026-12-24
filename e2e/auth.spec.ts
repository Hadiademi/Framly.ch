import { test, expect } from "@playwright/test";

const SEED_CLIENT_EMAIL = "lena@example.ch";
// The dashboard greets with the first name only (e.g. "Guten Tag, Lena.").
const SEED_CLIENT_FIRST_NAME = "Lena";
const PASSWORD = "password123";

function uniqueEmail() {
  return `client-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.ch`;
}

test.describe("auth journey", () => {
  test("protected route redirects to login when logged out", async ({
    page,
  }) => {
    await page.goto("/de/home");
    await expect(page).toHaveURL(/\/de\/login/);
  });

  test("login, dashboard greeting, then sign out (seed client)", async ({
    page,
  }) => {
    await page.goto("/de/login");
    await page.getByTestId("login-email").fill(SEED_CLIENT_EMAIL);
    await page.getByTestId("login-password").fill(PASSWORD);
    await page.getByTestId("login-submit").click();

    await expect(page).toHaveURL(/\/de\/home/, { timeout: 20_000 });
    // The dashboard greets with the first name (e.g. "Guten Tag, Lena.").
    await expect(
      page.getByRole("heading", { name: new RegExp(SEED_CLIENT_FIRST_NAME) })
    ).toBeVisible();

    // Sign out at the end of the profile.
    await page.getByTestId("nav-profile").click();
    await page.getByTestId("sign-out").click();
    await expect(page).toHaveURL(/\/de(\/login)?$/, { timeout: 20_000 });

    // Visiting the protected route again must redirect to login.
    await page.goto("/de/home");
    await expect(page).toHaveURL(/\/de\/login/);
  });

  test("register validation rejects a short password", async ({ page }) => {
    await page.goto("/de/register");
    await page.getByTestId("register-displayName").fill("Test User");
    await page.getByTestId("register-email").fill(uniqueEmail());
    await page.getByTestId("register-password").fill("short"); // 5 chars
    await page.getByTestId("register-submit").click();

    // zodResolver blocks submission: still on /register, no navigation away.
    await expect(page).toHaveURL(/\/de\/register/);
    // A field-level validation message must appear next to the password input.
    // ...in the page's language, not Zod's English default (review UI-02).
    await expect(
      page.locator("#register-password-error")
    ).toHaveText("Mindestens 8 Zeichen.");
  });

  test("validation messages follow the page language (fr)", async ({ page }) => {
    await page.goto("/fr/register");
    await page.getByTestId("register-displayName").fill("Test User");
    await page.getByTestId("register-email").fill("pas-une-adresse");
    await page.getByTestId("register-password").fill("short");
    await page.getByTestId("register-submit").click();

    await expect(page).toHaveURL(/\/fr\/register/);
    await expect(
      page.locator("#register-password-error")
    ).toHaveText("Au moins 8 caractères.");
    await expect(page.getByText("Merci d'indiquer une adresse e-mail valide.")).toBeVisible();
  });

  test("register happy path (client, auto-confirmed) logs in", async ({
    page,
  }) => {
    await page.goto("/de/register");
    await page.getByTestId("register-displayName").fill("E2E Client");
    await page.getByTestId("register-email").fill(uniqueEmail());
    await page.getByTestId("register-password").fill(PASSWORD);
    await page.getByTestId("register-role-client").click();
    await page.getByTestId("register-accept-terms").check();
    await page.getByTestId("register-submit").click();

    // After registering, the user is always routed to the login page (no
    // auto-login). A success notice confirms the account is ready.
    await expect(page).toHaveURL(/\/de\/login(\?|$)/, { timeout: 20_000 });
    await expect(page.getByTestId("login-notice")).toBeVisible();
  });
});
