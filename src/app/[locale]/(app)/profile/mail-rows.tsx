"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/kit/choice";
import { Fact, Facts } from "@/components/kit/rows";
import { useToast } from "@/components/ui/toaster";
import { updateNotificationPrefs } from "@/lib/actions/settings";

type Prefs = { notifyBids: boolean; notifyShootUpdates: boolean; notifyMessages: boolean };

/** One switch per kind of e-mail; each is saved as soon as it is flipped. */
export function MailRows({
  initial,
  rows,
}: {
  initial: Prefs;
  rows: { pref: keyof Prefs; label: string; hint: string }[];
}) {
  const t = useTranslations("profile");
  const tKit = useTranslations("kit");
  const tErr = useTranslations("errors");
  const { toast } = useToast();
  const [prefs, setPrefs] = useState(initial);
  // The newest choice, for a second switch flipped before the first is saved.
  const wanted = useRef(initial);

  async function flip(pref: keyof Prefs, on: boolean) {
    wanted.current = { ...wanted.current, [pref]: on };
    setPrefs(wanted.current);
    const result = await updateNotificationPrefs(wanted.current).catch(() => null);
    if (result?.ok) {
      toast(t("prefsSaved"));
      return;
    }
    // Back to what still applies, and said aloud: a switch that shows "off"
    // while e-mails keep coming teaches people to mark them as spam.
    wanted.current = { ...wanted.current, [pref]: !on };
    setPrefs(wanted.current);
    toast(tErr("generic"), { variant: "error" });
  }

  return (
    <Facts>
      {rows.map(({ pref, label, hint }) => (
        <Fact
          key={pref}
          label={label}
          end={
            <Switch
              checked={prefs[pref]}
              onChange={(on) => void flip(pref, on)}
              label={label}
              on={tKit("on")}
              off={tKit("off")}
              testId={`mail-${pref}`}
            />
          }
        >
          {hint}
        </Fact>
      ))}
    </Facts>
  );
}
