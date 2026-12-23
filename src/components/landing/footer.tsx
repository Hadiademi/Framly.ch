"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { setTheme, useTheme } from "@/lib/use-theme";
import { LocaleLinks } from "./locale-links";
import s from "./landing.module.css";

export function LandingFooter({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("landing");
  const tLegal = useTranslations("legal");
  const theme = useTheme();
  return (
    <footer className={s.footer} data-testid="site-footer">
      <nav aria-label={t("footerNav")}>
        <span>© 2026 Framly</span>
        <Link href="/contact">{tLegal("footerContact")}</Link>
        <Link href="/impressum">{tLegal("footerImpressum")}</Link>
        <Link href="/datenschutz">{tLegal("footerDatenschutz")}</Link>
        <Link href="/agb">{tLegal("footerAgb")}</Link>
        <a href="https://www.instagram.com/framly.ch" target="_blank" rel="noopener noreferrer">
          {tLegal("footerInstagram")}
        </a>
      </nav>
      <div>
        <LocaleLinks persist={signedIn} className={s.footerLocales} />
        <button
          type="button"
          data-testid="landing-theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {t(theme === "dark" ? "lightView" : "darkView")}
        </button>
      </div>
    </footer>
  );
}
