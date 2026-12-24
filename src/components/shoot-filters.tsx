"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { PickWord, pickRowClass, sentenceClass, type Choice } from "@/components/kit/choice";
import { Field, SelectField } from "@/components/kit/field";
import { PlaceField } from "@/components/kit/place-field";
import { linkClass } from "@/components/kit/text";
import { cantonLocative, cantonOptions } from "@/lib/canton-names";
import { formatChfAmount } from "@/lib/format";
import { DISCIPLINES, SHOOT_TYPES, type CANTONS } from "@/lib/validation/photographer";

/** Kilometres to choose from; farther is the whole country. */
const DISTANCES = [25, 50, 100];
const BUDGETS = [500, 1000, 2000, 5000];

/** What the address of the page says, checked by the page. */
export type ShootSearch = {
  type?: string;
  canton?: (typeof CANTONS)[number];
  discipline?: string;
  budgetMax?: string;
  q?: string;
  near?: string;
  km?: string;
  /** Without it the nearest come first. Not together with `km`. */
  sort?: "new";
};

/**
 * What to show, as a sentence whose words can be changed, and below it the
 * finer choices. Every choice is a link: it has an address of its own.
 */
export function ShootFilters({
  search,
  place,
  home,
}: {
  search: ShootSearch;
  /** Where the distances are counted from: the picked place or the own town. */
  place: string | null;
  /** The viewer's own town. */
  home: string | null;
}) {
  const t = useTranslations("browse");
  const tShoot = useTranslations("shoot");
  const tKit = useTranslations("kit");
  const locale = useLocale();
  const router = useRouter();
  const { type = "", canton, discipline = "", budgetMax = "", q = "", km = "" } = search;

  const newest = search.sort === "new";

  /** Any change starts again on the first page. */
  function href(changes: ShootSearch) {
    const next = Object.entries({ ...search, ...changes }).filter(([, value]) => value);
    return next.length > 0 ? `/shoots?${new URLSearchParams(next)}` : "/shoots";
  }
  const go = (changes: ShootSearch) => router.push(href(changes), { scroll: false });

  const types: Choice[] = [
    { value: "", label: t("everything"), href: href({ type: undefined }) },
    ...SHOOT_TYPES.map((v) => ({
      value: v,
      label: tShoot(`types.${v}`),
      href: href({ type: v }),
    })),
  ];
  // How far and which canton answer the same question, so one replaces the other.
  const scopes: Choice[] = [
    { value: "", label: t("country"), href: href({ km: undefined, canton: undefined }) },
    ...(place
      ? DISTANCES.map((d) => ({
          value: String(d),
          label: t("km", { km: d }),
          href: href({ km: String(d), canton: undefined, sort: undefined }),
        }))
      : []),
  ];

  const words = {
    type: () => (
      <PickWord
        label={type ? tShoot(`types.${type}`) : t("everythingWord")}
        ariaLabel={t("typeLabel")}
        value={type}
        choices={types}
        testId="filter-type"
      />
    ),
    scope: () => (
      <PickWord
        label={
          km ? t("km", { km }) : canton ? cantonLocative(canton, locale) : t("countryWord")
        }
        ariaLabel={t("scopeLabel")}
        value={canton ? canton : km}
        choices={scopes}
        testId="filter-scope"
      >
        {(close) => (
          <SelectField
            small
            className="w-full pb-2"
            label={t("cantonLabel")}
            value={canton ?? ""}
            data-testid="filter-canton"
            onChange={(e) => {
              go({ canton: e.target.value as ShootSearch["canton"], km: undefined });
              close();
            }}
          >
            <option value="">{t("allCantons")}</option>
            {cantonOptions(locale).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        )}
      </PickWord>
    ),
    place: () => (
      <PickWord
        label={newest ? t("newestWord") : (place ?? t("placeWord"))}
        ariaLabel={t("placeLabel")}
        value={newest ? "new" : (search.near ?? "")}
        choices={[
          ...(search.near || newest
            ? [
                {
                  value: "",
                  label: home ? t("ownPlace", { place: home }) : t("noPlace"),
                  href: href({ near: undefined, km: home ? km : undefined, sort: undefined }),
                },
              ]
            : []),
          // Without a place the newest come first anyway.
          ...(place && !km
            ? [{ value: "new", label: t("newestFirst"), href: href({ sort: "new" }) }]
            : []),
        ]}
        testId="filter-place"
      >
        {(close) => (
          <PlaceField
            shown={newest ? "" : (place ?? "")}
            testId="filter-near"
            onPick={(next) => {
              go({ near: next.name, sort: undefined });
              close();
            }}
          />
        )}
      </PickWord>
    ),
  };

  const refined = !!(type || canton || discipline || budgetMax || q || km);
  const budget = (chf: number) => t("budgetUpTo", { amount: formatChfAmount(chf) });

  return (
    <div className="flex flex-col gap-4">
      <div className={sentenceClass}>
        {t.rich(
          km
            ? "sentenceKm"
            : canton
              ? newest
                ? "sentenceCantonNewest"
                : "sentenceCanton"
              : newest
                ? "sentenceNewest"
                : "sentence",
          words
        )}
      </div>
      <div className={pickRowClass}>
        <PickWord
          quiet
          label={discipline ? t(`only.${discipline}`) : t("bothDisciplines")}
          ariaLabel={tShoot("discipline")}
          value={discipline}
          choices={[
            { value: "", label: t("bothDisciplines"), href: href({ discipline: undefined }) },
            ...DISCIPLINES.map((v) => ({
              value: v,
              label: t(`only.${v}`),
              href: href({ discipline: v }),
            })),
          ]}
          testId="filter-discipline"
        />
        <PickWord
          quiet
          label={budgetMax ? budget(Number(budgetMax)) : t("anyBudget")}
          ariaLabel={tShoot("budget")}
          value={budgetMax}
          choices={[
            { value: "", label: t("anyBudget"), href: href({ budgetMax: undefined }) },
            ...BUDGETS.map((chf) => ({
              value: String(chf),
              label: budget(chf),
              href: href({ budgetMax: String(chf) }),
            })),
          ]}
          testId="filter-budget"
        >
          {(close) => (
            <Ask
              label={t("budgetOther")}
              submit={tKit("show")}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              initial={budgetMax}
              testId="filter-budget-other"
              onSubmit={(value) => {
                go({ budgetMax: value });
                close();
              }}
            />
          )}
        </PickWord>
        <PickWord
          quiet
          label={q ? t("titleHas", { q }) : t("anyTitle")}
          ariaLabel={t("titleLabel")}
          value={q}
          choices={
            q ? [{ value: "", label: t("anyTitleChoice"), href: href({ q: undefined }) }] : []
          }
          testId="filter-title"
        >
          {(close) => (
            <Ask
              label={t("titleLabel")}
              submit={tKit("show")}
              maxLength={80}
              initial={q}
              testId="filter-title-input"
              onSubmit={(value) => {
                go({ q: value });
                close();
              }}
            />
          )}
        </PickWord>
        {refined ? (
          <Link
            href={href({
              type: undefined,
              canton: undefined,
              discipline: undefined,
              budgetMax: undefined,
              q: undefined,
              km: undefined,
            })}
            scroll={false}
            className={linkClass}
            data-testid="filter-clear"
          >
            {t("clear")}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** One field with a button, in the panel of a word. */
function Ask({
  label,
  submit,
  initial,
  testId,
  onSubmit,
  ...input
}: {
  label: string;
  submit: string;
  initial: string;
  testId: string;
  onSubmit: (value: string) => void;
} & Pick<React.ComponentProps<"input">, "inputMode" | "pattern" | "maxLength">) {
  const [value, setValue] = useState(initial);
  return (
    <form
      className="flex w-full items-end gap-5 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(value.trim());
      }}
    >
      <Field
        small
        label={label}
        className="min-w-0 flex-1"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        data-testid={testId}
        enterKeyHint="search"
        autoComplete="off"
        {...input}
      />
      <button type="submit" className={linkClass}>
        {submit}
      </button>
    </form>
  );
}
