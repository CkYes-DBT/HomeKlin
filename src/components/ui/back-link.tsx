"use client";

import type { MouseEvent, ReactNode } from "react";
import { previousVisit } from "@/components/shell/flow-memory";
import { Link, useRouter } from "@/i18n/navigation";

// Every page's own way back (2026-12-01). Leading back must not add a page: as a plain link it did, and the
// browser's back then returned to the page just left (a live view, an order), back and forth. When the page
// before this one is where the link leads, it goes back in the browser; otherwise it takes this page's place.
// Still a real link: it works without JavaScript and opens in a new tab.
export function BackLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const router = useRouter();
  function goBack(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (previousVisit() !== href) return;
    event.preventDefault();
    router.back();
  }
  return (
    <Link href={href} replace onClick={goBack} className={className}>
      {children}
    </Link>
  );
}
