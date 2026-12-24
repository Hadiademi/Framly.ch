"use client";

import { useEffect, useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PickWord, Segments, sentenceClass, Switch } from "@/components/kit/choice";
import { Field, fieldLabelClass, SelectField } from "@/components/kit/field";
import { PlaceField } from "@/components/kit/place-field";
import { linkClass } from "@/components/kit/text";
import { Button } from "@/components/ui/button";
import { DialogCloseButton, SheetDialog } from "@/components/ui/sheet-dialog";
import { Link, useRouter } from "@/i18n/navigation";
import { cantonLocative, cantonOptions } from "@/lib/canton-names";
import { directoryHref, type DirectoryParams } from "@/lib/directory-params";
import { SHOOT_TYPES } from "@/lib/validation/photographer";

/** Offered below the search field, so most people need not type. */
const PLACES = ["Zürich", "Bern", "Basel", "Luzern", "Lausanne", "Chur"];
const MIN_RATINGS = ["3", "4", "4.5"];
/** What the panel sets; the sentence has the rest. */
const NO_FILTERS: DirectoryParams = {
  q: undefined,
  discipline: undefined,
  minRating: undefined,
  verified: undefined,
  saved: undefined,
  sort: undefined,
};

/**
 * "Ich suche [alles] in der Nähe von [Chur]", with the finer filters behind
 * one quiet word. Everything chosen stands in the address, so it can be
 * shared and the back button undoes it.
 */
export function PhotographerFilters({
  params,
  count,
  home,
  canSave,
}: {
  params: DirectoryParams;
  count: number;
  /** Where the viewer lives, as a first suggestion. */
  home: string | null;
  /** Signed in, so there can be saved photographers. */
  canSave: boolean;
}) {
  const t = useTranslations("directory");
  const tShoot = useTranslations("shoot");
  const locale = useLocale();
  const router = useRouter();
  const { type, near, canton } = params;

  const towns = [...new Set([near, home, ...PLACES])].filter((x): x is string => !!x);
  const placeChoices = [
    {
      value: "",
      label: t("switzerlandOption"),
      href: directoryHref({ ...params, near: undefined, canton: undefined }),
    },
    // A canton comes in with a link or the panel; it is a place like the others.
    ...(canton && !near
      ? [
          {
            value: canton,
            label: cantonOptions(locale).find((c) => c.value === canton)?.label ?? canton,
            href: directoryHref(params),
          },
        ]
      : []),
    ...towns.map((name) => ({
      value: name,
      label: name,
      href: directoryHref({ ...params, near: name, canton: near ? canton : undefined }),
    })),
  ];

  const chosen = [
    params.q && t("named", { name: params.q }),
    params.discipline && tShoot(`disciplines.${params.discipline}`),
    params.minRating && t("fromRatingOf", { rating: params.minRating }),
    near && canton && t("worksInShort", { inCanton: cantonLocative(canton, locale) }),
    params.verified && t("verifiedShort"),
    params.saved && t("savedShort"),
  ].filter(Boolean);

  return (
    <>
      {/* Not a <p>: the panels of the words hold a list. */}
      <div className={sentenceClass}>
        {t.rich(near ? "sentenceNear" : "sentenceWide", {
          type: () => (
            <PickWord
              testId="filter-specialty"
              ariaLabel={t("chooseType")}
              label={type ? tShoot(`types.${type}`) : t("anything")}
              value={type ?? ""}
              choices={[undefined, ...SHOOT_TYPES].map((x) => ({
                value: x ?? "",
                label: x ? tShoot(`types.${x}`) : t("anythingOption"),
                href: directoryHref({ ...params, type: x }),
              }))}
            />
          ),
          // The full stop after it must not wrap onto a line of its own.
          place: (stop) => (
            <span className="whitespace-nowrap">
              <PickWord
                testId="filter-place"
                ariaLabel={t("choosePlace")}
                label={near ?? (canton ? cantonLocative(canton, locale) : t("inSwitzerland"))}
                value={near ?? canton ?? ""}
                choices={placeChoices}
              >
                {(close) => (
                  <PlaceField
                    shown={near ?? ""}
                    testId="filter-near"
                    onPick={(place) => {
                      close();
                      router.push(
                        directoryHref({
                          ...params,
                          near: place.name,
                          canton: near ? canton : undefined,
                        }),
                        { scroll: false }
                      );
                    }}
                  />
                )}
              </PickWord>
              {stop}
            </span>
          ),
        })}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-6 text-mute">
        <p role="status" data-testid="directory-count">
          {[t("count", { count }), ...chosen].join(", ")}
        </p>
        <MoreFilters params={params} count={count} canSave={canSave} />
        {chosen.length > 0 || params.sort ? (
          <Link
            href={directoryHref({
              ...params,
              ...NO_FILTERS,
              canton: near ? undefined : canton,
            })}
            scroll={false}
            data-testid="filter-clear"
            className={`${linkClass} text-ink`}
          >
            {t("clear")}
          </Link>
        ) : null}
      </div>
    </>
  );
}

/**
 * The finer filters in a panel. Nothing changes behind it until the button is
 * pressed, which says how many people there will be.
 */
function MoreFilters({
  params,
  count,
  canSave,
}: {
  params: DirectoryParams;
  count: number;
  canSave: boolean;
}) {
  const t = useTranslations("directory");
  const tCommon = useTranslations("common");
  const tKit = useTranslations("kit");
  const tShoot = useTranslations("shoot");
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(params);
  // null: not known (yet), the button then only says "Anwenden".
  const [found, setFound] = useState<number | null>(count);

  const set = (change: DirectoryParams) => setDraft((d) => ({ ...d, ...change }));
  const query = directoryHref({ ...draft, sort: undefined }).split("?")[1] ?? "";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/directory/count?${query}`, { signal: controller.signal });
        const body = (await res.json()) as { count: number | null };
        setFound(body.count);
      } catch {
        if (!controller.signal.aborted) setFound(null);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const filtered = Object.keys({ ...NO_FILTERS, canton: undefined }).some(
    (key) => draft[key as keyof DirectoryParams]
  );
  const onOff = { on: tKit("on"), off: tKit("off") };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        data-testid="filter-sheet-open"
        className={`${linkClass} text-ink`}
        onClick={() => {
          setDraft(params);
          setFound(count);
          setOpen(true);
        }}
      >
        {t("filters")}
      </button>
      <SheetDialog
        open={open}
        onClose={() => setOpen(false)}
        labelledBy={`${id}-title`}
        testId="filter-sheet"
      >
        {(requestClose) => (
          <form
            className="relative flex flex-col gap-5 px-(--gutter) pt-7 sm:px-9 sm:pt-8"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(directoryHref({ ...draft, q: draft.q?.trim() }), { scroll: false });
              requestClose();
            }}
          >
            <DialogCloseButton label={tCommon("close")} onClick={requestClose} />
            <h2
              id={`${id}-title`}
              className="pr-8 text-[30px] font-medium leading-[1.1] tracking-[-0.03em]"
            >
              {t("filtersTitle")}
            </h2>
            <Field
              small
              type="search"
              label={t("searchName")}
              value={draft.q ?? ""}
              onChange={(e) => set({ q: e.target.value })}
              autoComplete="off"
              data-testid="filter-search"
            />
            <div>
              <p className={fieldLabelClass}>{t("filterDiscipline")}</p>
              <Segments
                className="mt-2 flex"
                testId="filter-discipline"
                label={t("filterDiscipline")}
                value={draft.discipline ?? ""}
                onPick={(v) => set({ discipline: (v || undefined) as DirectoryParams["discipline"] })}
                choices={[
                  { value: "", label: t("allDisciplines") },
                  { value: "photo", label: tShoot("disciplines.photo") },
                  { value: "video", label: tShoot("disciplines.video") },
                ]}
              />
            </div>
            <div>
              <p className={fieldLabelClass}>{t("minRating")}</p>
              <Segments
                className="mt-2 flex"
                testId="filter-minrating"
                label={t("minRating")}
                value={draft.minRating ?? ""}
                onPick={(v) => set({ minRating: v || undefined })}
                choices={[
                  { value: "", label: t("anyRating") },
                  ...MIN_RATINGS.map((r) => ({ value: r, label: t("fromRating", { rating: r }) })),
                ]}
              />
            </div>
            <SelectField
              small
              label={t("filterCanton")}
              value={draft.canton ?? ""}
              onChange={(e) =>
                set({ canton: (e.target.value || undefined) as DirectoryParams["canton"] })
              }
              data-testid="filter-canton"
            >
              <option value="">{t("allCantons")}</option>
              {cantonOptions(locale).map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              small
              label={t("sortLabel")}
              value={draft.sort ?? (params.near ? "" : "rating")}
              onChange={(e) =>
                set({ sort: (e.target.value || undefined) as DirectoryParams["sort"] })
              }
              data-testid="filter-sort"
            >
              {params.near ? <option value="">{t("sortNearest")}</option> : null}
              <option value="rating">{t("sortRating")}</option>
              <option value="newest">{t("sortNewest")}</option>
              <option value="price">{t("sortPriceAsc")}</option>
            </SelectField>
            <div>
              <div className="flex items-center justify-between gap-6">
                <span aria-hidden="true">{t("verifiedOnly")}</span>
                <Switch
                  {...onOff}
                  testId="filter-verified"
                  label={t("verifiedOnly")}
                  checked={!!draft.verified}
                  onChange={(v) => set({ verified: v ? "1" : undefined })}
                />
              </div>
              {canSave ? (
                <div className="flex items-center justify-between gap-6">
                  <span aria-hidden="true">{t("savedOnly")}</span>
                  <Switch
                    {...onOff}
                    testId="filter-saved"
                    label={t("savedOnly")}
                    checked={!!draft.saved}
                    onChange={(v) => set({ saved: v ? "1" : undefined })}
                  />
                </div>
              ) : null}
            </div>
            {filtered ? (
              <button
                type="button"
                data-testid="filter-sheet-reset"
                className={`${linkClass} self-start`}
                onClick={() => set({ ...NO_FILTERS, canton: undefined })}
              >
                {t("clear")}
              </button>
            ) : null}
            <div className="sticky bottom-0 bg-paper pb-6 pt-3">
              <Button type="submit" size="lg" data-testid="filter-sheet-apply">
                {found === null ? t("apply") : t("showResults", { count: found })}
              </Button>
            </div>
          </form>
        )}
      </SheetDialog>
    </>
  );
}
