import type { FieldErrors, UseFormReturn } from "react-hook-form";
import type { CreateShootInput } from "@/lib/validation/shoot";

/** What the parts of the form need from react-hook-form. */
export type ShootForm = Pick<
  UseFormReturn<CreateShootInput>,
  "register" | "control" | "setValue" | "clearErrors"
> & { errors: FieldErrors<CreateShootInput> };

/** Takes the reader to the first field with an error, once its message is there. */
export function focusFirstError(form: HTMLFormElement | null) {
  requestAnimationFrame(() =>
    form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')?.focus()
  );
}
