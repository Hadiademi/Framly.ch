import type { ButtonHTMLAttributes } from "react";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "border border-ink bg-ink text-paper hover:opacity-85",
  secondary: "border border-ink text-ink hover:bg-ink hover:text-paper",
  ghost: "border border-transparent text-ink hover:bg-chip",
  danger: "border border-accent text-accent hover:bg-accent hover:text-white",
};

const SIZE: Record<Size, string> = {
  sm: "min-h-11 px-4 py-1.5 text-[16px]",
  md: "min-h-11 px-5 py-1.5 text-[17px]",
  // The one main thing to do on a page: across the whole phone.
  lg: "min-h-14 px-7 py-2 text-[18px] max-lg:w-full",
};

/**
 * Shared button styling: square, black or outlined. Use `buttonClass()` on a
 * `<Link>` or render `<Button>` for real buttons with a built-in spinner.
 * `lg` is a page's main action, `md`/`sm` sit inside rows and panels.
 */
export function buttonClass(
  variant: Variant = "primary",
  size: Size = "md",
  extra = ""
): string {
  return [
    "press inline-flex items-center justify-center gap-2 text-center font-medium leading-tight transition-colors",
    "disabled:opacity-50 disabled:pointer-events-none",
    VARIANT[variant],
    SIZE[size],
    extra,
  ].join(" ");
}

export function Button({
  variant = "primary",
  size = "md",
  pending = false,
  className = "",
  children,
  disabled,
  ...props
}: {
  variant?: Variant;
  size?: Size;
  pending?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={buttonClass(variant, size, className)}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}
