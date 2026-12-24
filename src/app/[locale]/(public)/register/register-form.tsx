"use client";

import { useForm, useWatch } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { registerAction } from "@/lib/actions/auth";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { errorKey } from "@/lib/error-messages";
import { AuthShell } from "@/components/auth-shell";
import { GoogleButton } from "@/components/google-button";
import { Segments } from "@/components/kit/choice";
import { Field } from "@/components/kit/field";
import { TextLink, Title } from "@/components/kit/text";
import { TermsCheck } from "@/components/terms-check";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";
import type { AuthMapDot } from "@/lib/auth-map";
import { GOOGLE_AUTH_ENABLED } from "@/lib/google-auth";
import { track } from "@/lib/track";
import { useState } from "react";

export default function RegisterForm({
  defaultRole,
  dots,
}: {
  defaultRole: RegisterInput["role"];
  dots: { photographers: AuthMapDot[]; shoots: AuthMapDot[] };
}) {
  const t = useTranslations("auth");
  const validationMessage = useValidationMessage();
  const tErr = useTranslations("errors");
  const locale = useLocale() as RegisterInput["locale"];
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: localizedZodResolver(registerSchema),
    defaultValues: {
      role: defaultRole,
      locale,
      acceptTerms: false as unknown as true,
    },
  });

  const role = useWatch({ control, name: "role" });
  const photographs = role === "photographer";
  // Each side sees the other one: photographers by day, open shoots by night.
  const shown = photographs ? dots.shoots : dots.photographers;

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    const result = await registerAction({ ...values, locale });
    if (result.ok) {
      track("signup");
      // Always land on the login page. `registered` = account is ready to use;
      // `confirm` = email confirmation is required first.
      router.push(result.session ? "/login?registered=1" : "/login?confirm=1");
      router.refresh();
    } else {
      setServerError(tErr(errorKey(result.error)));
    }
  }

  return (
    <AuthShell
      dots={shown}
      night={photographs}
      label={
        shown.length > 0 ? t(photographs ? "mapShoots" : "mapPhotographers") : undefined
      }
    >
      <Title second={t(photographs ? "photographerSecond" : "clientSecond")}>
        {t(photographs ? "photographerTitle" : "clientTitle")}
      </Title>
      <Segments
        testId="register-role"
        className="flex! [&>*]:flex-1"
        label={t("roleQuestion")}
        value={role}
        choices={[
          { value: "client", label: t("roleClientChoice") },
          { value: "photographer", label: t("rolePhotographerChoice") },
        ]}
        onPick={(value) => setValue("role", value as RegisterInput["role"])}
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          id="register-displayName"
          data-testid="register-displayName"
          autoComplete="name"
          label={t(photographs ? "displayName" : "name")}
          placeholder={photographs ? undefined : t("namePlaceholder")}
          error={validationMessage(errors.displayName)}
          {...register("displayName")}
        />
        <Field
          id="register-email"
          data-testid="register-email"
          type="email"
          autoComplete="email"
          label={t("email")}
          placeholder={t("emailPlaceholder")}
          error={validationMessage(errors.email)}
          {...register("email")}
        />
        <PasswordField
          id="register-password"
          data-testid="register-password"
          autoComplete="new-password"
          label={t("passwordRule")}
          error={validationMessage(errors.password)}
          {...register("password")}
        />
        <TermsCheck
          data-testid="register-accept-terms"
          error={errors.acceptTerms ? t("errorAcceptTerms") : null}
          {...register("acceptTerms")}
        />
        {serverError && (
          <p role="alert" className="text-accent">
            {serverError}
          </p>
        )}
        <Button type="submit" size="lg" data-testid="register-submit" pending={isSubmitting}>
          {t("submitRegister")}
        </Button>
      </form>

      {/* The new account gets the role chosen above. */}
      {GOOGLE_AUTH_ENABLED && (
        <div className="flex flex-col gap-3">
          <GoogleButton role={role} />
          <p className="text-[15px] leading-[22px] text-mute">{t("googleConsent")}</p>
        </div>
      )}
      <p>
        <TextLink href="/login">{t("haveAccount")}</TextLink>
      </p>
    </AuthShell>
  );
}
