"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { refreshEveryMs, shouldRefresh } from "./auto-refresh-rules";

function readState() {
  const focused = document.activeElement;
  return {
    visible: document.visibilityState === "visible",
    online: navigator.onLine,
    focusedTag: focused instanceof HTMLElement ? focused.tagName : null,
    focusedBusy: focused instanceof HTMLElement && focused.getAttribute("aria-disabled") === "true",
    focusedEditable: focused instanceof HTMLElement && focused.isContentEditable,
  };
}

// No interface: asks the server for fresh data every 20 seconds while the page is shown, and once when it
// comes back to the front, so a new order appears without a reload (2026-12-01). router.refresh() keeps
// the page's client state (a chosen cleaner stays chosen), and a tick is skipped while a field or select
// has the focus or an assignment is being saved. It stops while the page is hidden (another tab, or a page
// Next.js keeps in the DOM but hidden, whose effects are cleaned up) and on unmount.
export function AutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const refresh = () => {
      if (shouldRefresh(readState())) router.refresh();
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      timer = setInterval(refresh, refreshEveryMs);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        refresh();
        start();
      } else stop();
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [router]);

  return null;
}
