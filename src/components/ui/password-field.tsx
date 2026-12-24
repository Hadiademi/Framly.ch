"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Field } from "@/components/kit/field";
import { linkClass } from "@/components/kit/text";

/** A password with a word at its end that shows what is typed. */
export function PasswordField(props: Omit<React.ComponentProps<typeof Field>, "type" | "end">) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  const testId = (props as { "data-testid"?: string })["data-testid"];
  return (
    <Field
      {...props}
      type={shown ? "text" : "password"}
      end={
        <button
          type="button"
          data-testid={testId ? `${testId}-toggle` : undefined}
          aria-label={t(shown ? "hidePassword" : "showPassword")}
          className={linkClass}
          onClick={() => setShown(!shown)}
        >
          {t(shown ? "hide" : "show")}
        </button>
      }
    />
  );
}
