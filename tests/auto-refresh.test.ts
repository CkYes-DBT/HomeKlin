import { describe, expect, it } from "vitest";
import { refreshEveryMs, shouldRefresh } from "@/components/agency/auto-refresh-rules";

// The agency's incoming-work pages reload their data on their own (2026-12-01), but never while the
// agency is choosing, typing or saving, nor while the page is hidden or offline.

const idle = { visible: true, online: true, focusedTag: null };

describe("shouldRefresh", () => {
  it("refreshes a shown, online page where nothing has the focus, or a link or the page itself does", () => {
    expect(shouldRefresh(idle)).toBe(true);
    expect(shouldRefresh({ ...idle, focusedTag: "BODY" })).toBe(true);
    expect(shouldRefresh({ ...idle, focusedTag: "a" })).toBe(true);
    expect(shouldRefresh({ ...idle, focusedTag: "BUTTON" })).toBe(true);
  });

  it("waits while the page is hidden or the browser is offline", () => {
    expect(shouldRefresh({ ...idle, visible: false })).toBe(false);
    expect(shouldRefresh({ ...idle, online: false })).toBe(false);
  });

  it("waits while a select, an input or a textarea has the focus, in any letter case", () => {
    for (const tag of ["SELECT", "INPUT", "TEXTAREA", "select", "input"]) {
      expect(shouldRefresh({ ...idle, focusedTag: tag }), tag).toBe(false);
    }
  });

  it("waits while an assignment is being saved (its button stays focused, aria-disabled) or text is edited", () => {
    expect(shouldRefresh({ ...idle, focusedTag: "BUTTON", focusedBusy: true })).toBe(false);
    expect(shouldRefresh({ ...idle, focusedTag: "DIV", focusedEditable: true })).toBe(false);
  });

  it("asks every 20 seconds", () => {
    expect(refreshEveryMs).toBe(20_000);
  });
});
