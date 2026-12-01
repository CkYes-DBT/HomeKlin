"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import { phaseAt } from "./weak-signal";

/**
 * Makes a live view look like its weak signal (./weak-signal.ts): what to put on the <video>, and whether it
 * is "loading" now. The picture is held with playbackRate, not paused, so the viewer's own pause button and
 * state stay theirs.
 */
export function useWeakSignal(videoRef: RefObject<HTMLVideoElement | null>, weak: boolean) {
  const [index, setIndex] = useState(0);
  const [reduced, setReduced] = useState(false);
  const phase = weak ? phaseAt(index, reduced) : null;
  const stalled = phase?.stalled ?? false;

  const hold = useEffectEvent((rate: number) => {
    if (videoRef.current) videoRef.current.playbackRate = rate;
  });

  useEffect(() => {
    if (!weak) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = (next: number) => {
      const current = phaseAt(next, still);
      setReduced(still);
      setIndex(next);
      hold(current.stalled ? 0 : 1);
      if (Number.isFinite(current.ms)) timer = setTimeout(() => run(next + 1), current.ms);
    };
    timer = setTimeout(() => run(0), 0);
    return () => {
      clearTimeout(timer);
      hold(1);
    };
  }, [weak]);

  return {
    stalled,
    videoProps: {
      "data-weak": weak ? (stalled ? "loading" : "blurred") : undefined,
      // A little larger than its frame, so the blur has no pale edge.
      style: phase
        ? { filter: `blur(${phase.blur}px) saturate(0.8)`, transform: "scale(1.04)", transition: "filter 400ms ease-out" }
        : undefined,
    },
  };
}

/** The spinner over a picture that is "loading". The status chip says why, so this is for the eyes only. */
export function WeakLoading({ show, label }: { show: boolean; label: string }) {
  if (!show) return null;
  return (
    <div aria-hidden="true" data-testid="weak-loading" className="pointer-events-none absolute inset-0 grid place-items-center bg-ink/25">
      <span className="inline-flex items-center gap-2 rounded-full bg-card/90 px-4 py-2 text-sm font-semibold text-ink">
        <LoaderCircle className="size-5 animate-spin text-primary" />
        {label}
      </span>
    </div>
  );
}
