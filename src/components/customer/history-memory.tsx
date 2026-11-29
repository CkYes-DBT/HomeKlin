"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";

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

export function BackToHistoryLink({ className, children }: { className: string; children: ReactNode }) {
  const [href, setHref] = useState("/orders");
  useEffect(() => {
    try {
      const seen = window.sessionStorage.getItem(key);
      if (seen?.startsWith("/orders")) setHref(seen);
    } catch {
      // Storage blocked: the way back stays the plain list.
    }
  }, []);
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
