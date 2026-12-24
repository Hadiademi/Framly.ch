"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { TextField } from "@/components/kit/field";
import { actionsClass, linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { formatChfAmount } from "@/lib/format";
import { parseAmount } from "@/lib/parse-amount";
import { createBidSchema, type CreateBidInput } from "@/lib/validation/bid";
import { localizedZodResolver } from "@/lib/validation/resolver";
import { useValidationMessage } from "@/lib/validation/use-validation-message";
import s from "./shoot.module.css";

export type Budget = { min: number; max: number };

/**
 * A price and a message to the client: for a new offer and for changing one.
 * The price can be typed, or pulled along a line that shows the budget.
 */
export function PriceForm({
  budget,
  clientName,
  sent,
  submitLabel,
  onSubmit,
  onCancel,
  note,
  testIds,
}: {
  /** Null when the client left it open. */
  budget: Budget | null;
  clientName: string | null;
  /** The offer that is being changed. */
  sent?: { amountChf: number; message: string };
  submitLabel: string;
  /** Resolves with what went wrong, in words, or null. */
  onSubmit: (values: CreateBidInput) => Promise<string | null>;
  onCancel?: () => void;
  /** Beside the button; with `submitLabel` empty it stands in its place. */
  note?: ReactNode;
  testIds: { amount: string; message: string; submit: string };
}) {
  const t = useTranslations("bidSheet");
  const validationMessage = useValidationMessage();
  const amountId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // What stands in the field: groups of three only once it is left, or the
  // cursor would jump while somebody types.
  const [text, setText] = useState(sent ? formatChfAmount(sent.amountChf) : "");
  const {
    register,
    setValue,
    control,
    handleSubmit,
    formState: { errors, isSubmitted },
  } = useForm<CreateBidInput>({
    // The schema turns text into numbers, so what goes in is wider than what comes out.
    resolver: localizedZodResolver(createBidSchema) as never,
    defaultValues: sent,
  });
  const amount = useWatch({ control, name: "amountChf" }) || null;

  function setAmount(next: number | null, shown: string) {
    setText(shown);
    setValue("amountChf", next as number, { shouldValidate: isSubmitted });
  }

  function send(values: CreateBidInput) {
    setError(null);
    startTransition(async () => setError(await onSubmit(values)));
  }

  return (
    <form noValidate onSubmit={handleSubmit(send)}>
      <label htmlFor={amountId} className="sr-only">
        {t("yourPrice")}
      </label>
      <div className={s.amount}>
        <span aria-hidden="true">CHF</span>
        <input
          id={amountId}
          data-testid={testIds.amount}
          inputMode="numeric"
          autoComplete="off"
          maxLength={11}
          value={text}
          placeholder={budget ? formatChfAmount(suggestion(budget)) : "0"}
          aria-invalid={errors.amountChf ? true : undefined}
          aria-describedby={`${amountId}-state`}
          onChange={(e) => setAmount(parseAmount(e.target.value), e.target.value)}
          onBlur={() => setText(amount ? formatChfAmount(amount) : text)}
        />
      </div>
      {budget ? (
        <Scale
          budget={budget}
          amount={amount}
          onPull={(next) => setAmount(next, formatChfAmount(next))}
        />
      ) : null}
      <p
        id={`${amountId}-state`}
        role="status"
        className={`font-medium ${budget ? "" : "pt-5"} ${errors.amountChf ? "text-accent" : ""}`}
      >
        {errors.amountChf
          ? validationMessage(errors.amountChf)
          : !amount
            ? t(budget ? "howMuch" : "howMuchOpen")
            : budget && amount < budget.min
              ? t("below")
              : budget && amount > budget.max
                ? t("above")
                : t(budget ? "within" : "open")}
      </p>

      <TextField
        label={clientName ? t("messageTo", { name: clientName }) : t("message")}
        placeholder={t("messagePlaceholder")}
        rows={3}
        className="pt-8"
        error={errors.message ? validationMessage(errors.message) : null}
        data-testid={testIds.message}
        {...register("message")}
      />

      <div className={`${actionsClass} pt-7`}>
        {submitLabel ? (
          <Button type="submit" size="lg" pending={isPending} data-testid={testIds.submit}>
            {submitLabel}
          </Button>
        ) : null}
        {onCancel ? (
          <button type="button" className={linkClass} disabled={isPending} onClick={onCancel}>
            {t("cancel")}
          </button>
        ) : null}
        {note}
        {error ? (
          <p role="alert" className="w-full text-accent">
            {error}
          </p>
        ) : null}
      </div>
    </form>
  );
}

/** A round number in the middle of the budget, shown until there is a price. */
const suggestion = ({ min, max }: Budget) => Math.round((min + max) / 2 / 50) * 50 || max;

/** The budget as the black part of a line, with room on both sides of it. */
function Scale({
  budget: { min, max },
  amount,
  onPull,
}: {
  budget: Budget;
  amount: number | null;
  onPull: (amount: number) => void;
}) {
  const t = useTranslations("bidSheet");
  // Half the budget's width on each side; a budget of one number has none.
  const room = Math.max((max - min) / 2, max * 0.15);
  const from = Math.max(0, Math.floor((min - room) / 10) * 10);
  const to = Math.ceil((max + room) / 10) * 10;
  const at = (n: number) => `${Math.min(100, Math.max(0, ((n - from) / (to - from)) * 100))}%`;
  const shown = amount ?? suggestion({ min, max });
  // Two numbers right next to each other would print over one another.
  const apart = (max - min) / (to - from) > 0.16;

  return (
    <div className={s.scale}>
      <i style={{ left: at(min), width: `calc(${at(max)} - ${at(min)})`, minWidth: 5 }} />
      <span style={{ left: at(min) }}>{formatChfAmount(min)}</span>
      {apart ? <span style={{ left: at(max) }}>{formatChfAmount(max)}</span> : null}
      <input
        type="range"
        min={from}
        max={to}
        step={10}
        value={Math.min(to, Math.max(from, shown))}
        aria-label={t("pull")}
        aria-valuetext={amount ? `CHF ${formatChfAmount(amount)}` : t("howMuch")}
        onChange={(e) => onPull(Number(e.target.value))}
      />
      <b data-empty={amount === null || undefined} style={{ left: at(shown) }} />
    </div>
  );
}
