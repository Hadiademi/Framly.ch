# Post a shoot without an account (Package 2) — design

Status: draft for owner approval · Branch: `feat/post-without-account` (from main 47b09260)

## Why

The marketplace is live with real photographers and almost no clients. Today a
visitor must register before they even see the order form: `/shoots/new` is in
the middleware's `PROTECTED` list and the visitor CTA (`postShootHref(null)`)
points to `/register`. Every step before the form loses clients. The goal is
that a visitor fills in the whole order first and creates the account only at
the end, with as little friction as possible, while no spam or fake order ever
reaches the real photographers (every new open shoot notifies matching
photographers through `notify_matching_photographers`).

## Goals (decided by the owner)

1. **Tracking of the form steps first**: how many visits reach step 1, 2, 3, the
   account step, send a code, verify it, and publish. Stored in our own table,
   shown in the admin dashboard (owner chose this over Plausible/Vercel).
2. **Post without an account**: form open to visitors; at the end email +
   6-digit code from email; a "send the code again" button; password in the last
   step; Google sign-in returns to the form with the draft; per-IP limit and a
   honeypot field; a clear message for photographers who try to post.
3. **Easier form**: title created automatically when left empty; budget option
   "Noch unklar" (owner approved the DB change for this).
4. **Email to info@framly.ch for every new order.**

## Non-goals

- No anonymous shoots in the database: a `shoots` row is only ever inserted by
  a signed-in client whose email was verified (unchanged `createShootAction`
  gate: session + `role = 'client'`).
- No new third-party service, no change to bids, plans, billing, founder offer.
- `/register` and `/login` keep working as today.

## Anti-goals (a failure even if it "works")

- Fake or spam orders reaching photographers.
- Revealing whether an email already has an account before its code is verified.
- Losing what the client typed.
- Breaking the signed-in client flow, the edit flow, or the 390px layout.
- Personal data (email, IP, user id) in the tracking table.

## Constraints

- Live platform. Gates before done: typecheck · lint (0 errors) · vitest ·
  `npm run db:reset` then db:test · build · i18n key parity de/fr/en.
- Grants rule (CLAUDE.md): a new table gets column-scoped `grant insert (…)`
  only for the columns the action writes; `grants_hardening.test.sql` and
  `insert_grants_hardening.test.sql` must stay green.
- Migrations run locally only. Production `db push` happens with the owner's
  word, **before** the merge (new code writes `null` budgets and inserts
  tracking rows). All three migrations are backward compatible with the current code.
- Production auth email templates must show the code. Changing them is a
  production config change (Management API) done at deploy with the owner's word.
- Next.js 16: read `node_modules/next/dist/docs/` before using `after()` or
  other APIs. Admin pages read only via `adminPageClient()` /
  `requireAdminProfile()`.
- Internal identifiers keep the `rintakez` prefix (draft key).
- Mobile parity at 390px.

## Approaches considered

- **A. Supabase Auth email OTP (chosen).** Server action calls
  `signInWithOtp` (creates the user if new, with metadata `role: client`,
  `display_name`, `locale`, `terms_version`); `verifyOtp({ type: "email" })`
  creates the session; a new user then sets a password (`updateUser`); the shoot
  is published with the existing `createShootAction`. Reuses accounts, sessions,
  email delivery (Supabase SMTP → Resend) and the existing profile trigger;
  smallest new security surface. Cost: the prod email templates need a code
  line; Supabase's own email limits apply.
- **B. Own code table + Resend + admin `createUser` at the end.** Own expiry,
  attempt limits and hashing, duplicating Supabase Auth. Rejected: more code,
  more ways to get security wrong.
- **C. Save the shoot as "pending" without an account, publish on an email
  link.** Anonymous rows, ownership transfer, cleanup jobs, harder RLS, spam
  rows in the DB. Rejected.

## Design

### 1. Who sees what on `/shoots/new`

- **Visitor (no session)**: the form, plus a 4th step "Konto" (see 2).
  `/shoots/new` is removed from `PROTECTED` in `src/lib/supabase/middleware.ts`;
  the page stays `noindex`.
- **Signed-in client**: unchanged 3 steps (with the new title/budget behaviour).
- **Signed-in photographer**: a clear message instead of today's silent redirect
  to `/home` ("Aufträge erstellen nur Kund:innen. Mit deinem Fotografen-Konto
  kannst du Aufträge ansehen und Angebote senden." + link to `/shoots`).
- `postShootHref(null)` becomes `/shoots/new` (visitors go straight to the
  form); client → `/shoots/new`, photographer → `/shoots` as today.

### 2. Visitor account step

Step 4 "Konto" (only for visitors), after Details:

1. Fields: name, email, AGB/Datenschutz checkbox (same wording and links as the
   register form; required because the account is created when the code is
   sent), hidden honeypot field, button "Code senden". When
   `GOOGLE_AUTH_ENABLED`, also "Mit Google fortfahren".
2. After sending: a 6-digit code field (`inputMode="numeric"`,
   `autocomplete="one-time-code"`), "Code erneut senden" with a visible 60 s
   cooldown, and "E-Mail ändern". The message never says whether the email
   already has an account; `sendShootCode` returns the same result for new,
   existing and honeypot cases. The account step state (name, email, "code
   sent at") is part of the draft, so a reload (phones often reload the tab
   after switching to the mail app) comes back to the code field.
3. After the code is verified (session now exists), by role:
   - **new account** → step "Passwort festlegen" (same rules as register, min 8),
     required, then "Auftrag veröffentlichen" publishes;
   - **existing client** → publish directly (no password step);
   - **photographer** → no publish; the photographer message from 1; the draft
     stays.
   **New account** = at the moment the code is *sent*, the email has no
   account or only an unconfirmed one. The send action asks a service-role-only
   SQL function (`auth_email_account_state`, a third small migration) and, for
   such an email, right after `signInWithOtp` (a) replaces any existing
   password with a random one, so a password set earlier by someone else
   through an unconfirmed `/register` signup can never log in, and (b) sets
   `app_metadata.needs_password = true`. This works the same whether email
   confirmation is on (production) or off (local) and needs no clock.
   `verifyShootCode` returns `needsPassword` from that flag;
   `setInitialPassword` clears it. The page reads the flag from the session
   user, so a reload after verify still lands on the password step, and
   `createShootAction` refuses to publish while it is true (`needs_password`
   error; normal clients never have the flag). Existing confirmed users
   (password or Google) skip the step.
   The welcome email waits until the email is confirmed, so typing someone
   else's address sends them only the code email.
   *Builder's call made by the designer:* a verified code signs an existing
   confirmed user in without their password. This is the same strength as
   "forgot password" (inbox access already allows a reset), and it is what
   makes the form work for returning clients.

Server actions (new module, e.g. `src/lib/actions/shoot-account.ts`):

- `sendShootCode({ email, displayName, acceptTerms, website, locale })` —
  zod-validated. Honeypot (`website`) filled → return success without doing
  anything. Rate limits via `rateLimit()`: per IP and per email (per IP roughly
  5/hour and 20/day; per email 5/hour; builder may tune). IP from the first
  `x-forwarded-for` entry (Vercel) or `x-real-ip`. Calls `signInWithOtp` with
  `shouldCreateUser: true` and the metadata above. Supabase rate-limit errors map
  to `limit_reached`; every other outcome looks the same to the visitor.
- `verifyShootCode({ email, code })` — rate-limited (about 10 tries / 15 min per
  email and per IP); `verifyOtp`; returns `{ role, needsPassword }`.
- `setInitialPassword({ password })` — signed-in only; `updateUser({ password })`.

### 3. Draft, Google and photos

- Visitor draft key `rintakez:shoot-draft:anon` (existing per-user key
  unchanged). When the form mounts with a user and has no user draft but an anon
  draft exists, it adopts it (write the user key, delete the anon key).
- Google from the account step: `GoogleButton` gets an optional `next`; the
  callback is `/auth/callback?role=client&locale=…&next=/…/shoots/new` (the
  callback already supports `role` and `next` via `safeRedirectTarget`). Back on
  the form the adopted draft opens at Details, ready to publish.
- Reference photos: kept in IndexedDB next to the draft (downscaled with the
  existing `downscaleImage` before storing, max 6), so they survive a reload,
  the switch to the mail app and the Google redirect. Removed with the draft
  (publish or "discard"). If IndexedDB is unavailable, the draft stores how
  many photos there were and, after a restore, a note asks to add them again.
- The anon draft (text and photos) is only adopted if it is younger than 24
  hours; the existing "draft restored" banner with "discard" stays.

### 4. Easier form

- **Title**: optional. If blank, the server generates `{type label} in {city}`
  in the poster's locale (e.g. "Hochzeit in Zürich", "Mariage à Genève",
  "Wedding in Bern"), max 120 chars. When given, min 3 as today. The edit form
  uses the same rule.
- **Budget "Noch unklar"** (fr "Pas encore défini", en "Not sure yet"): a
  toggle that hides the two budget inputs and sends both as `null`. Migration:
  `budget_min_chf` / `budget_max_chf` nullable; constraint = both null, or both
  set with min > 0, max ≥ min, max ≤ 1,000,000 (keep the existing checks
  semantically). Everywhere a budget is shown (landing, `/shoots`, shoot
  detail, edit, home, my-shoots, my-bids, `shoot-card`, emails if any) shows
  "Budget offen" / "Budget ouvert" / "Budget open" for null, through one
  shared formatter (today `formatCHFRange` and the bid sheet's `budgetRange`).
  Any sort or filter by budget puts nulls last. The edit form has the same
  toggle. Checked already: `notify_matching_photographers` does not use the
  budget; the counterparty trigger compares rows with `is distinct from`
  (null-safe); there is deliberately no bid-vs-budget constraint; the email
  templates do not show the budget. The info@ email shows "offen".

### 5. Tracking

Table `shoot_form_events`: `id` identity, `visit_id uuid` (random per form
visit, created in the browser, kept in `sessionStorage`, not linked to any
user), `event text` checked against a fixed list (`step_1`, `step_2`, `step_3`,
`account`, `code_sent`, `code_ok`, `password`, `published`), `signed_in
boolean`, `locale`, `created_at default now()`. No email, IP or user id.

- Write: a server action `trackShootFormEvent(visitId, event, locale)`,
  best-effort and silent, rate-limited per IP, firing once per visit and event.
  It writes with the service-role client, so the table has RLS on and no grants
  or policies for anon/authenticated at all (nobody can write to it directly
  with the public key). `signed_in` comes from the server session, not the
  browser.
- Read: admin dashboard section (via `adminPageClient()`): last 7 and 30 days,
  distinct visits per event and the conversion from the previous step,
  visitors and signed-in clients separately.
- Retention: rows older than 180 days are deleted by the existing lifecycle
  cron (or a pg_cron job if one exists).

### 6. Email to info@framly.ch

After a successful insert in `createShootAction`, non-blocking (`after()`),
best-effort: a direct Resend send to `CONTACT_EMAIL` (`src/lib/contact.ts`)
with title, type, discipline, city/canton, date, duration, budget or "offen",
the client's name and email, and the shoot link. German only (internal).
Failure → `captureError`, never affects the client. No-op when Resend is not
configured (local).

### 7. Abuse protection (summary)

The shoot only exists after the code is verified, so a fake email cannot
publish. On top: honeypot (a filled one moves the UI to the code step exactly
like a real send, but nothing is sent), per-IP and per-email send limits,
verify-attempt limits, the existing 10 shoots/hour per user, Supabase's own OTP
limits (friendly message), and the 60 s resend cooldown.

### 8. Supabase email config

- Supabase sends the `confirmation` template to a new email and `magic_link`
  to an existing one. Both show the identical code block and wording, so the
  email itself does not tell new from existing (only the inbox owner sees it
  anyway).
- Local: templates in `supabase/templates/` for `confirmation` and
  `magic_link` showing `{{ .Token }}` (keep the confirmation link for the
  register flow), wired in `config.toml`; local `email_sent` limit raised for
  testing. Codes visible in Mailpit (http://127.0.0.1:54324). Verify locally
  which template Supabase sends to a new vs an existing email via OTP.
- Production (at deploy, owner's word): read the current prod templates, add
  the code block without dropping the existing `/auth/confirm` link, check that
  the OTP length is 6 and the hourly email limit (shared by register, reset and
  codes; raise it if it is below ~30/hour), PATCH via Management API. Keep the
  final HTML in the repo for review. When the limit is hit, the form says so
  and offers the contact email; the draft stays.

### 9. Texts

All new strings in de/fr/en (parity gate). The owner checks the German wording
during the local test.

### 10. Testing

- Unit: schema (optional title, budget pairs), title generator, draft
  adoption (24 h), photo store fallback, honeypot, rate-limit branches,
  `needs_password` (password replaced, flag set and cleared, publish refused
  while set), `postShootHref`, tracking action.
- pgTAP: budget constraint (both null ok, one null rejected, min > 0), tracking
  table (anon/authenticated can insert only the granted columns, cannot select;
  event list enforced), existing grants tests green.
- e2e (local, port 3200, code read from Mailpit): visitor posts with a new
  email; resend; existing client email publishes without password step;
  photographer email gets the message; signed-in client unchanged; "Noch
  unklar" shows "Budget offen"; 390px.
- Owner's local test: short instructions in Albanian.

### 11. Rollout

PR with green CI → owner tests locally → at merge, with the owner's word:
(1) `db push` of the three migrations, (2) prod email templates, (3) merge,
(4) live check incl. a real code email. Rollback: revert the merge; the
migrations stay (nullable columns and an extra table are harmless); the code
line in the emails is harmless.

## Left to the builder

Exact copy within the intent above, component and file split, exact limit
numbers within the ranges, where the admin funnel sits on the dashboard, e2e
helpers, and the order of tasks after tracking.
