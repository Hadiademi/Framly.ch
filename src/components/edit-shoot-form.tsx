"use client";

import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { SelectField } from "@/components/kit/field";
import { Section, TextLink, Title } from "@/components/kit/text";
import { DetailsFields } from "@/components/shoot-form/details-fields";
import { focusFirstError, type ShootForm } from "@/components/shoot-form/form";
import { ShootPreview } from "@/components/shoot-form/shoot-preview";
import { useAutoTitle } from "@/components/shoot-form/use-auto-title";
import { useLocated } from "@/components/shoot-form/use-located";
import { WhereWhen } from "@/components/shoot-form/where-when";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { useRouter } from "@/i18n/navigation";
import { updateShootAction } from "@/lib/actions/shoots";
import { errorKey } from "@/lib/error-messages";
import { SHOOT_TYPES } from "@/lib/validation/photographer";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { createShootSchema, type CreateShootInput } from "@/lib/validation/shoot";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import s from "@/components/shoot-form/shoot-form.module.css";

/** The posting form's fields on one page, for a shoot that is already online. */
export function EditShootForm({
  shootId,
  initial,
  coverUrl,
}: {
  shootId: string;
  initial: CreateShootInput;
  coverUrl: string | null;
}) {
  const t = useTranslations("createShoot");
  const validationMessage = useValidationMessage();
  const tShoot = useTranslations("shoot");
  const tLanding = useTranslations("landing");
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const tKit = useTranslations("kit");
  const { toast } = useToast();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    clearErrors,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CreateShootInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: localizedZodResolver(createShootSchema) as any,
    defaultValues: initial,
    shouldFocusError: false,
  });
  const form: ShootForm = { register, control, setValue, clearErrors, errors };
  const [city, canton] = useWatch({ control, name: ["locationCity", "canton"] });
  const autoTitle = useAutoTitle(control);
  const located = useLocated(city, canton);

  async function onSubmit(values: CreateShootInput) {
    setServerError(null);
    const r = await updateShootAction(shootId, values);
    if (!r.ok) {
      setServerError(tErr(errorKey(r.error)));
      return;
    }
    toast(tToast("shootUpdated"));
    router.push(`/shoots/${shootId}`);
    router.refresh();
  }

  return (
    <Section space="top">
      <div className={s.head}>
        <Title second={t("askEdit")}>{initial.title}</Title>
      </div>
      <form
        ref={formRef}
        onSubmit={(e) =>
          handleSubmit(onSubmit, () => focusFirstError(formRef.current))(e)
        }
        noValidate
      >
        <WhereWhen form={form} located={located}>
          <SelectField
            data-testid="shoot-type"
            label={tLanding("typesTitle")}
            error={validationMessage(errors.type)}
            {...register("type")}
          >
            {SHOOT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === "other" ? t("otherType") : tShoot(`types.${type}`)}
              </option>
            ))}
          </SelectField>
        </WhereWhen>

        <div className={`${s.details} pt-14 max-lg:pt-10`}>
          <DetailsFields form={form} autoTitle={autoTitle} />
          <ShootPreview
            control={control}
            autoTitle={autoTitle}
            located={located}
            photoUrl={coverUrl}
          />
        </div>

        {serverError && (
          <p role="alert" className="pt-8 text-accent">
            {serverError}
          </p>
        )}

        <div className={s.nav}>
          <TextLink href={`/shoots/${shootId}`}>{tKit("cancel")}</TextLink>
          <Button
            type="submit"
            size="lg"
            data-main
            data-testid="shoot-save"
            pending={isSubmitting}
          >
            {t("saveChanges")}
          </Button>
        </div>
      </form>
    </Section>
  );
}
