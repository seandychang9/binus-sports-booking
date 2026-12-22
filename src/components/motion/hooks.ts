"use client";

import { useEffect, useState, type RefObject } from "react";

// Motion writes CSS custom properties on the element (--p, --mx, --my) instead of React state,
// so scrolling never re-renders React; CSS turns the numbers into transforms.

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Scroll progress of an element, written to `--p` (0..1).
 * - "through": 0 when its top enters the bottom of the viewport, 1 when its bottom leaves the top.
 * - "pinned":  0 when its top reaches the viewport top, 1 when its bottom reaches the viewport bottom
 *              (for tall wrappers holding a `position: sticky` stage).
 * Returns the progress bucketed into `steps` so callers can switch content per step.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  mode: "through" | "pinned" = "through",
  steps = 0
): number {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    let frame = 0;

    const update = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const raw =
        mode === "pinned"
          ? -rect.top / Math.max(1, rect.height - vh)
          : (vh - rect.top) / Math.max(1, vh + rect.height);
      const p = Math.min(1, Math.max(0, raw));
      if (!reduced) el.style.setProperty("--p", p.toFixed(4));
      if (steps > 0) setStep(Math.min(steps - 1, Math.floor(p * steps)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref, mode, steps]);

  return step;
}

/** Pointer position over an element, written to `--mx` / `--my` (-1..1). Eases back to 0 on leave. */
export function usePointerTilt(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    let next = { x: 0, y: 0 };

    const apply = () => {
      frame = 0;
      el.style.setProperty("--mx", next.x.toFixed(3));
      el.style.setProperty("--my", next.y.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      next = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: ((event.clientY - rect.top) / rect.height) * 2 - 1,
      };
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onLeave = () => {
      next = { x: 0, y: 0 };
      if (!frame) frame = requestAnimationFrame(apply);
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}

/** Adds `data-shown` once the element scrolls into view; CSS handles the reveal. */
export function useReveal(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.dataset.shown = "true";
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          el.dataset.shown = "true";
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
}
