"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { linkClass } from "@/components/kit/text";
import { useToast } from "@/components/ui/toaster";
import { errorKey } from "@/lib/error-messages";
import { downscaleImage } from "@/lib/image-downscale";
import s from "./profile.module.css";

/** A text link that picks one image and sends it, made smaller first. */
export function UploadLink({
  label,
  of,
  longest,
  send,
  said,
  testId,
}: {
  label: string;
  /** What the image is for, for screen readers. */
  of: string;
  /** Longest side that is ever shown, in px. */
  longest?: number;
  send: (form: FormData) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Shown once it is there. */
  said: string;
  testId?: string;
}) {
  const t = useTranslations("profile");
  const tErr = useTranslations("errors");
  const { toast } = useToast();
  const [sending, start] = useTransition();

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file || sending) return;
    start(async () => {
      const form = new FormData();
      form.append("file", await downscaleImage(file, longest), "photo.jpg");
      const result = await send(form).catch(() => ({ ok: false as const, error: "generic" }));
      // The same file may be picked again.
      input.value = "";
      if (result.ok) toast(said);
      else toast(tErr(errorKey(result.error)), { variant: "error" });
    });
  }

  return (
    <label className={`${linkClass} ${s.file}`} aria-busy={sending}>
      {sending ? t("uploading") : label}
      <span className="sr-only">: {of}</span>
      <input type="file" accept="image/*" data-testid={testId} onChange={pick} />
    </label>
  );
}
