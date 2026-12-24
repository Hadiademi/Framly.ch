"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Caption, PhotoStrip } from "@/components/kit/photos";
import { linkClass, Verified } from "@/components/kit/text";
import { whereText } from "@/components/kit/words";
import { PersonPicture, personFigureProps } from "@/components/person-figure";
import { invitePhotographerAction } from "@/lib/actions/invites";
import { errorKey } from "@/lib/error-messages";
import type { NearbyPhotographer } from "@/lib/nearby-photographers";

/** Photographers to invite to a shoot, each with their work. */
export function InviteStrip({
  shootId,
  people: suggested,
}: {
  shootId: string;
  people: NearbyPhotographer[];
}) {
  const tKit = useTranslations("kit");
  // Inviting refreshes the page, and the server then suggests others; whoever
  // was just invited stays in place and says so.
  const [people] = useState(suggested);

  return (
    <PhotoStrip>
      {people.map((person) => (
        <div key={person.id} {...personFigureProps(person)}>
          <Link href={`/photographers/${person.id}`} className="block" tabIndex={-1}>
            <PersonPicture person={person} sizes="(max-width: 999px) 84vw, 45vw" />
          </Link>
          <Caption
            who={
              <Link href={`/photographers/${person.id}`} className="hover:underline">
                {person.name}
              </Link>
            }
            beside={person.verified ? <Verified>{tKit("verified")}</Verified> : null}
            left={whereText(tKit, person.city, person.km)}
          />
          <Invite shootId={shootId} person={person} />
        </div>
      ))}
    </PhotoStrip>
  );
}

function Invite({ shootId, person }: { shootId: string; person: NearbyPhotographer }) {
  const t = useTranslations("shootDetail.invite");
  const tErr = useTranslations("errors");
  const [invited, setInvited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);

  // The button is gone then: whoever goes on with the keyboard goes on here.
  useEffect(() => {
    if (invited) status.current?.focus({ preventScroll: true });
  }, [invited]);

  function invite() {
    setError(null);
    startTransition(async () => {
      const res = await invitePhotographerAction(person.id, shootId);
      // Invited already, in another window: the wish is fulfilled.
      if (res.ok || res.error === "already_invited") setInvited(true);
      else setError(tErr(errorKey(res.error)));
    });
  }

  return (
    <div>
      {invited ? null : (
        <button
          type="button"
          className={linkClass}
          disabled={isPending}
          aria-label={t("inviteName", { name: person.name })}
          onClick={invite}
        >
          {t("invite")}
        </button>
      )}
      <p ref={status} tabIndex={-1} role="status" className={invited ? "leading-[44px] text-mute" : "text-accent"}>
        {invited ? t("invited") : error}
      </p>
    </div>
  );
}
