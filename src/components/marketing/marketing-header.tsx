import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AccountSlot } from "@/components/auth/account-slot";
import { Wordmark } from "@/components/brand/wordmark";
import { LanguageSwitch } from "@/components/shell/language-switch";
import { ButtonLink } from "@/components/ui/button-link";
import { Link } from "@/i18n/navigation";
import { HeaderPhoneActions, HeaderPhoneActionsFallback } from "./header-phone-actions";
import { landingContainer } from "./landing-layout";

// In-page sections: plain anchors, the same in both languages.
const sectionLinks = [
  { href: "#layanan", key: "services" },
  { href: "#cara-kerja", key: "howItWorks" },
  { href: "#keamanan", key: "safety" },
  { href: "#pertanyaan", key: "questions" },
] as const;

const linkClass =
  "inline-flex min-h-touch items-center rounded-full px-4 text-sm font-medium text-ink-muted transition-colors duration-150 ease-out-quart hover:bg-sunken hover:text-ink active:bg-lime-wash";

// The landing page's own header (markdown/design.md, Layout): from 1024 px a 44 px dark utility bar
// with a plain price promise, the help link and the language switch, which scrolls away, then one
// 64 px row that stays: wordmark, the in-page links in the middle, and the one primary action,
// "Pesan sekarang". Below 1024 px the switch joins that row: the full ID | EN toggle from 640 px,
// and on phones one link to the other language, measured to fit a 360 px row beside the wordmark
// and the two links below (the pill drops its arrow circle there). The footer carries the help link on phones.
// T5: from 640 px "Masuk" (or, once signed in, the account chip with the first name) sits before
// "Pesan sekarang", which opens the booking flow at step 1 (/services). On phones (below 640 px) a visitor
// gets "Masuk" and "Daftar" in that place instead (./header-phone-actions.tsx; the hero still has the big
// "Pesan sekarang"), and a signed-in user keeps "Pesan sekarang". The session is read behind <Suspense>,
// so the rest of the header stays prerendered. Each part is shown by its own wrapper, and the hidden
// ones are display: none, so a screen reader meets one of each.
export function MarketingHeader() {
  const t = useTranslations("MarketingHeader");
  return (
    <header className="sticky top-0 z-(--z-sticky) bg-canvas lg:-top-utility-bar">
      <div className="on-dark-focus hidden h-utility-bar bg-band text-on-band lg:block">
        <div className={`${landingContainer} flex h-full items-center justify-between gap-6 text-xs`}>
          <p className="text-on-band-muted">{t("promise")}</p>
          <div className="flex items-center gap-3">
            <Link
              href="/support"
              className="inline-flex min-h-touch items-center rounded-full px-3 font-semibold text-on-band transition-colors duration-150 ease-out-quart hover:text-lime"
            >
              {t("help")}
            </Link>
            <LanguageSwitch palette="forest" onDark />
          </div>
        </div>
      </div>
      <div className="border-b border-border">
        <div className={`${landingContainer} flex h-16 items-center justify-between gap-1 sm:gap-4`}>
          <Link href="/" className="inline-flex min-h-touch shrink-0 items-center rounded-full">
            <Wordmark palette="forest" />
          </Link>
          <nav aria-label={t("nav")} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {sectionLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className={linkClass}>
                    {t(`links.${link.key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-1 sm:gap-3">
            <div className="flex sm:hidden">
              <LanguageSwitch palette="forest" compact />
            </div>
            <div className="hidden sm:flex lg:hidden">
              <LanguageSwitch palette="forest" />
            </div>
            <div className="hidden sm:flex">
              <Suspense fallback={null}>
                <AccountSlot palette="forest" showName />
              </Suspense>
            </div>
            <div className="hidden sm:flex">
              <ButtonLink href="/services" variant="forest">
                {t("cta")}
              </ButtonLink>
            </div>
            <div className="flex sm:hidden">
              <Suspense fallback={<HeaderPhoneActionsFallback />}>
                <HeaderPhoneActions />
              </Suspense>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
