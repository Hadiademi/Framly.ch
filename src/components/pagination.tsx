import { getTranslations } from "next-intl/server";
import { TextLink } from "@/components/kit/text";

/**
 * Back and forth between the pages of a list, without JavaScript. `params` are
 * the current search params (minus `page`), so the filters stay; `basePath` is
 * the route without the locale ("/shoots"). Renders nothing for one page.
 */
export async function Pagination({
  page,
  totalPages,
  params,
  basePath,
}: {
  page: number;
  totalPages: number;
  params: Record<string, string | undefined>;
  basePath: string;
}) {
  if (totalPages <= 1) return null;
  const t = await getTranslations("pagination");

  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) sp.set(k, v);
    }
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <nav
      aria-label={t("label")}
      data-testid="pagination"
      className="flex flex-wrap items-baseline gap-x-6"
    >
      {/* On a line of its own on phones, or the second link would wrap alone. */}
      <span className="tabular text-mute max-lg:basis-full">
        {t("status", { page, total: totalPages })}
      </span>
      {page > 1 ? <TextLink href={href(page - 1)}>{t("prev")}</TextLink> : null}
      {page < totalPages ? <TextLink href={href(page + 1)}>{t("next")}</TextLink> : null}
    </nav>
  );
}
