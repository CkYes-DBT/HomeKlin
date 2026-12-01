// When a page of incoming work or orders may reload themselves (2026-12-01): a new order should show up
// without the agency pressing reload, but never while it is choosing a cleaner, typing in the search, or
// waiting for an assignment to be saved. Pure, so tests/auto-refresh.test.ts can pin every case; the
// client component (./auto-refresh.tsx) only reads the page and calls this.

/** How often an open, visible page asks the server for fresh data. */
export const refreshEveryMs = 20_000;

/** What the page looks like at a tick: whether it is shown and online, and what has the focus. */
export type RefreshState = {
  visible: boolean;
  online: boolean;
  /** The focused element's tag name (any case), or null when nothing has the focus. */
  focusedTag: string | null;
  /** The focused element's aria-disabled: a button that is saving ("Menugaskan...") keeps the focus. */
  focusedBusy?: boolean;
  /** The focused element is editable text (contenteditable). */
  focusedEditable?: boolean;
};

const fields = new Set(["INPUT", "SELECT", "TEXTAREA"]);

/** Whether to reload the data now: shown, online, and not in the middle of a choice, typing or saving. */
export function shouldRefresh(state: RefreshState): boolean {
  if (!state.visible || !state.online) return false;
  if (state.focusedTag !== null && fields.has(state.focusedTag.toUpperCase())) return false;
  if (state.focusedEditable || state.focusedBusy) return false;
  return true;
}
