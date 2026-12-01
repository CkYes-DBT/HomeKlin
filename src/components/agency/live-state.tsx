"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { StreamStatus } from "@/lib/stream/streams";

// What an agency's live view shares with its status (as ../back-office/feed-card.tsx on the admin monitor):
// LiveStatus keeps the status current, and the picture follows it (a weak signal looks weak).

type LiveState = { status: StreamStatus; setStatus: (status: StreamStatus) => void };
const LiveStateContext = createContext<LiveState | null>(null);

export function LiveStateProvider({ initial, children }: { initial: StreamStatus; children: ReactNode }) {
  const [status, setStatus] = useState(initial);
  return <LiveStateContext.Provider value={{ status, setStatus }}>{children}</LiveStateContext.Provider>;
}

export function useLiveState(): LiveState {
  const state = useContext(LiveStateContext);
  if (!state) throw new Error("An agency live view's part rendered outside <LiveStateProvider>.");
  return state;
}
