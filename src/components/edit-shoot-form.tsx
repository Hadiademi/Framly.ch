"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createShootSchema, type CreateShootInput } from "@/lib/validation/shoot";
import { SHOOT_TYPES, DISCIPLINES } from "@/lib/validation/photographer";
import { updateShootAction } from "@/lib/actions/shoots";
import { errorKey } from "@/lib/error-messages";
import { useToast } from "@/components/ui/toaster";
import { cantonOptions } from "@/lib/canton-names";

const inputClass =
  "w-full border border-line bg-surface px-4 py-3 text-ink placeholder:text-mute-2 transition-colors focus:border-ink focus:outline-none";

export function EditShootForm({
  shootId,
  initial,
}: {
  shootId: string;
  initial: CreateShootInput;
}) {
  const t = useTranslations("createShoot");
  const validationMessage = useValidationMessage();
  const tShoot = useTranslations("shoot");
  const tErr = useTranslations("errors");
  const tToast = useTranslations("toast");
  const locale = useLocale();
  const { toast } = useToast();
  const router = useRouter();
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
  });

  const discipline = useWatch({ control, name: "discipline" });
  const budgetUnclear = useWatch({ control, name: "budgetUnclear" });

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
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-1.5">
        <span className="label text-mute">{tShoot("discipline")}</span>
        <div className="flex gap-2">
          {DISCIPLINES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setValue("discipline", d, { shouldValidate: true })}
              aria-pressed={discipline === d}
              className={`press flex-1 border px-5 py-3 text-sm font-medium transition-colors ${
                discipline === d
                  ? "border-ink bg-ink text-paper"
                  : "border-line text-ink hover:border-mute-2"
              }`}
            >
              {tShoot(`disciplines.${d}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="e-type" className="label text-mute">{t("stepType")}</label>
        <select id="e-type" {...register("type")} className={inputClass}>
          {SHOOT_TYPES.map((v) => (
            <option key={v} value={v}>{tShoot(`types.${v}`)}</option>
          ))}
        </select>
        {errors.type && <p className="text-[13px] text-accent break-words">{validationMessage(errors.type)}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="e-title" className="label text-mute">{t("fieldTitle")}</label>
        <p className="text-[13px] text-mute">{t("titleOptionalHint")}</p>
        <input id="e-title" {...register("title")} className={inputClass} />
        {errors.title && <p className="text-[13px] text-accent break-words">{validationMessage(errors.title)}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="e-brief" className="label text-mute">{t("fieldBrief")}</label>
        <textarea id="e-brief" rows={5} {...register("brief")} className={`${inputClass} resize-y`} />
        {errors.brief && <p className="text-[13px] text-accent break-words">{validationMessage(errors.brief)}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-city" className="label text-mute">{t("fieldCity")}</label>
          <input id="e-city" {...register("locationCity")} className={inputClass} />
          {errors.locationCity && <p className="text-[13px] text-accent break-words">{validationMessage(errors.locationCity)}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-postcode" className="label text-mute">{t("fieldPostcode")}</label>
          <input id="e-postcode" inputMode="numeric" maxLength={4} {...register("locationPostcode")} className={inputClass} />
          {errors.locationPostcode && <p className="text-[13px] text-accent break-words">{validationMessage(errors.locationPostcode)}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-canton" className="label text-mute">{t("fieldCanton")}</label>
          <select id="e-canton" {...register("canton")} className={inputClass}>
            {cantonOptions(locale).map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          {errors.canton && <p className="text-[13px] text-accent break-words">{validationMessage(errors.canton)}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-date" className="label text-mute">{t("fieldDate")}</label>
          <input id="e-date" type="date" {...register("shootDate")} className={inputClass} />
          {errors.shootDate && <p className="text-[13px] text-accent break-words">{validationMessage(errors.shootDate)}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-duration" className="label text-mute">{t("fieldDuration")}</label>
          <input id="e-duration" type="number" min={1} max={24} {...register("durationHours", { valueAsNumber: true })} className={inputClass} />
          {errors.durationHours && <p className="text-[13px] text-accent break-words">{validationMessage(errors.durationHours)}</p>}
        </div>
      </div>

      <label className="flex items-center gap-3 text-[15px] text-ink">
        <input
          type="checkbox"
          data-testid="shoot-budget-unclear"
          className="h-5 w-5 accent-ink"
          {...register("budgetUnclear", {
            onChange: (e) => {
              if (e.target.checked) {
                setValue("budgetMinChf", undefined);
                setValue("budgetMaxChf", undefined);
                clearErrors(["budgetMinChf", "budgetMaxChf"]);
              }
            },
          })}
        />
        {t("budgetUnclear")}
      </label>

      {!budgetUnclear && (
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-bmin" className="label text-mute">{t("fieldBudgetMin")}</label>
          <input id="e-bmin" type="number" min={1} {...register("budgetMinChf", { valueAsNumber: true })} className={inputClass} />
          {errors.budgetMinChf && <p className="text-[13px] text-accent break-words">{validationMessage(errors.budgetMinChf)}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="e-bmax" className="label text-mute">{t("fieldBudgetMax")}</label>
          <input id="e-bmax" type="number" min={1} {...register("budgetMaxChf", { valueAsNumber: true })} className={inputClass} />
          {errors.budgetMaxChf && <p className="text-[13px] text-accent break-words">{validationMessage(errors.budgetMaxChf)}</p>}
        </div>
      </div>
      )}

      {serverError && <p className="text-[14px] text-accent">{serverError}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="press self-start bg-ink px-7 py-3.5 text-sm font-medium text-paper disabled:opacity-50"
      >
        {t("saveChanges")}
      </button>
    </form>
  );
}
