import { ArrowRight, Coins } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { readMyPoints } from "@/lib/points/points";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { flowCard, flowCardTitle, flowPrimaryButton } from "./flow-styles";

// What a customer can do about a paid order that did not take place (2026-12-01): their points for it, when
// it gave any (an order from before the points gives none), and "Pesan lagi".
export async function OrderMissed({ orderId }: { orderId: string }) {
  const [t, points] = await Promise.all([
    getTranslations("Points"),
    createSupabaseServerClient({ writeCookies: false }).then(readMyPoints),
  ]);
  const earned = points.entries.find((entry) => entry.kind === "earned" && entry.orderId === orderId)?.points;
  return (
    <section aria-labelledby="pesan-lagi" className={`${flowCard} flex flex-col items-start gap-3`}>
      <h2 id="pesan-lagi" className={flowCardTitle}>
        {t("missedTitle")}
      </h2>
      {earned ? (
        <p className="flex items-start gap-2 text-ink">
          <Coins className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <span>{t("missedBody", { points: t("amount", { points: earned }) })}</span>
        </p>
      ) : null}
      <Link href="/services" className={`${flowPrimaryButton} w-auto`}>
        {t("bookAgain")}
        <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
      </Link>
    </section>
  );
}
