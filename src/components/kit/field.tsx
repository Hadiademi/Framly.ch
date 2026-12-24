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

/** Label, hint and error around a control of its own (a calendar, a search). */
export function FieldFrame({
  id,
  labelId,
  label,
  hint,
  error,
  className = "",
  children,
}: Shared & {
  /** Of the control; the hint gets `${id}-hint`, the error `${id}-error`. */
  id: string;
  labelId?: string;
  children: ReactNode;
}) {
  return (
    <div className={`${s.field} ${className}`}>
      <label htmlFor={id} id={labelId} className={s.fieldLabel}>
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
  end,
  id,
  ...input
}: Shared & {
  small?: boolean;
  /** Stands at the end of the line, on top of it ("Anzeigen" for a password). */
  end?: ReactNode;
} & React.ComponentProps<"input">) {
  const ownId = useId();
  const inputId = id ?? ownId;
  const line = (
    <input
      id={inputId}
      className={s.input}
      data-size={small ? "small" : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={described(inputId, { label, hint, error })}
      {...input}
    />
  );
  return (
    <FieldFrame id={inputId} label={label} hint={hint} error={error} className={className}>
      {end ? (
        <span className={s.inputWithEnd}>
          {line}
          <span className={s.inputEnd}>{end}</span>
        </span>
      ) : (
        line
      )}
    </FieldFrame>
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
    <FieldFrame id={inputId} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={inputId}
        rows={rows}
        className={s.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={described(inputId, { label, hint, error })}
        {...textarea}
      />
    </FieldFrame>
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
    <FieldFrame id={inputId} label={label} hint={hint} error={error} className={className}>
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
    </FieldFrame>
  );
}

/** A box to tick, with its sentence beside it. Works with react-hook-form's `register`. */
export function Check({
  children,
  error,
  className = "",
  id,
  ...input
}: Pick<Shared, "error" | "className"> & React.ComponentProps<"input">) {
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <div className={className}>
      <label className={s.check}>
        <input
          type="checkbox"
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          {...input}
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p id={`${inputId}-error`} role="alert" className={s.fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
