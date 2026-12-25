"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Fact } from "@/components/kit/rows";
import { linkClass } from "@/components/kit/text";
import { Avatar } from "@/components/ui/avatar";
import { useConfirm } from "@/components/ui/confirm";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { useToast } from "@/components/ui/toaster";
import { removeAvatar, uploadAvatar } from "@/lib/actions/profile";
import { errorKey } from "@/lib/error-messages";
import s from "./profile.module.css";
import { UploadLink } from "./upload-link";

export function PortraitRow({ name, url }: { name: string; url: string | null }) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");
  const tToast = useTranslations("toast");
  const [shown, setShown] = useState(false);

  return (
    <Fact
      id="profile.profile-avatar"
      label={t("portrait")}
      end={
        <UploadLink
          label={url ? tKit("edit") : t("upload")}
          of={t("portrait")}
          // Never shown larger than 200px.
          longest={512}
          send={uploadAvatar}
          said={tToast("avatarUpdated")}
          testId="avatar-input"
        />
      }
    >
      {url ? (
        <span className={s.portrait}>
          <button
            type="button"
            className="cursor-zoom-in rounded-full"
            aria-label={t("viewPhoto")}
            onClick={() => setShown(true)}
          >
            <Avatar name={name} src={url} size={88} className="align-middle" />
          </button>
          <RemoveLink remove={removeAvatar} of={t("portrait")} />
        </span>
      ) : (
        t("portraitNone")
      )}
      {shown && url ? (
        <ImageLightbox photo={url} alt={name} onClose={() => setShown(false)} />
      ) : null}
    </Fact>
  );
}

/** Takes an image away for good, after asking. */
export function RemoveLink({
  remove,
  of,
}: {
  remove: () => Promise<{ ok: true } | { ok: false; error: string }>;
  of: string;
}) {
  const t = useTranslations("confirm");
  const tErr = useTranslations("errors");
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [removing, start] = useTransition();

  async function ask() {
    const sure = await confirm({
      title: t("removeImageTitle"),
      body: t("removeImageBody"),
      confirmLabel: t("removeAction"),
      tone: "danger",
    });
    if (!sure) return;
    start(async () => {
      const result = await remove().catch(() => ({ ok: false as const, error: "generic" }));
      if (!result.ok) toast(tErr(errorKey(result.error)), { variant: "error" });
    });
  }

  return (
    <button type="button" className={linkClass} disabled={removing} onClick={ask}>
      {t("removeAction")}
      <span className="sr-only">: {of}</span>
    </button>
  );
}
