"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useGo } from "@/lib/use-go";
import { AuthNotice } from "@/components/auth-shell";
import { linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";
import { createClient } from "@/lib/supabase/client";
import { updatePasswordAction } from "@/lib/actions/auth";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/validation/auth";

export default function ResetPasswordForm() {
  const t = useTranslations("auth");
  const validationMessage = useValidationMessage();
  const { go, going } = useGo();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // The recovery link (via /auth/callback) established a session. If there is
  // none, the link was invalid or expired.
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(!!data.session);
    });
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: localizedZodResolver(resetPasswordSchema),
  });

  async function onSubmit(values: ResetPasswordInput) {
    setServerError(null);
    const result = await updatePasswordAction(values).catch(() => null);
    if (!result?.ok) {
      setServerError(t("genericError"));
      return;
    }
    // The recovery session is now a normal authenticated session — send the
    // user straight into the app rather than forcing a re-login. The toast
    // provider there is a different layout's, so the confirmation rides along
    // as ?flash= (see FlashToast).
    go("/home?flash=passwordUpdated");
  }

  if (hasSession === false) {
    return (
      <AuthNotice tone="error">
        {t("resetLinkInvalid")}{" "}
        <Link href="/forgot-password" className={linkClass}>
          {t("newLink")}
        </Link>
      </AuthNotice>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <PasswordField
        id="reset-password"
        data-testid="reset-password"
        autoComplete="new-password"
        label={t("passwordRule")}
        error={validationMessage(errors.password)}
        {...register("password")}
      />
      {serverError && (
        <p role="alert" className="text-accent">
          {serverError}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        data-testid="reset-submit"
        disabled={hasSession === null}
        pending={isSubmitting || going}
      >
        {t("updatePassword")}
      </Button>
    </form>
  );
}
