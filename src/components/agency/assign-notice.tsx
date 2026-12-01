"use client";

import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ActionFeedback } from "./action-feedback";

type Announce = (orderCode: string, name: string) => void;

const AnnounceContext = createContext<Announce | null>(null);

/** Says an assignment above the list; null where no list keeps the message (the job's own page). */
export const useAssignNotice = () => useContext(AnnounceContext);

// A job leaves "Perlu petugas" the moment it is assigned, and its row took the confirmation with it
// (2026-12-01). The list keeps the last confirmation above itself instead, naming the order. Needs the
// AgencyOrdersPage client messages.
export function AssignNotice({ children }: { children: ReactNode }) {
  const t = useTranslations("AgencyOrdersPage.assign");
  const [last, setLast] = useState<{ code: string; name: string; key: number } | null>(null);
  const announce = useCallback<Announce>((code, name) => setLast((before) => ({ code, name, key: (before?.key ?? 0) + 1 })), []);
  return (
    <AnnounceContext value={announce}>
      <div className={last ? "px-5 pb-4" : undefined}>
        <ActionFeedback done={last ? t("doneOrder", { code: last.code, name: last.name }) : undefined} resultKey={last?.key ?? 0} />
      </div>
      {children}
    </AnnounceContext>
  );
}
