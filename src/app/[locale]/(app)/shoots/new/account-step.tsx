"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useLocale, useTranslations } from "next-intl";
import type { z } from "zod";
import { Link, useRouter } from "@/i18n/navigation";
import { sendShootCode, verifyShootCode } from "@/lib/actions/shoot-account";
import { CONTACT_EMAIL } from "@/lib/contact";
import { pendingCodeSentAt, type DraftAccount } from "@/lib/shoot-draft";
import { errorKey } from "@/lib/error-messages";
import { useShootFormTracking } from "@/lib/use-shoot-form-tracking";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { sendShootCodeSchema } from "@/lib/validation/shoot-account";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { Spinner } from "@/components/ui/spinner";
import { GoogleButton } from "@/components/google-button";

/** "Code erneut senden" stays off this long after every send. */
export const RESEND_COOLDOWN_MS = 60_000;

const detailsSchema = sendShootCodeSchema.pick({
  displayName: true,
  email: true,
  acceptTerms: true,
  website: true,
});
type Details = z.infer<typeof detailsSchema>;

/** The account part of a restored draft, and when it was restored. */
export type RestoredAccount = { account: DraftAccount; now: number };

export type VerifiedAccount = {
  role: "client" | "photographer";
  needsPassword: boolean;
  email: string;
  /** The name as last typed for this address (goes with the first password). */
  name: string;
};

type Message = { tone: "error" | "info"; content: ReactNode };

// Same look as the order form fields; 16px so iOS never zooms on focus.
const inputClass =
  "w-full border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-mute-2 transition-colors focus:border-ink focus:outline-none";
const primaryButton =
  "press inline-flex w-full items-center justify-center gap-2 bg-ink px-7 py-3.5 text-sm font-medium text-paper disabled:opacity-50 sm:w-auto";
const secondaryButton =
  "press inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline underline-offset-4 hover:text-accent disabled:text-mute disabled:no-underline";

/**
 * Last step of the order form for visitors: name, email and terms, then a
 * 6-digit code from the email. The answers never tell whether the email
 * already has an account (sendShootCode answers the same for every case).
 * After a correct code the visitor is signed in and `onVerified` decides what
 * comes next (password, publish, or the photographer message).
 *
 * Name, email and when the code was sent go into the order draft
 * (`onDraftChange`): phones often reload the tab after the switch to the mail
 * app, and a reload within the code's hour comes back to the code field with
 * the countdown still running.
 */
export default function AccountStep({
  onVerified,
  restored,
  onDraftChange,
  googleEnabled,
  onBeforeGoogle,
}: {
  onVerified: (account: VerifiedAccount) => void | Promise<void>;
  restored: RestoredAccount | null;
  onDraftChange: (account: DraftAccount) => void;
  googleEnabled: boolean;
  /** Saves the draft and its photos before the page leaves for Google. */
  onBeforeGoogle: () => Promise<unknown>;
}) {
  const t = useTranslations("shootAccount");
  const tAuth = useTranslations("auth");
  const tErr = useTranslations("errors");
  const validationMessage = useValidationMessage();
  const locale = useLocale() as "de" | "fr" | "en";
  const router = useRouter();
  const trackForm = useShootFormTracking();

  // A code sent less than an hour ago (restored draft) still works: back to
  // the code field for it.
  const restoredCodeAt = restored ? pendingCodeSentAt(restored.account, restored.now) : null;
  const [phase, setPhase] = useState<"details" | "code">(
    restoredCodeAt !== null ? "code" : "details"
  );
  // What the last successful send went to, and when (drives the countdown).
  const [sent, setSent] = useState<{ details: Details; at: number } | null>(() =>
    restored && restoredCodeAt !== null
      ? {
          details: {
            displayName: restored.account.name,
            email: restored.account.email,
            acceptTerms: true,
            website: "",
          },
          at: restoredCodeAt,
        }
      : null
  );
  const [now, setNow] = useState(restored?.now ?? 0);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "resend" | "verify" | null>(null);
  // Blocks a second request before the disabled state has rendered (double
  // click / double tap).
  const inFlight = useRef(false);
  const [message, setMessage] = useState<Message | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const focusOnPhase = useRef(false);

  const {
    register,
    handleSubmit,
    setFocus,
    control,
    formState: { errors },
  } = useForm<Details>({
    resolver: localizedZodResolver(detailsSchema),
    defaultValues: {
      displayName: restored?.account.name ?? "",
      email: restored?.account.email ?? "",
      // Accepted when the restored code was sent, as before the reload.
      acceptTerms: (restoredCodeAt !== null) as true,
      website: "",
    },
  });

  // Keep the draft's account part current: what the code was sent to while
  // on the code field, else what is typed (with the send time only if the
  // typed address is the one the code went to).
  const [typedName, typedEmail] = useWatch({ control, name: ["displayName", "email"] });
  const reportDraft = useEffectEvent((account: DraftAccount) => onDraftChange(account));
  useEffect(() => {
    if (phase === "code" && sent) {
      reportDraft({
        name: sent.details.displayName,
        email: sent.details.email,
        codeSentAt: sent.at,
      });
      return;
    }
    const email = typedEmail ?? "";
    reportDraft({
      name: typedName ?? "",
      email,
      codeSentAt:
        sent && sent.details.email === email.trim().toLowerCase() ? sent.at : null,
    });
  }, [phase, sent, typedName, typedEmail]);

  useEffect(() => {
    trackForm("account");
  }, [trackForm]);

  const remaining = sent
    ? Math.max(0, Math.ceil((sent.at + RESEND_COOLDOWN_MS - now) / 1000))
    : 0;
  const coolingDown = remaining > 0;
  useEffect(() => {
    if (!coolingDown) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [coolingDown]);

  // The email also has a link with the same one-time token as the code. If
  // the visitor tapped it in this browser (another tab), this tab has a
  // session now: on coming back, ask the server again so the form goes on
  // (password, publish, or the photographer message) instead of waiting for
  // a code that is used up. router.refresh keeps the form and its state.
  useEffect(() => {
    if (phase !== "code") return;
    function onVisible() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [phase, router]);

  // Moving between the two phases replaces the focused button; put focus on
  // the field the visitor needs next instead of letting it drop to <body>.
  useEffect(() => {
    if (!focusOnPhase.current) return;
    focusOnPhase.current = false;
    if (phase === "code") codeInput.current?.focus();
    else setFocus("email");
  }, [phase, setFocus]);

  function showPhase(next: "details" | "code") {
    focusOnPhase.current = true;
    setPhase(next);
  }

  const genericError: Message = { tone: "error", content: tErr("generic") };
  const resendLimit: Message = { tone: "info", content: t("resendLimit") };

  async function send(details: Details, mode: "send" | "resend") {
    if (inFlight.current) return;
    if (mode === "send" && coolingDown && sent?.details.email === details.email) {
      // Back from "E-Mail ändern" without changing it: the code just sent
      // still works, and asking again this soon would only be refused. A
      // corrected name is kept (it goes with the first password).
      setSent({ ...sent, details });
      setMessage(resendLimit);
      showPhase("code");
      return;
    }
    inFlight.current = true;
    setBusy(mode);
    setMessage(null);
    try {
      const result = await sendShootCode({ ...details, acceptTerms: true, locale });
      if (!result.ok) {
        if (result.error !== "limit_reached") {
          setMessage({ tone: "error", content: tErr(errorKey(result.error)) });
        } else if (mode === "resend" || sent?.details.email === details.email) {
          // Too soon for another code to this address: the one already in
          // the inbox still works, so go (back) to the code field (with the
          // name as now typed).
          if (sent) setSent({ ...sent, details: { ...sent.details, displayName: details.displayName } });
          setMessage(resendLimit);
          if (mode === "send") showPhase("code");
        } else {
          setMessage({
            tone: "error",
            content: t.rich("sendLimit", {
              email: CONTACT_EMAIL,
              mail: (chunks) => (
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-medium text-ink underline underline-offset-2"
                >
                  {chunks}
                </a>
              ),
            }),
          });
        }
        return;
      }
      const at = Date.now();
      setSent({ details, at });
      setNow(at);
      setCode("");
      trackForm("code_sent");
      if (mode === "send") showPhase("code");
      else setMessage({ tone: "info", content: t("resent") });
    } catch {
      setMessage(genericError);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function verify() {
    if (!sent || inFlight.current) return;
    if (!/^\d{6}$/.test(code)) {
      setMessage({ tone: "error", content: t("codeFormat") });
      codeInput.current?.focus();
      return;
    }
    inFlight.current = true;
    setBusy("verify");
    setMessage(null);
    try {
      const result = await verifyShootCode({ email: sent.details.email, code });
      if (!result.ok) {
        setMessage({
          tone: "error",
          content:
            result.error === "limit_reached"
              ? t("verifyLimit")
              : result.error === "invalid_code"
                ? // The link in the email uses up this code too.
                  t("codeInvalid")
                : tErr(errorKey(result.error)),
        });
        return;
      }
      trackForm("code_ok");
      await onVerified({
        role: result.role,
        needsPassword: result.needsPassword,
        email: sent.details.email,
        name: sent.details.displayName,
      });
    } catch {
      setMessage(genericError);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  const messageBox = (
    <p
      id="account-message"
      data-testid="account-message"
      aria-live="polite"
      className={`text-[14px] leading-relaxed break-words ${
        message?.tone === "error" ? "text-accent" : "text-mute"
      } ${message ? "" : "sr-only"}`}
    >
      {message?.content}
    </p>
  );

  if (phase === "details") {
    return (
      <form
        onSubmit={(e) => handleSubmit((details) => send(details, "send"))(e)}
        noValidate
        className="relative flex flex-col gap-5"
      >
        <p className="text-[15px] leading-relaxed text-mute">{t("intro")}</p>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="account-name" className="label text-mute">
            {t("name")}
          </label>
          <input
            id="account-name"
            data-testid="account-name"
            type="text"
            autoComplete="name"
            {...register("displayName")}
            className={inputClass}
          />
          {errors.displayName && (
            <p className="text-[13px] text-accent break-words">
              {validationMessage(errors.displayName)}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="account-email" className="label text-mute">
            {tAuth("email")}
          </label>
          <input
            id="account-email"
            data-testid="account-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={tAuth("emailPlaceholder")}
            {...register("email")}
            className={inputClass}
          />
          {errors.email && (
            <p className="text-[13px] text-accent break-words">
              {validationMessage(errors.email)}
            </p>
          )}
        </div>

        {/* Honeypot: people never see or reach it; bots fill it in. A filled
            one looks like a normal send (code step) but nothing is sent. */}
        <div className="absolute -left-[10000px] top-0 h-px w-px overflow-hidden">
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            {...register("website")}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="flex items-start gap-2.5 text-[14px] text-mute">
            <input
              type="checkbox"
              data-testid="account-accept-terms"
              {...register("acceptTerms")}
              className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
            />
            <span>
              {tAuth.rich("termsAgree", {
                agb: (chunks) => (
                  <Link
                    href="/agb"
                    target="_blank"
                    className="text-ink underline underline-offset-2"
                  >
                    {chunks}
                  </Link>
                ),
                privacy: (chunks) => (
                  <Link
                    href="/datenschutz"
                    target="_blank"
                    className="text-ink underline underline-offset-2"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>
          {errors.acceptTerms && (
            <p className="text-[13px] text-accent">{tAuth("errorAcceptTerms")}</p>
          )}
        </div>

        {messageBox}

        <button
          type="submit"
          data-testid="account-send-code"
          disabled={busy !== null}
          aria-busy={busy === "send" || undefined}
          className={primaryButton}
        >
          {t("sendCode")}
          {busy === "send" && <Spinner className="h-[18px] w-[18px]" />}
        </button>

        {googleEnabled && (
          <>
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="label text-mute-2">{tAuth("orDivider")}</span>
              <span className="h-px flex-1 bg-line" />
            </div>
            <GoogleButton
              // The account's role (GoogleButton prop), not an ARIA role.
              // eslint-disable-next-line jsx-a11y/aria-role
              role="client"
              next={`/${locale}/shoots/new`}
              onBeforeRedirect={onBeforeGoogle}
            />
            <p className="text-center text-[12px] text-mute-2">{tAuth("googleConsent")}</p>
          </>
        )}
      </form>
    );
  }

  const email = sent?.details.email ?? "";
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="text-[15px] leading-relaxed text-ink">
          {t.rich("codeSentTo", {
            email,
            strong: (chunks) => (
              <strong className="font-semibold break-all">{chunks}</strong>
            ),
          })}
        </p>
        <p className="text-[14px] text-mute">{t("spamHint")}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
        noValidate
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="account-code" className="label text-mute">
            {t("codeLabel")}
          </label>
          <input
            ref={codeInput}
            id="account-code"
            data-testid="account-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            aria-describedby="account-message"
            aria-invalid={message?.tone === "error" || undefined}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${inputClass} tabular max-w-[16rem] text-2xl tracking-[0.4em]`}
          />
        </div>

        {messageBox}

        <button
          type="submit"
          data-testid="account-verify"
          disabled={busy !== null}
          aria-busy={busy === "verify" || undefined}
          className={primaryButton}
        >
          {t("verify")}
          {busy === "verify" && <Spinner className="h-[18px] w-[18px]" />}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <button
          type="button"
          data-testid="account-resend"
          disabled={busy !== null || coolingDown}
          onClick={() => sent && send(sent.details, "resend")}
          className={secondaryButton}
        >
          {coolingDown ? t("resendIn", { seconds: remaining }) : t("resend")}
        </button>
        <button
          type="button"
          data-testid="account-change-email"
          disabled={busy !== null}
          onClick={() => {
            setMessage(null);
            setCode("");
            showPhase("details");
          }}
          className={secondaryButton}
        >
          {t("changeEmail")}
        </button>
      </div>
    </div>
  );
}
