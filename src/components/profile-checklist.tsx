"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Heading, HeadRow, TextLink } from "@/components/kit/text";
import { buttonClass } from "@/components/ui/button";
import { useMoment } from "@/components/ui/moment";
import {
  browserMomentStorage,
  markMomentSeen,
  shouldCelebrateCompletion,
} from "@/lib/moment-once";
import { Link } from "@/i18n/navigation";
import type { ProfileCompleteness } from "@/lib/profile-completeness";

/** Besides the first one, so many more are named. */
const MORE = 3;

/**
 * What a photographer's profile still lacks: the thing that counts most in
 * plain words with a way to do it, the next ones as links. Draws nothing once
 * the profile is complete.
 */
export function ProfileChecklist({
  result,
  userId,
}: {
  result: ProfileCompleteness;
  userId: string;
}) {
  const t = useTranslations("checklist");
  // After celebrating the moment it got there (see CompletionMoment).
  if (result.score >= 100) return <CompletionMoment userId={userId} score={result.score} />;

  const [first, ...rest] = result.items.filter((i) => !i.done);

  return (
    <div>
      <CompletionMoment userId={userId} score={result.score} />
      <HeadRow align="end">
        <Heading second={t(`why.${first.key}`)}>{t(`missing.${first.key}`)}</Heading>
        <Link href={first.href} className={buttonClass("secondary", "lg")}>
          {t(`item.${first.key}`)}
        </Link>
      </HeadRow>
      <p className="text-mute">
        {t("progress", { percent: result.score })}
        {rest.length > 0 ? ` ${t("alsoMissing")}` : null}
      </p>
      {rest.length > 0 ? (
        <p className="flex flex-wrap gap-x-6">
          {rest.slice(0, MORE).map((item) => (
            <TextLink key={item.key} href={item.href}>
              {t(`item.${item.key}`)}
            </TextLink>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Celebrates the step to 100% once, on a device that saw the profile
 * incomplete (so long-complete profiles never get a surprise party). Mounted
 * on both sides of the threshold: below 100 it only records that fact.
 */
function CompletionMoment({ userId, score }: { userId: string; score: number }) {
  const tm = useTranslations("moments.profileComplete");
  const tMoments = useTranslations("moments");
  const { celebrate } = useMoment();
  useEffect(() => {
    const storage = browserMomentStorage();
    if (!shouldCelebrateCompletion(storage, userId, score)) return;
    markMomentSeen(storage, `profile-complete:${userId}`);
    celebrate({
      title: tm("title"),
      body: tm("body"),
      primary: { label: tm("view"), href: `/photographers/${userId}` },
      secondary: { label: tMoments("close") },
    });
    // tm/tMoments are stable per locale; the threshold is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, score, celebrate]);
  return null;
}
