"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MonthGrid, monthOf, shiftMonth } from "@/components/kit/month";
import { useToast } from "@/components/ui/toaster";
import { addUnavailableDate, removeUnavailableDate } from "@/lib/actions/availability";
import { formatDayMonth, regionTag } from "@/lib/format";

/** So far ahead a day can be blocked. */
const MONTHS_AHEAD = 24;

/** The photographer's calendar: a tap blocks a day or frees it, booked days stay. */
export function FreeDays({
  today,
  blocked: initial,
  booked,
}: {
  /** In Switzerland, YYYY-MM-DD like all days here. */
  today: string;
  blocked: string[];
  booked: string[];
}) {
  const t = useTranslations("profile");
  const tErr = useTranslations("errors");
  const locale = useLocale();
  const { toast } = useToast();
  const [month, setMonth] = useState(monthOf(today));
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(new Set(initial));
  const bookedDays = new Set(booked);
  const bookedNow = [...bookedDays].filter((day) => monthOf(day) === month).sort();

  function mark(day: string, busy: boolean) {
    setBlocked((before) => {
      const next = new Set(before);
      if (busy) next.add(day);
      else next.delete(day);
      return next;
    });
  }

  async function toggle(day: string) {
    if (bookedDays.has(day)) return;
    const busy = !blocked.has(day);
    mark(day, busy);
    const save = busy ? addUnavailableDate : removeUnavailableDate;
    const result = await save(day).catch(() => null);
    if (result?.ok) return;
    // Back, and said aloud: a day that only looks blocked can still be booked.
    mark(day, !busy);
    toast(tErr("generic"), { variant: "error" });
  }

  return (
    <>
      <MonthGrid
        month={month}
        onMonth={setMonth}
        firstMonth={monthOf(today)}
        lastMonth={shiftMonth(monthOf(today), MONTHS_AHEAD)}
        busy={new Set([...blocked, ...booked])}
        firstDay={today}
        onDay={(day) => void toggle(day)}
        isPressed={(day) => blocked.has(day) || bookedDays.has(day)}
        dayLabel={(day, date) => t(bookedDays.has(day) ? "dayBooked" : "dayBlock", { date })}
        testId="free-day"
      />
      <p className="text-mute">
        {t("freeHint")}
        {bookedNow.length > 0
          ? ` ${t("freeBooked", {
              days: new Intl.ListFormat(regionTag(locale), { type: "conjunction" }).format(
                bookedNow.map((day) => formatDayMonth(day, locale))
              ),
            })}`
          : null}
      </p>
    </>
  );
}
