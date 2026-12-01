"use client";

import { ArrowLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseOrderQuery, serviceStepHref } from "@/components/customer/order-query";
import { BackLink } from "@/components/ui/back-link";

type Props = { home: string; services: string; support: string; className: string };

/** The choice of service and time the sign-in page was reached from (?next=/pesan?...), or null. */
export function orderingFrom(next: string | null): string | null {
  if (next === null || !/^\/pesan(\?|$)/.test(next)) return null;
  return serviceStepHref(parseOrderQuery(Object.fromEntries(new URLSearchParams(next.split("?")[1] ?? ""))));
}

// The sign-in pages' way back (2026-12-01): to the choice of service, kept in the address, for a visitor who
// was ordering, or to the help page for one who came to ask; the landing page for anyone else.
export function AuthBackLink({ home, services, support, className }: Props) {
  const next = useSearchParams().get("next");
  const ordering = orderingFrom(next);
  if (next === "/support") return <AuthBack href="/support" label={support} className={className} />;
  return <AuthBack href={ordering ?? "/"} label={ordering ? services : home} className={className} />;
}

export function AuthBack({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <BackLink
      href={href}
      className={`${className} min-h-touch items-center gap-2 rounded-sm font-semibold text-primary underline decoration-1 underline-offset-4 transition-colors duration-150 ease-out-quart hover:decoration-2 active:text-band`}
    >
      <ArrowLeft className="size-4.5 shrink-0" aria-hidden="true" />
      {label}
    </BackLink>
  );
}
