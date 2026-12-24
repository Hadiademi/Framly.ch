"use client";

import type { ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Segments } from "@/components/kit/choice";
import { Check, Field, fieldLabelClass, TextField } from "@/components/kit/field";
import { DISCIPLINES } from "@/lib/validation/photographer";
import type { CreateShootInput } from "@/lib/validation/shoot";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import type { ShootForm } from "./form";
import s from "./shoot-form.module.css";

/** Everything about the shoot that is not its type, place or time. */
export function DetailsFields({
  form: { register, control, setValue, clearErrors, errors },
  autoTitle,
  children,
}: {
  form: ShootForm;
  /** What the shoot is called when the title stays empty. */
  autoTitle: string;
  /** More fields below. */
  children?: ReactNode;
}) {
  const t = useTranslations("createShoot");
  const tShoot = useTranslations("shoot");
  const validationMessage = useValidationMessage();
  const [discipline, budgetUnclear] = useWatch({ control, name: ["discipline", "budgetUnclear"] });

  return (
    <div className={s.fields}>
      <Field
        data-testid="shoot-title"
        label={t("fieldTitle")}
        placeholder={autoTitle}
        autoComplete="off"
        error={validationMessage(errors.title)}
        {...register("title")}
      />
      <TextField
        data-testid="shoot-brief"
        label={t("fieldBrief")}
        placeholder={t("briefPlaceholder")}
        error={validationMessage(errors.brief)}
        {...register("brief")}
      />
      <div className={s.pair}>
        <Field
          type="number"
          min={1}
          max={24}
          inputMode="numeric"
          data-testid="shoot-duration"
          label={t("fieldDuration")}
          error={validationMessage(errors.durationHours)}
          {...register("durationHours", { valueAsNumber: true })}
        />
        <div>
          <p className={`${fieldLabelClass} pb-3`}>{t("fieldMedium")}</p>
          <Segments
            testId="shoot-discipline"
            className="flex! [&>*]:flex-1"
            label={t("fieldMedium")}
            value={discipline}
            choices={DISCIPLINES.map((d) => ({ value: d, label: tShoot(`disciplines.${d}`) }))}
            onPick={(d) => setValue("discipline", d as CreateShootInput["discipline"])}
          />
          <p className="pt-2 text-[15px] leading-[22px] text-mute">{t("mediumHint")}</p>
        </div>
      </div>
      <div>
        {budgetUnclear ? null : (
          <div className={`${s.pair} pb-3`}>
            {(["budgetMinChf", "budgetMaxChf"] as const).map((name) => (
              <Field
                key={name}
                type="number"
                min={1}
                inputMode="numeric"
                data-testid={name === "budgetMinChf" ? "shoot-budget-min" : "shoot-budget-max"}
                label={t(name === "budgetMinChf" ? "fieldBudgetMin" : "fieldBudgetMax")}
                error={validationMessage(errors[name])}
                {...register(name, { valueAsNumber: true })}
              />
            ))}
          </div>
        )}
        <Check
          data-testid="shoot-budget-unclear"
          {...register("budgetUnclear", {
            onChange: (e) => {
              if (e.target.checked) {
                setValue("budgetMinChf", undefined);
                setValue("budgetMaxChf", undefined);
                clearErrors(["budgetMinChf", "budgetMaxChf"]);
              }
            },
          })}
        >
          {t("budgetUnclear")}
        </Check>
      </div>
      {children}
    </div>
  );
}
