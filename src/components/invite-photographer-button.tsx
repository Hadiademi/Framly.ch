"use client";

import { useId, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Row, Rows } from "@/components/kit/rows";
import { Heading, linkClass, TextLink } from "@/components/kit/text";
import { Button, buttonClass } from "@/components/ui/button";
import { DialogCloseButton, SheetDialog } from "@/components/ui/sheet-dialog";
import { useToast } from "@/components/ui/toaster";
import { invitePhotographerAction } from "@/lib/actions/invites";
import { errorKey } from "@/lib/error-messages";
import { formatCHF, formatDayMonth, formatLongDate } from "@/lib/format";
import { atPlace } from "@/lib/swiss-places";

/** One of the viewer's open shoots, and where it stands with a photographer. */
export type ShootChoice = {
  id: string;
  title: string;
  city: string;
  date: string;
  /** What the photographer offered for it, in CHF. */
  offer: number | null;
  invited: boolean;
  /** They are not free on its day. */
  busy: boolean;
};

type Photographer = { id: string; name: string };

/** Longer titles would break the button into three lines on a phone. */
const LONGEST_TITLE = 32;

/**
 * What a client can do here for one of their shoots: see the offer, ask for
 * one, or nothing (any more).
 */
export function InvitePhotographerButton({
  photographer,
  shoot,
  short = false,
}: {
  photographer: Photographer;
  shoot: ShootChoice;
  /** In a list that already names the shoot. */
  short?: boolean;
}) {
  const t = useTranslations("publicProfile");
  const tErr = useTranslations("errors");
  const locale = useLocale();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const size = short ? "sm" : "lg";

  function invite() {
    setError(null);
    startTransition(async () => {
      const res = await invitePhotographerAction(photographer.id, shoot.id);
      if (!res.ok) {
        setError(
          res.error === "already_invited" ? t("inviteAlready") : tErr(errorKey(res.error))
        );
        // The panel covers toasts; there the row itself says "Eingeladen".
      } else if (!short) {
        toast(t("inviteSent", { name: photographer.name }), {
          description: t("inviteSentMore"),
        });
      }
    });
  }

  if (shoot.offer !== null) {
    return (
      <Link href={`/shoots/${shoot.id}`} className={buttonClass("primary", size)}>
        {t("seeOffer", { amount: formatCHF(shoot.offer) })}
      </Link>
    );
  }
  if (shoot.invited || shoot.busy) {
    return (
      <span
        role="status"
        className={buttonClass("secondary", size, "pointer-events-none border-line text-mute")}
      >
        {shoot.invited
          ? t("invited")
          : t("dateBusy", { date: formatDayMonth(shoot.date, locale) })}
      </span>
    );
  }
  return (
    <div>
      <Button size={size} pending={isPending} data-testid="invite-photographer" onClick={invite}>
        {short
          ? t("inviteShort")
          : shoot.title.length > LONGEST_TITLE
            ? t("invitePlace", { at: atPlace(shoot.city, locale) })
            : t("invite", { title: shoot.title })}
      </Button>
      {error ? (
        <p role="alert" className="max-w-[22em] pt-2 text-[15px] text-accent">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** For clients with more than one open shoot: all of them in a panel. */
export function OtherShoots({
  photographer,
  shoots,
  newShootHref,
}: {
  photographer: Photographer;
  shoots: ShootChoice[];
  newShootHref: string;
}) {
  const t = useTranslations("publicProfile");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="invite-other"
        className={linkClass}
        onClick={() => setOpen(true)}
      >
        {t("otherShoot")}
      </button>
      <SheetDialog
        open={open}
        onClose={() => setOpen(false)}
        labelledBy={id}
        testId="invite-dialog"
      >
        {(requestClose) => (
          <div className="px-6 pb-8 pt-7">
            <DialogCloseButton label={tCommon("close")} onClick={requestClose} />
            <Heading id={id} className="pb-5 pr-10">
              {t("pickShoot")}
            </Heading>
            <Rows>
              {shoots.map((shoot) => (
                <Row
                  key={shoot.id}
                  title={shoot.title}
                  details={`${shoot.city}, ${formatLongDate(shoot.date, locale)}`}
                  end={<InvitePhotographerButton photographer={photographer} shoot={shoot} short />}
                />
              ))}
            </Rows>
            <TextLink href={newShootHref} className="mt-5">
              {t("newShoot")}
            </TextLink>
          </div>
        )}
      </SheetDialog>
    </>
  );
}
