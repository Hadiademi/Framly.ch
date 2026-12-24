"use client";

import { useTranslations } from "next-intl";
import { Facts } from "@/components/kit/rows";
import type { StoredPhoto } from "@/lib/portfolio-photo";
import type { VerificationStatus } from "@/lib/profile-completeness";
import { BioRow, NameRow, PlaceRow, useBasics, type Basics } from "./basics-rows";
import { CoverRow } from "./cover-row";
import { DetailsRows, type Details } from "./details-rows";
import { PortraitRow } from "./portrait-row";
import { VerificationRow } from "./verification-row";

/** What clients read about a photographer, each line to be changed in place. */
export function PublicRows({
  initial,
  avatarUrl,
  details,
  cover,
  hasPhotos,
  verification,
}: {
  initial: Basics;
  avatarUrl: string | null;
  /** Null until the first setup is done. */
  details: Details | null;
  cover: StoredPhoto | null;
  hasPhotos: boolean;
  verification: VerificationStatus;
}) {
  const t = useTranslations("profile");
  const [basics, saveBasics] = useBasics(initial);
  const own = { basics, saveBasics };

  return (
    <Facts>
      <PortraitRow name={basics.displayName} url={avatarUrl} />
      <NameRow {...own} label={t("nameStudio")} />
      <PlaceRow {...own} />
      <BioRow {...own} />
      <DetailsRows initial={details} />
      {details ? (
        <>
          <CoverRow cover={cover} hasPhotos={hasPhotos} />
          <VerificationRow status={verification} />
        </>
      ) : null}
    </Facts>
  );
}
