"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { setInitialPassword } from "@/lib/actions/shoot-account";
import { errorKey } from "@/lib/error-messages";
import { useShootFormTracking } from "@/lib/use-shoot-form-tracking";
import { localizedZodResolver } from "@/lib/validation/resolver";
import {
  initialPasswordSchema,
  type InitialPasswordInput,
} from "@/lib/validation/shoot-account";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { Spinner } from "@/components/ui/spinner";

/**
 * First password of an account created through the email code (same rule as
 * the register form). Publishing is refused until it is set, so the button
 * sets it and then publishes in one go.
 */
export default function PasswordStep({
  email,
  displayName,
  publishing,
  onPasswordSet,
}: {
  /** For password managers; unknown after a reload. */
  email: string | null;
  /** The name as last typed on the account step; unknown after a reload. */
  displayName: string | null;
  publishing: boolean;
  onPasswordSet: () => Promise<void>;
}) {
  const t = useTranslations("shootAccount");
  const tAuth = useTranslations("auth");
  const tErr = useTranslations("errors");
  const validationMessage = useValidationMessage();
  const trackForm = useShootFormTracking();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  // Blocks a second request before the disabled state has rendered.
  const inFlight = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<InitialPasswordInput>({
    resolver: localizedZodResolver(initialPasswordSchema),
    defaultValues: { password: "" },
  });

  async function onSubmit({ password }: InitialPasswordInput) {
    if (inFlight.current || publishing) return;
    inFlight.current = true;
    setServerError(null);
    try {
      const result = await setInitialPassword({
        password,
        ...(displayName ? { displayName } : {}),
      });
      // "forbidden" = no password is owed any more (set by an earlier try
      // whose publish failed): go on and publish.
      if (!result.ok && result.error !== "forbidden") {
        setServerError(
          result.error === "invalid_input"
            ? t("passwordRejected")
            : tErr(errorKey(result.error))
        );
        return;
      }
      // Counted once the password is really set ("Passwort gesetzt").
      if (result.ok) trackForm("password");
      await onPasswordSet();
    } catch {
      setServerError(tErr("generic"));
    } finally {
      inFlight.current = false;
    }
  }

  const busy = isSubmitting || publishing;

  return (
    <form
      onSubmit={(e) => handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-5"
    >
      <p className="text-[15px] leading-relaxed text-mute">{t("passwordIntro")}</p>

      {/* Lets password managers store the new password under the right
          account. */}
      {email && (
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={email}
          readOnly
          hidden
        />
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-password" className="label text-mute">
          {tAuth("password")}
        </label>
        <div className="relative">
          <input
            id="account-password"
            data-testid="account-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder={tAuth("passwordPlaceholder")}
            {...register("password")}
            className="w-full border border-line bg-surface px-4 py-3 pr-12 text-base text-ink placeholder:text-mute-2 transition-colors focus:border-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? tAuth("hidePassword") : tAuth("showPassword")}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex min-h-[44px] w-11 items-center justify-center text-mute transition-colors hover:text-ink"
          >
            <EyeIcon off={showPassword} />
          </button>
        </div>
        {errors.password && (
          <p className="text-[13px] text-accent break-words">
            {validationMessage(errors.password)}
          </p>
        )}
      </div>

      {serverError && (
        <p data-testid="account-password-error" role="alert" className="text-[14px] text-accent">
          {serverError}
        </p>
      )}

      <button
        type="submit"
        data-testid="account-publish"
        disabled={busy}
        aria-busy={busy || undefined}
        className="press inline-flex w-full items-center justify-center gap-2 bg-ink px-7 py-3.5 text-sm font-medium text-paper disabled:opacity-50 sm:w-auto sm:self-start"
      >
        {t("publish")}
        {busy && <Spinner className="h-[18px] w-[18px]" />}
      </button>
    </form>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {off ? (
        <>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </>
      ) : (
        <>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}
