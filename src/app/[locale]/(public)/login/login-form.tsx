"use client";

import { useForm } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Field } from "@/components/kit/field";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";
import { loginAction } from "@/lib/actions/auth";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { errorKey } from "@/lib/error-messages";
import { useState } from "react";

/** `next` is where to go on to, a path of this app without its locale. */
export default function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const validationMessage = useValidationMessage();
  const tErr = useTranslations("errors");
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: localizedZodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    const result = await loginAction(values);
    if (result.ok) {
      router.push(next);
      router.refresh();
    } else {
      setServerError(tErr(errorKey(result.error)));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Field
        id="login-email"
        data-testid="login-email"
        type="email"
        autoComplete="email"
        label={t("email")}
        placeholder={t("emailPlaceholder")}
        error={validationMessage(errors.email)}
        {...register("email")}
      />
      <PasswordField
        id="login-password"
        data-testid="login-password"
        autoComplete="current-password"
        label={t("password")}
        error={validationMessage(errors.password)}
        {...register("password")}
      />
      {serverError && (
        <p role="alert" className="text-accent">
          {serverError}
        </p>
      )}
      <Button type="submit" size="lg" data-testid="login-submit" pending={isSubmitting}>
        {t("submitLogin")}
      </Button>
    </form>
  );
}
