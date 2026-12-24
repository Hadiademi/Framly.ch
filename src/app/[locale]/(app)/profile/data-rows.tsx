"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Fact, Facts } from "@/components/kit/rows";
import { linkClass, TextLink } from "@/components/kit/text";
import { useConfirm } from "@/components/ui/confirm";
import { useRouter } from "@/i18n/navigation";
import { exportMyData } from "@/lib/actions/privacy";
import { deleteAccount } from "@/lib/actions/profile";
import { errorKey } from "@/lib/error-messages";

/** What we hold about an account: to take along, to read up on, to delete. */
export function DataRows({ contents, terms }: { contents: string; terms: string | null }) {
  const t = useTranslations("profile");
  return (
    <Facts>
      <ExportRow contents={contents} />
      {terms ? (
        <Fact
          label={t("terms")}
          end={
            <TextLink href="/agb">
              {t("termsRead")}
              <span className="sr-only">: {t("terms")}</span>
            </TextLink>
          }
        >
          {terms}
        </Fact>
      ) : null}
      <DeleteRow />
    </Facts>
  );
}

function ExportRow({ contents }: { contents: string }) {
  const t = useTranslations("profile");
  const [error, setError] = useState(false);
  const [preparing, start] = useTransition();

  function download() {
    setError(false);
    start(async () => {
      const result = await exportMyData().catch(() => null);
      if (!result?.ok) {
        setError(true);
        return;
      }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "framly-data.json";
      link.click();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <Fact
      label={t("exportLabel")}
      end={
        <button
          type="button"
          className={linkClass}
          aria-label={preparing ? undefined : t("exportData")}
          disabled={preparing}
          onClick={download}
        >
          {preparing ? t("exporting") : t("exportAction")}
        </button>
      }
    >
      {contents}
      {error ? <Problem>{t("genericError")}</Problem> : null}
    </Fact>
  );
}

function DeleteRow() {
  const t = useTranslations("profile");
  const tErr = useTranslations("errors");
  const tConfirm = useTranslations("confirm");
  const { confirm } = useConfirm();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [deleting, start] = useTransition();

  async function ask() {
    const sure = await confirm({
      title: tConfirm("deleteAccountTitle"),
      body: t("deleteWarning"),
      confirmLabel: tConfirm("deleteAccountAction"),
      tone: "danger",
    });
    if (!sure) return;
    setError(null);
    start(async () => {
      const result = await deleteAccount().catch(() => ({ ok: false as const, error: "generic" }));
      if (!result.ok) {
        setError(tErr(errorKey(result.error)));
        return;
      }
      router.push("/");
      router.refresh();
    });
  }

  return (
    <Fact
      label={t("deleteLabel")}
      end={
        <button
          type="button"
          className={linkClass}
          data-testid="delete-account"
          disabled={deleting}
          onClick={ask}
        >
          {deleting ? t("deleting") : t("deleteAction")}
          <span className="sr-only">: {t("deleteLabel")}</span>
        </button>
      }
    >
      {t("deleteHint")}
      {error ? <Problem>{error}</Problem> : null}
    </Fact>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <span role="alert" className="block text-[17px] text-accent">
      {children}
    </span>
  );
}
