# Post a shoot without an account — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A visitor fills in the whole order form, verifies their email with a 6-digit code at the end, sets a password, and publishes; plus step tracking, optional title, budget "Noch unklar", and an info@ email per new order.

**Architecture:** Supabase Auth email OTP (server actions `signInWithOtp` / `verifyOtp`) creates and signs in the client; the shoot is still only inserted by the existing `createShootAction` for a signed-in, verified client. Whether an email is new is decided server-side at send time through a service-role-only SQL function and kept as `app_metadata.needs_password`. Tracking rows are written by a server action with the service-role client into a table no app role can touch.

**Tech Stack:** Next.js 16 App Router (server actions, `after()`), Supabase (Postgres, Auth, RLS, pgTAP), next-intl de/fr/en, react-hook-form + zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-post-shoot-without-account-design.md`

## Global Constraints

- Work only in `/Users/hadiademi/Downloads/rintakez-pkg1`, branch `feat/post-without-account`. Never push, never `supabase db push`, never touch production.
- Gates per task: `npx tsc --noEmit` · `npm run lint` (0 errors) · `npx vitest run` · after any migration `npm run db:reset` then `npm run db:test` · i18n parity (vitest `src/i18n/messages.test.ts`). `npm run build` before the final review.
- After `db:reset`, re-create test accounts: `node scripts/seed-test-accounts.mjs`.
- Grants rule (CLAUDE.md): never table-level grants to `anon`/`authenticated`; `grants_hardening.test.sql` and `insert_grants_hardening.test.sql` must stay green.
- Every new user-facing string exists in `src/i18n/messages/{de,fr,en}.json` with identical keys.
- Mobile parity: everything works at 390px.
- Admin pages read only via `adminPageClient()` (`src/lib/admin/guard.ts`).
- Internal identifiers keep the `rintakez` prefix (`rintakez:shoot-draft:…`).
- Do not commit `AGENTS.md` (re-created by `next dev`).
- Local e2e only on a verified-free port (3200), never 3000; local auth rate limit is 30 sign-ins / 5 min.
- Fixed values: code = 6 digits; resend cooldown 60 s; anon draft max age 24 h; tracking retention 180 days; max reference photos 6; contact address only via `CONTACT_EMAIL` (`src/lib/contact.ts`).

## Review Focus

1. Phone reload while the visitor reads the code in their mail app → back on the code field with text and photos intact (Task 7 e2e).
2. Wrong or expired code → clear message, resend works, nothing typed is lost (Task 6 test).
3. Email typed with capitals or spaces → treated as the same account everywhere (Task 5 test).
4. Double click on "Code senden" or "Veröffentlichen" → one email, one shoot (Task 6 test).
5. A draft saved before this change (no `savedAt`, no `budgetUnclear`) → restores without crashing (Task 7 test).

---

### Task 1: Step tracking (table, action, hook, admin view, retention)

**Files:**
- Create: `supabase/migrations/20261220120000_shoot_form_events.sql`, `supabase/tests/database/shoot_form_events.test.sql`
- Create: `src/lib/shoot-form-events.ts` (+ `.test.ts`), `src/lib/actions/shoot-form-tracking.ts` (+ `.test.ts`), `src/lib/use-shoot-form-tracking.ts`, `src/lib/request-ip.ts`
- Modify: `src/app/[locale]/(app)/shoots/new/new-shoot-form.tsx`, `src/app/[locale]/(admin)/admin/page.tsx`, `src/lib/lifecycle.ts`, `src/lib/supabase/database.types.ts`, `src/i18n/messages/{de,fr,en}.json`

**Interfaces:**
- Produces: `SHOOT_FORM_EVENTS = ["step_1","step_2","step_3","account","code_sent","code_ok","password","published"] as const`, `type ShootFormEvent`; `summarizeShootFormFunnel(rows: { visit_id: string; event: string; signed_in: boolean }[]): { event: ShootFormEvent; visitors: number; clients: number }[]` (distinct `visit_id` per event, `visitors` = signed_in false, `clients` = signed_in true, always all 8 events in list order, unknown events ignored); server action `trackShootFormEvent(input: { visitId: string; event: ShootFormEvent; locale: string }): Promise<void>`; hook `useShootFormTracking(): (event: ShootFormEvent) => void`; `getRequestIp(): Promise<string>` (first `x-forwarded-for` entry, else `x-real-ip`, else `"unknown"`).

- [ ] **Step 1: Migration + pgTAP.** Table `public.shoot_form_events(id bigint generated always as identity primary key, visit_id uuid not null, event text not null check (event in (<the 8 values>)), signed_in boolean not null, locale text not null check (locale in ('de','fr','en')), created_at timestamptz not null default now())`, index on `created_at`, RLS enabled, **no policies, no grants** to `anon`/`authenticated` (writes come from the service role). pgTAP: table exists; `has_table_privilege('anon'|'authenticated', 'public.shoot_form_events', 'INSERT'|'SELECT'|'UPDATE'|'DELETE')` all false; an insert with `event = 'hacked'` throws `23514`.
- [ ] **Step 2:** `npm run db:reset && npm run db:test` → new file passes, all others still pass. Regenerate or hand-edit `database.types.ts` for the table.
- [ ] **Step 3: Failing unit tests.** `summarizeShootFormFunnel`: counts a visit once per event even if repeated; splits visitors/clients; returns all 8 events with zeros; ignores unknown events. `trackShootFormEvent` (mock `@/lib/supabase/admin`, `@/lib/rate-limit`, `@/lib/auth`, `next/headers`): inserts `{ visit_id, event, signed_in, locale }` with `signed_in` from `getSessionUser()` (not from input); does nothing for a non-uuid `visitId`, an unknown event, an unknown locale, a denied rate limit (`sfe:${ip}`, 120 per hour), or a null admin client; never throws when the insert errors.
- [ ] **Step 4:** Implement; tests pass.
- [ ] **Step 5: Hook + form.** `useShootFormTracking` keeps a `visitId` (`crypto.randomUUID()`) in `sessionStorage` key `rintakez:shoot-form-visit` and the set of already-sent events under `rintakez:shoot-form-sent`, sends each event at most once per visit, swallows every error. In `new-shoot-form.tsx` fire `step_${step+1}` whenever a step is shown and `published` after `createShootAction` succeeds.
- [ ] **Step 6: Admin + retention.** Admin dashboard: a section "Auftragsformular" with two tables (7 and 30 days): event label, visitors, clients, and % of the previous row (computed in render; "—" for the first row or a zero previous). Data via `adminPageClient()` selecting `visit_id, event, signed_in` with `created_at >= now-30d` (limit 50 000), summarized in TS. Labels in `admin.*` keys for de/fr/en. `lifecycle.ts`: `purgeShootFormEvents(admin)` deletes rows older than 180 days, added to `runLifecycleScans` as `formEventsPurged` in its own try/catch.
- [ ] **Step 7:** Gates; commit `feat(tracking): count how far visitors get in the order form`.

### Task 2: Budget "Noch unklar"

**Files:**
- Create: `supabase/migrations/20261220130000_shoot_budget_optional.sql`, `supabase/tests/database/shoot_budget_optional.test.sql`
- Modify: `src/lib/validation/shoot.ts` (+ test), `src/lib/format.ts` (+ test), `src/lib/actions/shoots.ts` (+ test), `src/lib/shoot-draft.ts`, `src/app/[locale]/(app)/shoots/new/new-shoot-form.tsx`, `src/components/edit-shoot-form.tsx`, `src/app/[locale]/(app)/shoots/[id]/edit/page.tsx`, every budget display found by `grep -rn "formatCHFRange\|budgetRange\|budget_min_chf\|budgetMin" src` (landing, home, `/shoots`, shoot detail, my-shoots, my-bids, `shoot-card`, `my-shoots-list`, `my-bids-list`, `bid-sheet`), `database.types.ts`, existing pgTAP tests that name the old constraints, messages.

**Interfaces:**
- Produces: `CreateShootInput` gains `budgetUnclear: boolean`; `budgetMinChf` / `budgetMaxChf` become `number | undefined`. `formatBudget(min: number | null, max: number | null, openLabel: string): string` (null pair → `openLabel`, else `formatCHFRange`). Keys `shoot.budgetOpen` = "Budget offen" / "Budget ouvert" / "Budget open"; `createShoot.budgetUnclear` = "Noch unklar" / "Pas encore défini" / "Not sure yet".

- [ ] **Step 1: Migration + pgTAP.** Drop NOT NULL on both columns; replace the min > 0 check, `budget_range` and `shoots_budget_max_ceiling` (read the real constraint names with `\d public.shoots` first) with one check `shoots_budget_check`: both null, or both set with `budget_min_chf > 0`, `budget_max_chf >= budget_min_chf`, `budget_max_chf <= 1000000`. pgTAP: insert with both null succeeds; only one null → `23514`; min 0 → `23514`; max < min → `23514`; max 1 000 001 → `23514`. Update older tests that reference removed constraint names. Grants unchanged.
- [ ] **Step 2:** `db:reset` + `db:test` green.
- [ ] **Step 3: Failing tests.** Schema: `{...valid, budgetUnclear: true}` with no budgets → success; `budgetUnclear: false` with no budgets → error on `budgetMinChf`; `NaN` budgets (empty number inputs) with `budgetUnclear: true` → success; existing range error still on `budgetMaxChf`. `formatBudget(null, null, "Budget offen")` → `"Budget offen"`; `formatBudget(500, 900, "x")` → `"CHF 500 – 900"`. `createShootAction` with `budgetUnclear: true` inserts `budget_min_chf: null, budget_max_chf: null`; same for `updateShootAction`.
- [ ] **Step 4:** Implement schema, actions, `formatBudget`; switch every display to `formatBudget` with the `shoot.budgetOpen` label; row types become `number | null`.
- [ ] **Step 5: Forms.** New and edit forms: a checkbox "Noch unklar" (`data-testid="shoot-budget-unclear"`) under the budget label; when checked the two inputs are hidden and not validated. Edit page sets `budgetUnclear: shoot.budget_min_chf === null`. Draft persists `budgetUnclear` (add to `DRAFT_FIELDS`).
- [ ] **Step 6:** Gates; commit `feat(shoots): budget can be left open ("Noch unklar")`.

### Task 3: Title created automatically

**Files:** Modify `src/lib/validation/shoot.ts` (+ test), `src/lib/actions/shoots.ts` (+ test), new-shoot form, edit form, messages. Create `src/lib/shoot-title.ts` (+ test).

**Interfaces:**
- Produces: schema `title` accepts `""`/missing, else trimmed 3–120 chars. `resolveShootTitle(title: string | undefined, auto: string): string` → trimmed title when non-empty, else `auto` trimmed and cut to 120. Key `createShoot.autoTitle` = "{type} in {city}" / "{type} à {city}" / "{type} in {city}"; `createShoot.titleOptionalHint` (one short line saying it may stay empty).

- [ ] **Step 1: Failing tests.** Schema accepts `title: ""` and missing title, rejects `"ab"`. `resolveShootTitle("", "Hochzeit in Zürich")` → `"Hochzeit in Zürich"`; `resolveShootTitle("  Mein Shoot ", "x")` → `"Mein Shoot"`; a 200-char auto title is cut to 120. `createShootAction` with empty title inserts `title` = the `autoTitle` message rendered with `shoot.types.<type>` and the city, in the request locale (`getLocale()`, `getTranslations`).
- [ ] **Step 2:** Implement (create and update actions); label shows the hint; title field no longer blocks step 3.
- [ ] **Step 3:** Gates; commit `feat(shoots): create a title from type and city when left empty`.

### Task 4: Email to info@framly.ch for every new order

**Files:** Create `src/lib/emails/new-shoot-notice.ts` (+ test). Modify `src/lib/email.ts` (export `sendEmail`), `src/lib/actions/shoots.ts` (+ test).

**Interfaces:**
- Consumes: `formatBudget` (Task 2), `CONTACT_EMAIL`, `escapeHtml`.
- Produces: `type NewShootNotice = { shootId: string; title: string; type: string; discipline: string; city: string; canton: string; shootDate: string; durationHours: number; budgetMin: number | null; budgetMax: number | null; clientName: string; clientEmail: string }`; `renderNewShootNotice(n: NewShootNotice, siteUrl: string): { subject: string; html: string; text: string }`; `sendNewShootNotice(n: NewShootNotice): Promise<void>`.

- [ ] **Step 1: Failing tests.** Subject `Neuer Auftrag: <title>`; html and text contain city, canton, Swiss date, duration, budget or `"offen"` when null, client name and email, and the link `<siteUrl>/de/shoots/<id>`; user values are HTML-escaped (`<script>` in the title never appears raw). `createShootAction` schedules the notice with `after()` (mock `next/server` so the callback runs) with the inserted id, the profile's `display_name` and the user's email; a throwing `sendNewShootNotice` does not change the action's `{ ok: true, id }`.
- [ ] **Step 2:** Implement; German only; recipient `CONTACT_EMAIL`; `siteUrl` from `NEXT_PUBLIC_SITE_URL` (fallback `https://framly.ch`); failures go to `captureError` with scope `email.new_shoot_notice`; no-op without Resend key (as `sendEmail` already does).
- [ ] **Step 3:** Gates; commit `feat(shoots): email info@ about every new order`.

### Task 5: Email code — server side

**Files:**
- Create: `supabase/migrations/20261220140000_auth_email_account_state.sql`, `supabase/tests/database/auth_email_account_state.test.sql`, `supabase/templates/confirmation.html`, `supabase/templates/magic_link.html`, `src/lib/validation/shoot-account.ts`, `src/lib/actions/shoot-account.ts` (+ `.test.ts`)
- Modify: `supabase/config.toml`, `src/lib/actions/shoots.ts` (+ test), `src/lib/email.ts` (+ `email-drain.test.ts`), `src/lib/error-messages.ts` if keys are mapped there, messages (`errors.*`).

**Interfaces:**
- Consumes: `getRequestIp()` (Task 1), `rateLimit`, `createAdminClient`, `TERMS_VERSION`.
- Produces:
  - SQL `public.auth_email_account_state(p_email text) returns table (user_id uuid, confirmed boolean)`: security definer, `search_path = ''`, matches `lower(email) = lower(trim(p_email))`, zero rows when none; execute revoked from `public, anon, authenticated`, granted to `service_role` only.
  - `sendShootCode(raw: unknown): Promise<{ ok: true } | { ok: false; error: "invalid_input" | "limit_reached" }>` with schema `{ email (trimmed, lowercased, valid), displayName (trimmed 2–80), acceptTerms: true, website?: string, locale: "de"|"fr"|"en" }`.
  - `verifyShootCode(raw: unknown): Promise<{ ok: true; role: "client" | "photographer"; needsPassword: boolean } | { ok: false; error: "invalid_input" | "limit_reached" | "invalid_code" }>` with `{ email, code: /^\d{6}$/ }`.
  - `setInitialPassword(raw: unknown): Promise<{ ok: true } | { ok: false; error: "invalid_input" | "unauthorized" | "forbidden" }>` with `{ password: 8–72 }` (same rule as register).
  - `createShootAction` returns `{ ok: false, error: "needs_password" }` while `user.app_metadata.needs_password === true`.

- [ ] **Step 1: Migration + pgTAP.** Tests: unknown email → 0 rows; seeded confirmed user (any email from `seed.sql`, in upper case) → 1 row, `confirmed = true`; a user inserted with `email_confirmed_at null` → `confirmed = false`; `has_function_privilege('anon', …, 'execute')` and `'authenticated'` false; `prosecdef` true. `db:reset` + `db:test` green.
- [ ] **Step 2: Failing action tests** (mock supabase server client, admin client, rate limit, headers):
  - honeypot `website` non-empty → `{ ok: true }`, no `signInWithOtp`, no admin call;
  - `"  Anna@Example.CH "` → `signInWithOtp` with `anna@example.ch`, `shouldCreateUser: true`, `data: { role: "client", display_name, locale, terms_version: TERMS_VERSION }`;
  - state before send = none or unconfirmed → after the send, `admin.auth.admin.updateUserById(id, { password: <random ≥ 32 chars>, app_metadata: { needs_password: true } })`; state = confirmed → no admin update;
  - limits: `otp-ip:${ip}` 5/h, `otp-ip-day:${ip}` 20/24h, `otp-email:${email}` 5/h → `limit_reached`; a Supabase error with status 429 → `limit_reached`; any other Supabase error → `{ ok: true }` (no account hint);
  - verify: bad code format → `invalid_input`; Supabase error → `invalid_code`; limits `otp-verify:${email}` 10/15 min and `otp-verify-ip:${ip}` 30/15 min; success returns the role read with the admin client from `profiles` and `needsPassword` from `data.user.app_metadata.needs_password === true`;
  - `setInitialPassword`: no session → `unauthorized`; flag not true → `forbidden`; else admin `updateUserById(id, { password, app_metadata: { needs_password: false } })`;
  - `createShootAction` with the flag → `needs_password`, no insert.
- [ ] **Step 3:** Implement. Order inside `sendShootCode`: validate → honeypot → limits → state via `auth_email_account_state` (admin client) → `signInWithOtp` → for none/unconfirmed read the id again and update as above.
- [ ] **Step 4: Welcome email waits for confirmation.** Failing test in `email-drain.test.ts`: a `welcome` row whose recipient has `email_confirmed_at = null` is not sent and stays pending while younger than 7 days; older → marked `sent` with `last_error = "skipped: unconfirmed"` (same pattern as the existing "skipped: no active gift"). Implement in `drainEmailOutbox`.
- [ ] **Step 5: Local Supabase email.** `supabase/templates/confirmation.html` and `magic_link.html` share one identical code block (`{{ .Token }}` large, short trilingual line "Dein Code · Ton code · Your code", valid 1 hour); confirmation keeps `{{ .ConfirmationURL }}` for the register flow. Wire both in `config.toml` (`[auth.email.template.confirmation]`, `[auth.email.template.magic_link]`, subjects "Dein Framly-Code" for magic link, keep a confirm subject for confirmation); set `[auth.rate_limit] email_sent = 30`. Restart local Supabase (`npx supabase stop && npx supabase start` from this worktree), then send a code to a new and to an existing local email through a tiny script or the Task 6 UI and confirm in Mailpit (`http://127.0.0.1:54324`) that both show a 6-digit code and that `verifyOtp` succeeds for both. Record in the report which template each case used.
- [ ] **Step 6:** Gates; commit `feat(auth): email code for posting without an account`.

### Task 6: Visitor mode of the form, account step, password step, photographer message

**Files:**
- Create: `src/app/[locale]/(app)/shoots/new/account-step.tsx`, `src/app/[locale]/(app)/shoots/new/password-step.tsx`, `src/components/photographer-cannot-post.tsx`
- Modify: `src/lib/supabase/middleware.ts` (remove `"/shoots/new"` from `PROTECTED`), `src/app/[locale]/(app)/shoots/new/page.tsx`, `new-shoot-form.tsx`, `src/lib/post-shoot-href.ts` (+ test), every visitor CTA meant for posting that links to `/register` (landing hero and lower CTA, `pricing-cards.tsx` client note, `[type]` page CTA — keep links that are really about registering, e.g. "Für Profis"), `e2e/seo.spec.ts` pricing-note assertion, messages.

**Interfaces:**
- Consumes: Task 5 actions, Task 1 hook, Task 2/3 form behaviour.
- Produces: `NewShootForm` props `{ userId: string | null; needsPassword: boolean; googleEnabled: boolean }`; `postShootHref(null)` → `"/shoots/new"`.

- [ ] **Step 1: Page.** No profile → form with `userId={null}`; client → form with `needsPassword` from the session user's `app_metadata`; photographer → `<PhotographerCannotPost />` (title, one sentence that only clients post orders and photographers send offers, link to `/shoots`), no redirect.
- [ ] **Step 2: Form.** Visitors have 4 steps (progress shows 4); step 4 heading "Konto" renders `AccountStep`. `AccountStep` phases: details (name, email, terms checkbox with the register form's links, honeypot input `name="website"` positioned off-screen with `tabIndex={-1}`, `autoComplete="off"`, `aria-hidden`; "Code senden") → code (6-digit input `inputMode="numeric"` `autoComplete="one-time-code"`, "Bestätigen", "Code erneut senden" disabled with a visible countdown for 60 s after each send, "E-Mail ändern"). Buttons are disabled while their request runs. After verify: photographer → `PhotographerCannotPost` inline (draft kept); `needsPassword` → `PasswordStep` (password + "Auftrag veröffentlichen"; calls `setInitialPassword` then the normal submit); else submit right away. A signed-in client whose `needsPassword` is true sees `PasswordStep` before publishing. Tracking: `account` when step 4 shows, `code_sent`, `code_ok`, `password` when the password step shows.
- [ ] **Step 3: Tests.** Unit: `postShootHref(null)` → `/shoots/new`. e2e (Task 8 file, written now, run in Task 8): wrong code shows the `invalid_code` message, keeps the fields, resend works after the countdown; double click on "Code senden" sends one email (Mailpit count = 1) and on publish creates one shoot.
- [ ] **Step 4:** Gates; commit `feat(shoots): visitors can post an order and sign up at the end`.

### Task 7: Draft survives reloads and Google; photos kept

**Files:**
- Create: `src/lib/shoot-draft-photos.ts` (+ test)
- Modify: `src/lib/shoot-draft.ts` (+ test), `new-shoot-form.tsx`, `account-step.tsx`, `src/components/google-button.tsx`, `src/app/auth/callback/route.test.ts`, messages.

**Interfaces:**
- Produces: `ANON_DRAFT_KEY = "rintakez:shoot-draft:anon"`; `ShootDraft` gains `savedAt: number`, `photoCount: number`, `account?: { name: string; email: string; codeSentAt: number | null }`; `adoptAnonDraft(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, userKey: string, now: number): ShootDraft | null`; `interface PhotoStore { save(key: string, files: Blob[]): Promise<boolean>; load(key: string): Promise<File[] | null>; move(from: string, to: string): Promise<void>; clear(key: string): Promise<void> }`; `createIdbPhotoStore(): PhotoStore` (falls back to no-ops returning `false`/`null` without IndexedDB); `GoogleButton` gains `next?: string`.

- [ ] **Step 1: Failing tests.** `deserializeDraft` of an old payload without `savedAt`/`budgetUnclear`/`photoCount` → valid draft (defaults `savedAt: 0`, `photoCount: 0`); `adoptAnonDraft`: user key empty and anon draft 23 h old → returns it, writes the user key, removes the anon key; anon draft 25 h old → removes it, returns null; user key already has a draft → keeps the user draft, removes the anon key. Callback route: `next=/de/shoots/new&role=client` redirects to `/de/shoots/new`.
- [ ] **Step 2:** Implement. Visitors use `ANON_DRAFT_KEY`; account step state (name, email, `codeSentAt`) is saved in the draft, so a reload lands on the code field when a code was sent less than 1 hour ago. Photos are downscaled with `downscaleImage` before `save`, cleared on publish and on "discard". When a draft restores with `photoCount > 0` and `load` returns null, show `createShoot.photosLost` ("Bitte füge deine Referenzfotos erneut hinzu." and fr/en).
- [ ] **Step 3: Google.** `AccountStep` shows `<GoogleButton role="client" next={`/${locale}/shoots/new`} />` when `googleEnabled`; before redirecting, the draft and photos are saved immediately (no debounce). On return the form adopts the anon draft (text and photos via `move`) and opens step 3 so the client can publish.
- [ ] **Step 4:** Gates; commit `feat(shoots): the order draft and photos survive reloads and Google sign-in`.

### Task 8: End-to-end tests and deploy notes

**Files:** Create `e2e/post-without-account.spec.ts`, `e2e/mailpit.ts`. Modify `docs/framly-deploy-runbook.md`.

**Interfaces:** `latestCode(email: string): Promise<string>` polls `http://127.0.0.1:54324/api/v1/search?query=to:"<email>"` (up to 10 s), returns the first `\b\d{6}\b` of the newest message.

- [ ] **Step 1: Specs** (port 3200 config outside the repo; unique emails per run):
  1. Visitor posts with a new email: 4 steps, code from Mailpit, password, publish → shoot page shows `?published=1`; the account is a client; the card shows the auto title when the title was left empty.
  2. Existing client email (`klient@test.ch`) → no password step, publishes.
  3. Photographer email (`fotograf@test.ch`) → photographer message, no shoot created.
  4. Reload on the code field (390 × 844) with one reference photo → still on the code field, photo still shown, publish works and the shoot has 1 image.
  5. "Noch unklar" → shoot page and `/shoots` card show "Budget offen".
  6. Signed-in client flow unchanged (existing `shoot-wizard.spec.ts` still green).
  7. Signed-in photographer opening `/de/shoots/new` sees the message.
  8. Admin dashboard shows the form section with non-zero `published`.
- [ ] **Step 2:** Run the whole e2e suite on port 3200; all green except the documented local-only failures, if any (name them in the report).
- [ ] **Step 3: Runbook.** Section "Package 2 deploy": (1) owner's word, then `npx supabase db push` of `20261220120000`, `20261220130000`, `20261220140000` before the merge; (2) read the current production auth email templates and settings via the Management API, add the identical code block to confirmation and magic link without removing the `/auth/confirm` link, check OTP length 6 and the hourly email limit (≥ 30), PATCH; (3) merge; (4) live check with a real code email; rollback = revert the merge, migrations stay.
- [ ] **Step 4:** Gates incl. `npm run build`; commit `test(e2e): posting without an account; deploy notes`.
