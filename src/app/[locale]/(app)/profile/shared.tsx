import type { User } from "@supabase/supabase-js";
import { getLocale, getTranslations } from "next-intl/server";
import { Fact } from "@/components/kit/rows";
import { linkClass, Section, TextLink } from "@/components/kit/text";
import { formatLongDate, regionTag, zurichDayKey } from "@/lib/format";
import type { getProfile } from "@/lib/auth";
import { DataRows } from "./data-rows";
import { Part } from "./part";
import type { PasswordState } from "./account-rows";
import { SignOut, SignOutLink } from "./sign-out";

/** What both kinds of account show in the same way. */

export type OwnAccount = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

export function passwordState({ app_metadata }: User): PasswordState {
  if (app_metadata?.needs_password === true) return "missing";
  const providers: unknown = app_metadata?.providers;
  return Array.isArray(providers) && providers.length > 0 && !providers.includes("email")
    ? "google"
    : "own";
}

/** On phones the page is long: the way to its parts from the top, and out. */
export async function Jumps() {
  const t = await getTranslations("profile");
  const parts = [
    ["account", t("account")],
    ["notifications", t("jumpMails")],
    ["privacy", t("jumpData")],
  ];
  return (
    <nav aria-label={t("jumpLabel")} className="flex flex-wrap gap-x-6 pt-2 lg:hidden">
      {parts.map(([id, name]) => (
        <a key={id} href={`#${id}`} className={linkClass}>
          {name}
        </a>
      ))}
      <SignOutLink />
    </nav>
  );
}

/** Who this is on Framly, since when, and what came of it. */
export async function OnFramlyRow({
  role,
  since,
  numbers,
}: {
  role: string;
  since: string;
  numbers: (string | null)[];
}) {
  const [t, locale] = await Promise.all([getTranslations("profile"), getLocale()]);
  const date = new Intl.DateTimeFormat(regionTag(locale), {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Zurich",
  }).format(new Date(since));
  return (
    <Fact label={t("onFramly")}>
      {t("roleSince", { role, date })}
      <span className="block text-[17px] text-mute">{numbers.filter(Boolean).join(" ")}</span>
    </Fact>
  );
}

export async function DataPart({ account, contents }: { account: OwnAccount; contents: string }) {
  const [t, locale] = await Promise.all([getTranslations("profile"), getLocale()]);
  return (
    <Part id="privacy" title={t("dataTitle")}>
      <DataRows
        contents={contents}
        terms={
          account.terms_accepted_at
            ? t("termsOn", {
                date: formatLongDate(zurichDayKey(account.terms_accepted_at), locale),
                version: account.terms_version ?? "1.0",
              })
            : null
        }
      />
    </Part>
  );
}

/** The way out, and for admins the way to their area (phones have no other). */
export async function LeaveRow({ isAdmin }: { isAdmin: boolean }) {
  const t = await getTranslations("profile");
  return (
    <Section space="near" className="flex flex-wrap items-center gap-x-8 gap-y-3">
      <SignOut />
      {isAdmin ? <TextLink href="/admin">{t("adminArea")}</TextLink> : null}
    </Section>
  );
}
