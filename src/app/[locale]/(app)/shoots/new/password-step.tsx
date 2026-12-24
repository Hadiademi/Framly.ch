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
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";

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
      className="flex flex-col gap-6"
    >
      <p className="max-w-[36em] text-mute">{t("passwordIntro")}</p>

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

      <PasswordField
        id="account-password"
        data-testid="account-password"
        autoComplete="new-password"
        label={tAuth("passwordRule")}
        error={validationMessage(errors.password)}
        {...register("password")}
      />

      {serverError && (
        <p data-testid="account-password-error" role="alert" className="text-accent">
          {serverError}
        </p>
      )}

      <Button type="submit" size="lg" data-testid="account-publish" pending={busy}>
        {t("publish")}
      </Button>
    </form>
  );
}
