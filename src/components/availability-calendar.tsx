"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MonthGrid, monthOf } from "@/components/kit/month";
import { formatDayMonth, zurichDayKey } from "@/lib/format";

/**
 * When a photographer is not free, month by month. With the date of the
 * reader's own shoot it opens there and says whether that day is taken.
 */
export function AvailabilityCalendar({
  busyDates,
  shootDate = null,
}: {
  busyDates: readonly string[];
  shootDate?: string | null;
}) {
  const t = useTranslations("publicProfile");
  const locale = useLocale();
  const today = zurichDayKey(new Date().toISOString());
  const [month, setMonth] = useState(monthOf(shootDate ?? today));
  const busy = new Set(busyDates);
  const taken = shootDate !== null && busy.has(shootDate);

  return (
    <>
      <MonthGrid
        month={month}
        onMonth={setMonth}
        firstMonth={monthOf(today)}
        busy={busy}
        picked={taken ? null : shootDate}
        firstDay={today}
        dayLabel={(iso, date) => (busy.has(iso) ? t("busyDay", { date }) : date)}
        testId="availability"
      />
      <p className="pt-2 text-mute">
        {shootDate
          ? t(taken ? "dayBusy" : "dayFree", { date: formatDayMonth(shootDate, locale) })
          : t(busyDates.length > 0 ? "struckIsBusy" : "nothingBusy")}
      </p>
    </>
  );
}
