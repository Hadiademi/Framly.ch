"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useTranslations } from "next-intl";
import { AuthNotice } from "@/components/auth-shell";
import { Field } from "@/components/kit/field";
import { Button } from "@/components/ui/button";
import { forgotPasswordAction } from "@/lib/actions/auth";
import { errorKey } from "@/lib/error-messages";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validation/auth";

export default function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const validationMessage = useValidationMessage();
  const tErr = useTranslations("errors");
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: localizedZodResolver(forgotPasswordSchema),
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setServerError(null);
    const result = await forgotPasswordAction(values);
    if (!result.ok) {
      setServerError(tErr(errorKey(result.error)));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return <AuthNotice testId="reset-sent">{t("resetEmailSent")}</AuthNotice>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Field
        id="forgot-email"
        data-testid="forgot-email"
        type="email"
        autoComplete="email"
        label={t("email")}
        placeholder={t("emailPlaceholder")}
        error={validationMessage(errors.email)}
        {...register("email")}
      />
      {serverError && (
        <p role="alert" className="text-accent">
          {serverError}
        </p>
      )}
      <Button type="submit" size="lg" data-testid="forgot-submit" pending={isSubmitting}>
        {t("sendResetLink")}
      </Button>
    </form>
  );
}
