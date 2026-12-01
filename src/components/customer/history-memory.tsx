"use client";

import { BackLink } from "@/components/ui/back-link";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

// "Kembali ke riwayat pesanan" returns to the month and filter the customer was looking at (QA
// 2026-11-29, CUS_022). The history page notes its own address in this tab; an order's page reads it.
// Without it (a link from elsewhere, storage blocked) the way back is the plain list.

const key = "homeklin:riwayat";

export function RememberHistory({ href }: { href: string }) {
  useEffect(() => {
    try {
      window.sessionStorage.setItem(key, href);
    } catch {
      // Storage blocked: the way back stays the plain list.
    }
  }, [href]);
  return null;
}

/** The tab's storage tells nobody when it changes; the link reads it each time it renders. */
const subscribe = () => () => {};

function remembered(): string {
  try {
    const seen = window.sessionStorage.getItem(key);
    return seen?.startsWith("/orders") ? seen : "/orders";
  } catch {
    // Storage blocked: the way back stays the plain list.
    return "/orders";
  }
}

export function BackToHistoryLink({ className, children }: { href?: string; className: string; children: ReactNode }) {
  const href = useSyncExternalStore(subscribe, remembered, () => "/orders");
  return (
    <BackLink href={href} className={className}>
      {children}
    </BackLink>
  );
}
