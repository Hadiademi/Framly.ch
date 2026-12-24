import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LocaleLinks } from "@/components/landing/locale-links";
import s from "./shell.module.css";

/** Footer of every page but the landing page: legal links and the languages. */
export async function SiteFooter({ signedIn = false }: { signedIn?: boolean }) {
  const [t, tLanding] = await Promise.all([
    getTranslations("legal"),
    getTranslations("landing"),
  ]);

  return (
    // data-tabs: room for the phone's tab bar, which only signed-in people have.
    <footer data-testid="site-footer" data-tabs={signedIn || undefined} className={s.foot}>
      <nav aria-label={tLanding("footerNav")} className="flex flex-wrap gap-x-4 lg:gap-x-6">
        <span>© 2026 Framly</span>
        <span>{t("footerRelief")}</span>
        <Link href="/contact">{t("footerContact")}</Link>
        <Link href="/impressum">{t("footerImpressum")}</Link>
        <Link href="/datenschutz">{t("footerDatenschutz")}</Link>
        <Link href="/agb">{t("footerAgb")}</Link>
        <a
          href="https://www.instagram.com/framly.ch"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("footerInstagram")}
        </a>
      </nav>
      <LocaleLinks persist={signedIn} className={s.locales} />
    </footer>
  );
}
