"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TextField } from "@/components/kit/field";
import { Fact } from "@/components/kit/rows";
import { requestVerification } from "@/lib/actions/photographer";
import type { VerificationStatus } from "@/lib/profile-completeness";
import { EditForm, EditRow, useSave } from "./edit-row";

const ID = "profile.profile-verification";
/** The server cuts a longer text off. */
const NOTE_MAX = 1000;

export function VerificationRow({ status }: { status: VerificationStatus }) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");

  if (status === "verified" || status === "pending") {
    return (
      <Fact
        id={ID}
        label={tKit("verified")}
        end={
          status === "verified" ? (
            <span aria-hidden="true" className="text-accent">
              ✓
            </span>
          ) : undefined
        }
      >
        {t(status === "verified" ? "verifiedYes" : "verifiedPending")}
      </Fact>
    );
  }
  return (
    <EditRow
      id={ID}
      label={tKit("verified")}
      value={t(status === "rejected" ? "verifiedRejected" : "verifiedNo")}
      action={t("verifyAsk")}
      testId="verification-edit"
    >
      {(close) => <VerificationForm close={close} />}
    </EditRow>
  );
}

function VerificationForm({ close }: { close: () => void }) {
  const t = useTranslations("profile");
  const tToast = useTranslations("toast");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const { save, pending, error } = useSave(close);

  return (
    <EditForm
      pending={pending}
      error={error}
      submit={t("requestVerification")}
      testId="verification-submit"
      onCancel={close}
      onSubmit={() => {
        if (!note.trim()) setMissing(true);
        else save(() => requestVerification(note), tToast("verificationRequested"));
      }}
    >
      <TextField
        data-testid="verification-note"
        label={t("verifyLabel")}
        hint={t("verifyHint")}
        error={missing ? t("verifyMissing") : undefined}
        rows={4}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setMissing(false);
        }}
      />
    </EditForm>
  );
}
