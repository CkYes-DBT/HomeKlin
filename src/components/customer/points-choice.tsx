"use client";

import { Coins, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { flowCard, flowCardTitle, flowOutlineButton } from "./flow-styles";

export type PointsOffer = { balanceText: string; useText: string; restText: string; whole: boolean };

// Step 3's "Pakai poin" (2026-12-01): the customer's refund points and what they would pay of this order,
// all of it or a part. Shown only while there are points and no method is charged; pressing it is the choice.
export function PointsChoice({ offer, busy, onUse }: { offer: PointsOffer; busy: boolean; onUse: () => void }) {
  const t = useTranslations("Points");
  return (
    <section aria-labelledby="pakai-poin" className={`${flowCard} flex flex-col items-start gap-3`}>
      <h2 id="pakai-poin" className={flowCardTitle}>
        {t("useTitle")}
      </h2>
      <p className="flex items-start gap-2 text-ink">
        <Coins className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <span>{t(offer.whole ? "useWhole" : "usePart", { balance: offer.balanceText, use: offer.useText, rest: offer.restText })}</span>
      </p>
      <button type="button" onClick={onUse} disabled={busy} className={`${flowOutlineButton} w-fit`}>
        {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
        {t(offer.whole ? "payWhole" : "payPart", { use: offer.useText })}
      </button>
    </section>
  );
}
