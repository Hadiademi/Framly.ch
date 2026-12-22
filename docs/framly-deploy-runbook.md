# Framly — Deploy Runbook (Supabase + Vercel)

Launch candidate: `main` @ `9546353` — all gates green (typecheck, lint, vitest 330,
pgTAP 295, e2e 20/20, build, i18n 834×3, check:legal). Everything below is
**configuration**, not code. Follow the phases in order — later phases depend on
earlier ones.

Cost when done: Vercel Pro ~$20 + Supabase Pro ~$25 ≈ **CHF 40/month** + Stripe %.

---

## Phase 0 — Push the code to GitHub (5 min)

Vercel deploys from git; the repo is currently local-only.

```bash
gh auth switch --hostname github.com --user Hadiademi   # hadiademi1 has no write access
git push origin main
gh auth switch --hostname github.com --user hadiademi1  # switch back if you prefer
```

Optional: rename the GitHub repo Rintakez → Framly (Settings → General → Rename).
The remote URL updates automatically; local git keeps working via redirect.

## Phase 1 — Supabase production project (~30 min)

1. **Create the project:** supabase.com → New project → org of the owner →
   name `framly-prod` → **Region: Zurich (eu-central-2)** ← data residency, do not
   pick Frankfurt → generate a STRONG database password and save it in a
   password manager.
2. **Upgrade to Pro** ($25/mo): daily backups, no auto-pausing, higher limits.
3. **Collect the keys** (Project Settings → API):
   - Project URL → will become `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` `public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key (⚠ secret, server-only) → `SUPABASE_SERVICE_ROLE_KEY`
4. **Apply the migrations** from your machine (this pushes ONLY migrations —
   `db push` never runs seed.sql, which contains dev users/passwords and must
   never reach prod):

```bash
cd rintakez-v2-4
npx supabase login                       # one-time browser auth
npx supabase link --project-ref <REF>    # REF = the id in the project URL
npx supabase db push                     # applies supabase/migrations/*
```

5. **Verify** in Dashboard → Table editor: tables exist (profiles, shoots, bids,
   conversations, subscriptions, …) and Storage → buckets exist (avatars,
   portfolio, message-images — they are created by migrations).
6. **Auth hardening** (Dashboard — the local config.toml does NOT apply to prod):
   - Authentication → Sign In / Up → Email: **Confirm email = ON**
   - Authentication → Sign In / Up: **Minimum password length = 8**
   - Authentication → URL Configuration:
     - Site URL: `https://framly.ch`
     - Redirect URLs: `https://framly.ch/**` (add your `*.vercel.app` preview
       domain too if you want auth on previews)
   - Authentication → Emails → SMTP: set **Resend SMTP** once Phase 3 is done
     (host `smtp.resend.com`, user `resend`, password = the API key, from
     `noreply@framly.ch`). Without custom SMTP, Supabase's built-in mailer is
     rate-limited to a handful of emails per hour — fine for a smoke test,
     not for real signups.
   - Authentication → Emails → Templates: replace any default/project wording
     with Framly.
7. **Create the real admin** (after the first deploy, Phase 5): register
   normally in the app with the owner's email, then Dashboard → SQL editor:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'admin@framly.ch');
```

## Phase 2 — Stripe (test mode now, live later) (~20 min)

1. In the **test-mode** dashboard: Products → create the three paid plans
   (Basic CHF 59, Standard CHF 119, Premium CHF 229, monthly, CHF). Copy the
   three price IDs (`price_…`). Yearly prices are optional — the code treats
   missing yearly env vars as "not offered".
2. Statement descriptor (Settings → Public details): `FRAMLY` — matters at
   live activation; harmless to set now.
3. The **webhook endpoint needs the live domain**, so it happens in Phase 6.
4. Going live later (the client's account — money and KYC are theirs): recreate
   the 3 prices there, swap the env keys. It is a 6-env-var change, nothing else.

## Phase 3 — Resend (email) (~15 min + DNS propagation)

1. resend.com → Domains → Add `framly.ch`.
2. Add the SPF + DKIM DNS records it shows you at the framly.ch registrar.
   Wait for "Verified" (minutes to hours).
3. Create an API key → `RESEND_API_KEY`.
4. Sender will be `Framly <noreply@framly.ch>` → `EMAIL_FROM`.
5. Wire the same credentials into Supabase Auth SMTP (Phase 1 step 6).

## Phase 4 — Upstash Redis (rate limiting) (~5 min)

Without it, rate limiting is per-serverless-instance (near-useless under load).

1. upstash.com → Redis → Create database → region **eu-central-1 (Frankfurt)**.
2. Copy the REST URL + REST token → `UPSTASH_REDIS_REST_URL`,
   `UPSTASH_REDIS_REST_TOKEN`.

## Phase 5 — Vercel (~30 min)

1. **Project:** vercel.com → the existing project `rintakez-v2-4` is already
   linked (`.vercel/project.json`). Either rename it to `framly`
   (Settings → General) or import fresh from the GitHub repo. Connect it to
   the GitHub repo either way → every push to `main` auto-deploys.
2. **Upgrade to Pro** — the `*/5 * * * *` cron in vercel.json requires it
   (Hobby allows one daily cron only).
3. **Function region:** Settings → Functions → `fra1` (Frankfurt) — closest to
   Supabase Zürich.
4. **Environment variables** (Settings → Environment Variables, target
   **Production**; set BEFORE deploying — the CSP and sitemap read them at build):

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | from Phase 1 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Phase 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | from Phase 1 (secret) |
| `NEXT_PUBLIC_SITE_URL` | `https://framly.ch` |
| `RESEND_API_KEY` | from Phase 3 |
| `EMAIL_FROM` | `Framly <noreply@framly.ch>` |
| `CRON_SECRET` | `openssl rand -hex 32` — Vercel automatically sends it as the Bearer token to the cron route |
| `UPSTASH_REDIS_REST_URL` | from Phase 4 |
| `UPSTASH_REDIS_REST_TOKEN` | from Phase 4 |
| `STRIPE_SECRET_KEY` | test-mode `sk_test_…` for now |
| `STRIPE_PRICE_BASIC_MONTHLY` | from Phase 2 |
| `STRIPE_PRICE_STANDARD_MONTHLY` | from Phase 2 |
| `STRIPE_PRICE_PREMIUM_MONTHLY` | from Phase 2 |
| `STRIPE_WEBHOOK_SECRET` | set in Phase 6 (needs the live URL) |

   Skip for launch (gated features stay off): Google OAuth vars, Plausible,
   `ERROR_WEBHOOK_URL` (add one later — a Slack/Discord webhook works).
5. **Deploy:** `git push` (auto) or `npx vercel --prod`.
6. **Domain:** Project → Settings → Domains → add `framly.ch` (+ `www.framly.ch`
   redirecting to apex). At the registrar, set the A/CNAME records Vercel shows.
   SSL is automatic.

## Phase 6 — Stripe webhook (after the domain is live) (~10 min)

1. Stripe (test mode) → Developers → Webhooks → Add endpoint:
   `https://framly.ch/api/stripe/webhook`
2. Events: `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`,
   `invoice.paid`, `invoice.payment_failed`.
3. Copy the signing secret → set `STRIPE_WEBHOOK_SECRET` in Vercel → redeploy
   (env changes need a redeploy).

## Phase 7 — Live smoke test (the launch gate) (~30 min)

Walk the real flows on https://framly.ch:

- [ ] `/api/health` returns ok; `/sitemap.xml` and `/robots.txt` render with framly.ch URLs
- [ ] Register a client → **confirmation email arrives** (Resend) → confirm → login
- [ ] Register a photographer (second mailbox) → onboarding → portfolio upload (storage works)
- [ ] Client posts a shoot → photographer sees it in browse → bids
- [ ] Client accepts the bid → contact reveal → messages flow **in realtime** (two browsers)
- [ ] `/pricing` → subscribe with test card `4242 4242 4242 4242` → plan activates
      (webhook worked) → Customer Portal opens
- [ ] Admin account (Phase 1 step 7) reaches `/admin`; a non-admin gets redirected
- [ ] PWA: install prompt on mobile shows the **Framly "F"** icon
- [ ] de / fr / en all render; OG preview (paste a link into WhatsApp/Slack) shows
      the Framly card — dynamic OG was environment-flaky locally, verify it here
- [ ] Cron: Vercel → Logs → confirm `/api/cron/process` runs every 5 min with 200
      (not 401/503 — if so, CRON_SECRET is wrong/missing)

## Rollback

Vercel keeps every deployment — Promote a previous deployment to production in
one click. DB migrations are forward-only; Supabase Pro has daily backups +
point-in-time recovery.

## Later (non-blocking)

- Live Stripe on the client's account (KYC, bank) → swap 6 env vars
- `ERROR_WEBHOOK_URL` → Slack/Discord for captureError alerts. Setup (5 min):
  1. Discord → your server → channel `#framly-alarms` → ⚙️ → Integrations →
     Webhooks → New Webhook → Copy URL (`https://discord.com/api/webhooks/…`).
  2. Vercel → framly → Settings → Environment Variables → add
     `ERROR_WEBHOOK_URL` = that URL (Production) → redeploy.
  3. Test: `curl -X POST "$URL" -H 'Content-Type: application/json' -d '{"content":"test"}'`
     should post "test" in the channel.
  The sink body auto-adapts (`src/lib/observability.ts`): Discord `{content}`,
  Slack `{text}`, anything else raw JSON. Posts are throttled to 5/min per
  instance so an error storm can't flood the channel; the full stream is always
  in Vercel logs.
- External uptime ping (5 min, free): UptimeRobot → New Monitor → HTTP(s) →
  `https://framly.ch/api/health`, interval 5 min, alert on non-200. The health
  route returns 503 when Supabase is unreachable, so this catches both a dead
  deploy AND a broken database from OUTSIDE our infra (a Vercel-wide outage
  can't alert itself).
- Plausible analytics (`NEXT_PUBLIC_PLAUSIBLE_DOMAIN`)
- Google OAuth (client id + secret, Supabase provider config)
- Rename Vercel/GitHub projects to Framly if not done in Phases 0/5

## Package 2 deploy (order without an account)

Branch `feat/post-without-account`: visitors fill in the order first and sign up
at its end with a 6-digit email code; "Noch unklar" budget; generated title;
form funnel on the admin dashboard; info@ notice for every new order.

**Nothing here has been run.** It is the order for a later deploy, and every
step needs the owner's word. Order matters: database first (the new code needs
it, the live code works with it), then the auth emails, then the merge, then
the live check. No new Vercel env vars and no new cron (the existing lifecycle
cron purges funnel rows older than 180 days).

Secrets never go into this doc or the repo: DB password in
`~/framly-prod-db-password.txt`, Management API token in the macOS keychain
item "Supabase CLI", anon/service keys via
`npx supabase projects api-keys --project-ref grkqvvsovfxbvnddrlxz`.

### 1. Migrations — before the merge

The three migrations of the package, and only these:

| Migration | What it does | Live (old) code with it |
|---|---|---|
| `20261220120000_shoot_form_events` | new table for the form funnel; RLS on, no grants for anon/authenticated (only the service role writes). The same file also creates `admin_shoot_form_funnel(since)`, the funnel the admin dashboard shows (`stable`, `security definer`, EXECUTE for `service_role` only) | never reads or writes either |
| `20261220130000_shoot_budget_optional` | `budget_min_chf` / `budget_max_chf` nullable; the three old checks (`shoots_budget_min_chf_check`, `budget_range`, `shoots_budget_max_ceiling`) become one `shoots_budget_check`: both null, or both set with min > 0, max ≥ min, max ≤ 1'000'000 | always sends both budgets, which pass the same rules as before |
| `20261220140000_auth_email_account_state` | `auth_email_account_state(email)`, `security definer`, EXECUTE for `service_role` only | never calls it |

Why before the merge: the new code inserts funnel rows, reads the funnel
through `admin_shoot_form_funnel` (the dashboard shows zeros without it),
writes null budgets ("Noch unklar") and asks `auth_email_account_state`
before every code. Without the function
the send action cannot tell a new address from an existing one; it logs the
error and **sends no code**, so the visitor waits for nothing.

Run from a checkout of this branch that is linked to prod. The main checkout
is linked but on another branch; in the branch worktree link it once (it asks
for the DB password from `~/framly-prod-db-password.txt`):

```bash
npx supabase link --project-ref grkqvvsovfxbvnddrlxz
npx supabase migration list          # only the three 20261220… files are local-only
npx supabase db push --dry-run       # must list exactly the three files above
npx supabase db push                 # owner's word first
npx supabase migration list          # the three now show on the remote side
```

Stop and report instead of improvising if: the dry run lists anything else,
the CLI says remote versions are missing locally (do not `migration repair`),
or the push fails (for example on a constraint name). Never fix prod by hand.
`db push` never runs `seed.sql`.

### 2. Auth emails and settings — before the merge (Management API)

Production has **email confirmation ON**. A brand-new (or unconfirmed) address
therefore gets the **confirmation** template, a confirmed one the **magic
link** template. Both must show the code (`{{ .Token }}`); the confirmation
template must keep its existing `/auth/confirm` link (the `/register` flow
uses it). Both get the same code block and wording, so the email never tells
whether an account exists.

Needs `jq` (`brew install jq`). The full auth config response also carries
SMTP credentials: only ever print or save the fields named below.

```bash
REF=grkqvvsovfxbvnddrlxz
API="https://api.supabase.com/v1/projects/$REF/config/auth"
RAW=$(security find-generic-password -s "Supabase CLI" -w)
case "$RAW" in
  go-keyring-base64:*) TOKEN=$(printf %s "${RAW#go-keyring-base64:}" | base64 -d) ;;
  *) TOKEN=$RAW ;;
esac

# a) read the settings that matter
curl -s "$API" -H "Authorization: Bearer $TOKEN" | jq '{mailer_autoconfirm,
  mailer_otp_length, mailer_otp_exp, rate_limit_email_sent, smtp_max_frequency,
  rate_limit_otp, rate_limit_verify,
  security_update_password_require_reauthentication,
  mailer_notifications_password_changed_enabled, site_url, uri_allow_list,
  mailer_subjects_confirmation, mailer_subjects_magic_link}'

# b) back up the current templates (outside the repo)
curl -s "$API" -H "Authorization: Bearer $TOKEN" | jq '{mailer_subjects_confirmation,
  mailer_templates_confirmation_content, mailer_subjects_magic_link,
  mailer_templates_magic_link_content}' > ~/framly-auth-templates-backup-$(date +%Y%m%d).json
```

Check (field names as the GET returns them):

| Setting | Field | Must be | Why |
|---|---|---|---|
| Confirm email | `mailer_autoconfirm` | `false` (= ON) | as set at launch; decides which template a new address gets |
| OTP length | `mailer_otp_length` | `6` | the form takes exactly 6 digits. **Production had `8` on 2026-12-22**, so the PATCH below sets it; with 8 nobody could enter the code |
| OTP expiry | `mailer_otp_exp` | `3600` | the form says "Er gilt 1 Stunde", and a reload brings back the code field for 1 h (`CODE_VALID_MS`) |
| Emails per hour | `rate_limit_email_sent` | ≥ 30, ideally 60–100 within the Resend plan | one project-wide budget shared by register, password reset and the codes; when it is hit the form says so and offers info@ |
| Per-user email interval | `smtp_max_frequency` | ≤ 60 s | "Code erneut senden" opens after 60 s |
| Sign-ins / verifications per IP | `rate_limit_otp`, `rate_limit_verify` | note them | the codes are sent and checked from server actions, so GoTrue sees Vercel's IPs, shared by all visitors (password logins already work this way); raise them if "Limit erreicht" shows up under real traffic |
| Secure password change | `security_update_password_require_reauthentication` | note it | if ON, `updateUser({ password })` needs a sign-in younger than 24 h; see below |
| "Password changed" email | `mailer_notifications_password_changed_enabled` | note it | if ON, a brand-new account gets a "your password was changed" email seconds after it sets its first password in the order form. Harmless but confusing; the owner decides whether to turn it off (not part of the PATCH below) |
| Redirects | `site_url`, `uri_allow_list` | `site_url` = `https://framly.ch`, or `uri_allow_list` covers `https://framly.ch/**` | the code email's link leads back to `<NEXT_PUBLIC_SITE_URL>/<locale>/shoots/new` (`emailRedirectTo`; Vercel's `NEXT_PUBLIC_SITE_URL` must be `https://framly.ch`). GoTrue accepts a redirect on the Site URL's host or on the allow-list; anything else silently falls back to the Site URL, and the link does not reach the order: a brand-new address then lands on `/<locale>/reset-password` ("Passwort festlegen", without the order), an existing client on the landing page. If neither holds, add `https://framly.ch/**` to `uri_allow_list` in the same PATCH |

**GoTrue version.** Read it with
`curl -s "https://$REF.supabase.co/auth/v1/health" -H "apikey: <anon key>"`.
Production ran **v2.200.0** on 2026-12-22; the CLI cache of the linked
checkout (`supabase/.temp/gotrue-version`) said v2.195.0 and was wrong, so
always ask the health endpoint. The send/verify/password logic was checked
locally on v2.195.0, v2.197 and v2.200.0. It matters because the code relies on three
GoTrue behaviours: an admin password change deletes a pending code (so a new
address gets its random password and `needs_password` flag *before* the code
is sent); a code sign-in on an unconfirmed address uses the confirmation
template; and an admin password change ends all sessions (so the first
password is set with the user's own fresh session, `updateUser`, right after
the code sign-in). A different version is not a blocker, but the live check in
step 4 is the proof: if a fresh address does not get a working code or the
password step fails, roll back.

**Secure password change.** If ON, the password step still works (the code
sign-in is seconds old). Only a visitor who leaves the password step and comes
back more than 24 h later on the same session gets a generic error; "Passwort
vergessen" gets them in. Leave the setting as it is.

Compose, commit, then apply — in this order. The PATCH below reads the two
files from the checkout, so they must be the committed, reviewed versions:

1. Confirmation: take the current prod HTML from the backup and insert the
   block between `<!-- CODE BLOCK -->` and `<!-- /CODE BLOCK -->` from
   `supabase/templates/confirmation.html` above the existing link. Keep the
   existing `/auth/confirm` link (the `/register` flow uses it, and its
   `next={{ .RedirectTo }}` now brings an order-form visitor back to the
   form). Word it code first: the code is the main way, the link only
   "Oder bestätige deine E-Mail mit dem Link" below it, as in the local file.
   The link and the code are the same one-time token: whichever is used
   first uses up the other. The text names both cases ("Du erstellst einen
   Auftrag?" → code, "Du hast dich registriert?" → button), because
   `/register` sends this email too and has no field for a code.
2. Magic link: the same code block in the same Framly layout, **without a
   link**. On 2026-12-22 production still had Supabase's English default
   here ("Your sign-in link", `{{ .ConfirmationURL }}`, no code). That link
   goes through Supabase's own verify page, would use up the code and not
   sign the client in. Only the order form sends this email.
3. Save them as `supabase/templates/prod/confirmation.html` and
   `supabase/templates/prod/magic_link.html` (templates hold no secrets),
   commit and push them to the PR branch, and let the owner review them in
   the PR. Only after that, from that same checkout (`git status` clean,
   `git log -1` shows the template commit):
4. Subjects (as in local `supabase/config.toml`): confirmation
   "Bestätige deine E-Mail · Dein Framly-Code", magic link "Dein Framly-Code".
5. PATCH only what changes. The check on 2026-12-22 found only the OTP
   length off (expiry 3600, 100 emails per hour, 60 s interval, Site URL and
   allow-list were right). Add other fields only if a new check finds them
   off.

```bash
jq -n --rawfile c supabase/templates/prod/confirmation.html \
      --rawfile m supabase/templates/prod/magic_link.html '{
  mailer_otp_length: 6,
  mailer_subjects_confirmation: "Bestätige deine E-Mail · Dein Framly-Code",
  mailer_templates_confirmation_content: $c,
  mailer_subjects_magic_link: "Dein Framly-Code",
  mailer_templates_magic_link_content: $m
}' > ~/framly-auth-patch.json
curl -s -X PATCH "$API" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data @"$HOME/framly-auth-patch.json" \
  | jq '{mailer_subjects_confirmation, mailer_subjects_magic_link,
         mailer_otp_length, mailer_otp_exp, rate_limit_email_sent}'
rm ~/framly-auth-patch.json
```

Then GET again (step a) and compare. The live site keeps working throughout:
`/register` confirmation emails now also show a code, which is harmless.

### 3. Merge

Merge the PR on GitHub (merge commit, as usual; `gh` account **Hadiademi**).
Vercel deploys `main` (fra1); wait until the deployment is Ready. Note the
merge commit SHA for a rollback.

### 4. Live check on https://framly.ch (private window, phone too)

**Do not publish test orders casually:** every new open order notifies the
matching real photographers (`notify_matching_photographers`). Stop before
"Auftrag veröffentlichen" unless the owner decides to publish one; if so,
cancel it right away. Delete test accounts afterwards.

- [ ] **Real code email, fresh address** you control (e.g. a new
      plus-address): order form → step 4 "Konto" → "Code senden". The email
      arrives from noreply@framly.ch, the subject mentions the code, the body
      shows the 6-digit code (and still the confirm link). Enter it → the
      "Passwort festlegen" step appears → set a password → stop here.
- [ ] **Tap the link instead of typing the code.** Another fresh address,
      on the phone: order form → "Code senden" → in the mail app tap the
      confirm link in the email instead of typing the code. It opens
      `https://framly.ch/<locale>/shoots/new` with the order and the
      "Passwort festlegen" step inside the order form. Check the URL: if it
      is `/<locale>/reset-password` (a page with only a password field and
      no order) or the landing page, the allow-list check in step 2 was
      missed. If the mail
      app opened its own in-app browser, go back to the form tab: typing the
      code now says the link used it up and to request a new one, and a new
      code works. Stop before publishing.
- [ ] **Google** from the account step: fill the order, step 4 → "Mit Google
      fortfahren" → back on `/…/shoots/new` with the order, ready to publish.
      While the Google OAuth app is still in "Testing", only Google accounts
      listed as test users can sign in.
- [ ] **Photographer email:** a photographer account's address you control →
      code → "Du bist als Fotograf:in angemeldet", no publish button, no order.
- [ ] **Admin dashboard** `/de/admin` → section "Auftragsformular": the steps
      just walked show up in the counts (Schritt 1–3, Konto-Schritt, Code
      gesendet, Code bestätigt).
- [ ] **info@ notice:** with the first published order (real, or a test the
      owner chose to publish) info@framly.ch receives "Neuer Auftrag: <Titel>"
      with type, place, date, budget (or "offen"), client name and email, and
      the link.
- [ ] Vercel logs and the Discord alerts show no new errors from
      `shoot-account.*` or the new-order notice.

### Rollback

Revert the merge commit on `main` (`git revert -m 1 <merge sha>`, push) and
let Vercel redeploy; for an instant switch first Promote the previous
deployment in Vercel, then still revert in git so the next push does not bring
the package back. **The migrations stay** — no down migration:

- `shoot_form_events` is a table only the new code uses; RLS on and no grants,
  so it simply stays (it can stay empty).
- The budget change only relaxes `NOT NULL`; the combined check keeps the old
  rules for every row with a budget, and the old code always sends one.
  Orders posted with "Noch unklar" while the package was live have null
  budgets. As observed in the code at `47b09260` (the base of this package),
  the old code then:
  - shows such an order's budget as "CHF 0 – 0" (no error, just wrong);
  - leaves it out of the `/shoots` list whenever a photographer filters by
    budget (its filter compares the budget, and null never matches);
  - makes its client enter a budget before an edit can be saved.

  List them (read only) with
  `select id, title, created_at from public.shoots where budget_min_chf is null;`
  and tell those clients if needed. Never invent budgets for them.
- `auth_email_account_state` and `admin_shoot_form_funnel` are
  service-role-only functions the old code never calls.
- Accounts created through the code stay normal client accounts. One that never
  set its first password has a random one; "Passwort vergessen" gets it in
  (the old code ignores the `needs_password` flag, and its `/auth/confirm`
  no longer sends such an account to choose a password).
- The code block in the auth emails and the 6-digit length are harmless for
  the old code (it only uses links); restore them from
  `~/framly-auth-templates-backup-<date>.json` only if wanted.

### Known limitations (accepted, say so in the PR)

- **Unconfirmed `/register` signups (R8).** When a visitor asks for a code
  for an address that has an unconfirmed `/register` signup, that account's
  password is replaced by a random one at the send, so a password someone
  else chose can never log in. The real owner of a merely unconfirmed signup
  then needs "Passwort vergessen" (or sets one after the code).
- **A pre-claimed address keeps its role (R9).** If someone else
  registered the address before (unconfirmed), the account keeps that
  registration's role; nobody gains access (the inbox owner holds the code).
  A client account's name is replaced by the one typed in the form when the
  first password is set. The admin fixes the role on request.
- **Left the form at the code, then registered on `/register` (I4).** The
  form created the account at the send (random password, client role). A
  later `/register` with the same address does not update it (GoTrue keeps
  an existing unconfirmed user as it is): its confirmation link now leads to
  "Passwort festlegen" (the reset-password page, explaining why), so the
  person sets the password they wanted. The role chosen on `/register` is
  still lost: a photographer who first tried the order form ends up with a
  client account. The admin changes the role on request, as for R9.

### Production-like local run (R18)

Before the PR the two order-form specs run on local GoTrue pinned to the
production version, with email confirmations ON (scratch config, not
committed, restored afterwards):

- GoTrue version: v2.195.0, then again on v2.200.0, the version production
  really runs (pinned via `supabase/.temp/gotrue-version`, confirmed by
  `/auth/v1/health`).
- `enable_confirmations = true`: on (`/auth/v1/settings` reported
  `mailer_autoconfirm: false`).
- `e2e/post-without-account.spec.ts`: 13 passed.
- `e2e/shoot-wizard.spec.ts`: 4 passed.

Two earlier attempts in the same session each failed two tests on local
limits only, not on the GoTrue version: the sign-in limit ("Limit erreicht.")
and the order form's own per-email code limit (5 per hour, kept in the
memory of the long-running local dev server, so a stack restart does not
reset it; the seed client and photographer get a code in every run). GoTrue
logged no 429. After the windows cleared, one run passed all 17. Wait
between full runs; do not change the limits.

---

## Release: account and storage hardening (`fix/account-security`)

One migration, `20261222120000_storage_select_own_folder.sql` (one SELECT
policy on `storage.objects`: signed-in users see the files in their own
folder). It and the code do not depend on each other; push the migration
first. No auth settings, templates or environment variables change.

1. **Migration** (owner's word first), from this branch's checkout, linked to
   prod: `npx supabase db push --dry-run` must list exactly that one file,
   then `npx supabase db push`, then `npx supabase migration list`.
2. **Merge** the PR (merge commit, `gh` account **Hadiademi**), wait for the
   Vercel deployment.
3. **Live check:** `/de/login` and `/de/register` still show "Mit Google
   fortfahren" (`NEXT_PUBLIC_GOOGLE_AUTH` is `1` in Vercel; the login page now
   really follows it). A normal registration with an address you control:
   link in the email → signed in, no password step.
4. **Files of images removed earlier** are still in the buckets. Count them
   (changes nothing), then delete with the owner's word. Deleting cannot be
   undone:

```bash
export SUPABASE_URL=https://grkqvvsovfxbvnddrlxz.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=…   # npx supabase projects api-keys; never commit or print
node scripts/clean-orphan-images.mjs                    # count
node scripts/clean-orphan-images.mjs --delete=<count>   # exactly the count above
```

   Files younger than 24 hours are left alone. "referenced but missing" should
   be 0; anything else means pages point at files that are gone, so look into
   it before deleting.

**Rollback:** revert the merge commit and push. The policy can stay: it only
lets owners see their own files. Accounts that registered twice before
confirming keep `needs_password` until they choose a password; the version
before this one handles that state too.
