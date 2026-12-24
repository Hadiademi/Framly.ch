import { useId, type ReactNode } from "react";
import s from "./kit.module.css";

export const inputClass = s.input;
export const rangeClass = s.range;
export const fieldLabelClass = s.fieldLabel;

type Shared = {
  label: ReactNode;
  /** One quiet line under the field. */
  hint?: ReactNode;
  /** What is wrong and how to put it right; replaces the hint. */
  error?: ReactNode;
  className?: string;
};

function Frame({
  id,
  label,
  hint,
  error,
  className = "",
  children,
}: Shared & { id: string; children: ReactNode }) {
  return (
    <div className={`${s.field} ${className}`}>
      <label htmlFor={id} className={s.fieldLabel}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className={s.fieldError}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={s.fieldHint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const described = (id: string, { hint, error }: Shared) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

/** A line to write on, with its label above. Works with react-hook-form's `register`. */
export function Field({
  label,
  hint,
  error,
  className,
  small,
  id,
  ...input
}: Shared & { small?: boolean } & React.ComponentProps<"input">) {
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <Frame id={inputId} label={label} hint={hint} error={error} className={className}>
      <input
        id={inputId}
        className={s.input}
        data-size={small ? "small" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(inputId, { label, hint, error })}
        {...input}
      />
    </Frame>
  );
}

export function TextField({
  label,
  hint,
  error,
  className,
  id,
  rows = 4,
  ...textarea
}: Shared & React.ComponentProps<"textarea">) {
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <Frame id={inputId} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={inputId}
        rows={rows}
        className={s.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(inputId, { label, hint, error })}
        {...textarea}
      />
    </Frame>
  );
}

/** The browser's own select, looking like the other fields. */
export function SelectField({
  label,
  hint,
  error,
  className,
  small,
  id,
  children,
  ...select
}: Shared & { small?: boolean } & React.ComponentProps<"select">) {
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <Frame id={inputId} label={label} hint={hint} error={error} className={className}>
      <select
        id={inputId}
        className={s.input}
        data-size={small ? "small" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(inputId, { label, hint, error })}
        {...select}
      >
        {children}
      </select>
    </Frame>
  );
}
