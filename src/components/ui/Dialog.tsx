"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const emptySubscribe = () => () => {};
const useIsClient = () => useSyncExternalStore(emptySubscribe, () => true, () => false);

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: React.ReactNode;
  closeLabel: string;
  // Block closing while a request is in flight.
  locked?: boolean;
  size?: "md" | "lg" | "xl";
  // "bare" drops the padded header so the caller lays out the whole panel (the booking wizard).
  variant?: "default" | "bare";
  children: React.ReactNode;
}

// Bottom sheet on phones, centred dialog from sm up. Escape and backdrop close it,
// focus moves in on open and back to the trigger on close.
export function Dialog({
  open,
  onClose,
  title,
  eyebrow,
  closeLabel,
  locked = false,
  size = "md",
  variant = "default",
  children,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isClient = useIsClient();
  // Callers pass inline handlers; keep the latest in refs so the open effect runs once per open.
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);
  useEffect(() => {
    onCloseRef.current = onClose;
    lockedRef.current = locked;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(
      "input, textarea, select, button:not([data-dialog-close])"
    );
    (first ?? panel)?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !lockedRef.current) onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || !isClient) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="anim-fade absolute inset-0 bg-night/60 backdrop-blur-[2px]"
        onClick={() => !locked && onClose()}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-3xl ${
          variant === "bare"
            ? "overflow-hidden"
            : "overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
        } ${size === "xl" ? "sm:max-w-4xl" : size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        {variant === "bare" ? (
          <>
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>
            {children}
          </>
        ) : (
          <>
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                {eyebrow}
                <h2 id={titleId} className="mt-1 font-display text-2xl font-bold tracking-tight">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                data-dialog-close
                onClick={onClose}
                disabled={locked}
                aria-label={closeLabel}
                className="-mr-2 -mt-1 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {children}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
