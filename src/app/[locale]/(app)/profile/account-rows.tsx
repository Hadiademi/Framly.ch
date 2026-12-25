"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Segments } from "@/components/kit/choice";
import { Field } from "@/components/kit/field";
import { Fact } from "@/components/kit/rows";
import { TextLink } from "@/components/kit/text";
import { useLocaleChange } from "@/components/locale-switcher";
import { PasswordField } from "@/components/ui/password-field";
import { updatePasswordAction } from "@/lib/actions/auth";
import {
  changeEmailSchema,
  changePasswordSchema,
  type ChangeEmailInput,
  type ChangePasswordInput,
} from "@/lib/validation/auth";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { EditForm, EditRow, useSave } from "./edit-row";
import { NameRow, useBasics, type Basics } from "./basics-rows";

/** The name alone: a client has no public page with the rest. */
export function ClientNameRow({ initial }: { initial: Basics }) {
  const t = useTranslations("profile");
  const [basics, saveBasics] = useBasics(initial);
  return <NameRow basics={basics} saveBasics={saveBasics} label={t("nameClient")} />;
}

export function EmailRow({ email }: { email: string }) {
  const t = useTranslations("profile");
  const tAuth = useTranslations("auth");
  const [asked, setAsked] = useState(false);
  return (
    <EditRow
      label={tAuth("email")}
      value={
        <>
          {email}
          {asked ? (
            <span role="status" className="block text-[17px] text-mute">
              {t("emailSent")}
            </span>
          ) : null}
        </>
      }
      testId="email-edit"
    >
      {(close) => (
        <EmailForm
          current={email}
          close={close}
          onAsked={() => {
            setAsked(true);
            close();
          }}
        />
      )}
    </EditRow>
  );
}

function EmailForm({
  current,
  close,
  onAsked,
}: {
  current: string;
  close: () => void;
  onAsked: () => void;
}) {
  const t = useTranslations("profile");
  const validationMessage = useValidationMessage();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangeEmailInput>({ resolver: localizedZodResolver(changeEmailSchema) });

  async function submit({ email }: ChangeEmailInput) {
    setError(null);
    if (email.trim().toLowerCase() === current.toLowerCase()) {
      setError(t("emailSame"));
      return;
    }
    const { createClient } = await import("@/lib/supabase/client");
    const { error: refused } = await createClient().auth.updateUser({ email });
    if (refused) setError(t("genericError"));
    else onAsked();
  }

  return (
    <EditForm
      pending={isSubmitting}
      error={error}
      submit={t("sendLink")}
      testId="email-save"
      onCancel={close}
      onSubmit={handleSubmit(submit)}
    >
      <Field
        id="new-email"
        type="email"
        autoComplete="email"
        label={t("newEmail")}
        hint={t("emailHint")}
        error={validationMessage(errors.email)}
        {...register("email")}
      />
    </EditForm>
  );
}

/** How the account signs in: with its own password, one that was never chosen, or Google. */
export type PasswordState = "own" | "missing" | "google";

export function PasswordRow({ email, state }: { email: string; state: PasswordState }) {
  const t = useTranslations("profile");

  if (state !== "own") {
    return (
      <Fact
        id="security"
        label={t("password")}
        end={
          // Whoever never chose one is asked for it right there; with Google
          // a link by e-mail shows first that the address is theirs.
          <TextLink href={state === "missing" ? "/reset-password" : "/forgot-password"}>
            {t("passwordSet")}
            <span className="sr-only">: {t("password")}</span>
          </TextLink>
        }
      >
        {t(state === "missing" ? "passwordMissing" : "passwordGoogle")}
      </Fact>
    );
  }
  return (
    <EditRow
      id="security"
      label={t("password")}
      value={t("passwordValue")}
      testId="password-edit"
    >
      {(close) => <PasswordForm email={email} close={close} />}
    </EditRow>
  );
}

function PasswordForm({ email, close }: { email: string; close: () => void }) {
  const t = useTranslations("profile");
  const tAuth = useTranslations("auth");
  const validationMessage = useValidationMessage();
  const { save, pending, error, setError } = useSave(close);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({ resolver: localizedZodResolver(changePasswordSchema) });

  async function submit({ currentPassword, newPassword }: ChangePasswordInput) {
    setError(null);
    // Signing in again shows that the current password is right.
    const { createClient } = await import("@/lib/supabase/client");
    const { error: refused } = await createClient().auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (refused) setError(t("currentPasswordWrong"));
    else save(() => updatePasswordAction({ password: newPassword }), t("passwordChanged"));
  }

  return (
    <EditForm
      pending={isSubmitting || pending}
      error={error}
      testId="password-save"
      onCancel={close}
      onSubmit={handleSubmit(submit)}
    >
      <PasswordField
        id="cur-pw"
        autoComplete="current-password"
        label={t("currentPassword")}
        error={validationMessage(errors.currentPassword)}
        {...register("currentPassword")}
      />
      <PasswordField
        id="new-pw"
        autoComplete="new-password"
        label={t("newPassword")}
        hint={tAuth("passwordPlaceholder")}
        error={validationMessage(errors.newPassword)}
        {...register("newPassword")}
      />
    </EditForm>
  );
}

const LANGUAGES = [
  { value: "de", label: "Deutsch" },
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];

export function LanguageRow() {
  const t = useTranslations("profile");
  const { locale, changeLocale } = useLocaleChange(true);
  return (
    <Fact label={t("language")}>
      <Segments
        label={t("language")}
        value={locale}
        choices={LANGUAGES}
        onPick={changeLocale}
        testId="language"
      />
    </Fact>
  );
}
