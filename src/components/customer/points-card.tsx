import { Coins } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { readMyPoints } from "@/lib/points/points";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jakartaDayOf } from "./booking-query";
import { flowCard, flowCardTitle } from "./flow-styles";
import { getSlotLabels } from "./slot-labels";

const shownEntries = 5;

// "Poin refund" on the customer's home (2026-12-01): the balance and where it came from or went, read with
// their own session. Left out for a customer who never had any.
export async function PointsCard({ now }: { now: Date }) {
  const { balance, entries } = await readMyPoints(await createSupabaseServerClient({ writeCookies: false }));
  if (entries.length === 0) return null;
  const locale = await getLocale();
  const [t, labels] = await Promise.all([getTranslations("Points"), getSlotLabels(locale)]);
  return (
    <section aria-labelledby="poin-refund" className={flowCard}>
      <h2 id="poin-refund" className={flowCardTitle}>
        {t("title")}
      </h2>
      <p className="mt-4 flex items-center gap-3 font-display text-price font-semibold text-ink tabular-nums">
        <Coins className="size-6 shrink-0 text-primary" aria-hidden="true" />
        {t("amount", { points: balance })}
      </p>
      <p className="mt-2 text-sm text-ink-muted">{t("body")}</p>
      <ul aria-label={t("historyLabel")} className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-sm">
        {entries.slice(0, shownEntries).map((entry) => (
          <li key={`${entry.kind}-${entry.orderId}`} className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 text-ink">
              {t(entry.kind, { code: entry.orderCode })}
              <span className="block text-xs text-ink-muted">{labels.day({ date: jakartaDayOf(entry.at, now).date, relative: null })}</span>
            </span>
            <span className="shrink-0 font-semibold text-ink tabular-nums">
              {entry.kind === "earned" ? "+" : "-"}
              {t("amount", { points: entry.points })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
