import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button-link";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/dal";

// A visitor on a phone (QA 2026-11-29, TAM_023, and a second finding: no sign-up on phones): "Masuk" as a
// text link and "Daftar" as the forest pill, in the header's one row. Tight but legible: 14 px text and
// 12 to 14 px of padding, 44 px targets, so the language link, both links and the 126 px wordmark fit a
// 360 px row in both languages (e2e/landing-signin.mobile.spec.ts); under 360 px the padding tightens
// again so a 320 px row overflows less than the old "Pesan sekarang" row did. Shown below 640 px only (the parent
// hides it from there; the wider header has AccountSlot and "Pesan sekarang").
function GuestLinks() {
  const t = useTranslations("AccountChip");
  return (
    <>
      <Link
        href="/login"
        className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full px-2.5 max-[359px]:px-1 text-sm font-semibold whitespace-nowrap text-ink transition-colors duration-150 ease-out-quart hover:bg-sunken active:bg-lime-wash"
      >
        {t("signIn")}
      </Link>
      <ButtonLink href="/signup" variant="forest" hideArrowOnPhones className="max-[359px]:px-2.5!">
        {t("signUp")}
      </ButtonLink>
    </>
  );
}

// Stands in while the session is read: the visitor's links, not shown and not reachable, so the
// language link beside them already sits where it will (most users are visitors; a signed-in user's
// "Pesan sekarang" is a little wider). It reads the session, so it always sits inside <Suspense>.
export function HeaderPhoneActionsFallback() {
  return (
    <div className="invisible flex items-center gap-1" aria-hidden="true">
      <GuestLinks />
    </div>
  );
}

// A signed-in user keeps "Pesan sekarang" in the header on phones, as before. The hero's big button
// serves the visitor, who needs an account to order.
export async function HeaderPhoneActions() {
  const [user, t] = await Promise.all([getCurrentUser(), getTranslations("MarketingHeader")]);
  if (user) {
    return (
      <ButtonLink href="/services" variant="forest" hideArrowOnPhones>
        {t("cta")}
      </ButtonLink>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <GuestLinks />
    </div>
  );
}
