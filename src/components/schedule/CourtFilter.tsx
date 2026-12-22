"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LayoutGrid } from "lucide-react";
import type { FacilityScheduleDTO } from "@/lib/booking-service";
import { getSportMeta } from "@/lib/sports";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";
import { usePageTransition } from "@/components/providers/PageTransitionProvider";
import { usePreferences } from "@/components/providers/PreferencesProvider";

function sportIdFromName(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basketball")) return "basketball";
  if (lower.includes("volleyball")) return "volleyball";
  if (lower.includes("badminton")) return "badminton";
  if (lower.includes("futsal")) return "futsal";
  return null;
}

interface CourtFilterProps {
  facilities: FacilityScheduleDTO[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}

export function CourtFilter({ facilities, selected, onSelect }: CourtFilterProps) {
  const { t } = usePreferences();
  const { sportTransitionSport } = usePageTransition();
  const prefersReduced = useReducedMotion();

  const railRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 14);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 14);
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    updateScrollEdges();
    const ro = new ResizeObserver(updateScrollEdges);
    ro.observe(el);
    return () => ro.disconnect();
  }, [facilities.length, updateScrollEdges]);

  // Synchronously center the active pill before PageTransitionProvider measures [data-court-ball-target].
  useLayoutEffect(() => {
    if (!selected && !sportTransitionSport) return;
    const activeBtn = btnRefs.current.get(selected ?? "__all__");
    if (!activeBtn) return;
    activeBtn.scrollIntoView({
      behavior: "auto",
      inline: "center",
      block: "nearest",
    });
    updateScrollEdges();
  }, [selected, sportTransitionSport, updateScrollEdges]);

  // Smoothly slide selected sport pill into horizontal view without jumping page scroll vertically.
  useEffect(() => {
    if (sportTransitionSport) return;
    const activeBtn = btnRefs.current.get(selected ?? "__all__");
    if (!activeBtn) return;
    activeBtn.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [selected, prefersReduced, sportTransitionSport]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = railRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    const el = railRef.current;
    if (!d.active || !el || e.pointerType !== "mouse") return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 8) {
      d.moved = true;
    }
    if (d.moved) {
      el.scrollLeft = d.startScrollLeft - dx;
    }
  }

  function finishDrag() {
    dragRef.current.active = false;
    window.setTimeout(() => {
      dragRef.current.moved = false;
    }, 0);
  }

  function handlePick(id: string | null) {
    if (dragRef.current.moved) return;
    onSelect(id);
  }

  const chipClass = (active: boolean) =>
    `group relative flex min-h-[44px] shrink-0 snap-start cursor-pointer items-center gap-2.5 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] sm:text-sm ${
      active
        ? "text-white"
        : "text-[#111C2D] hover:bg-white/70 dark:text-[#E5EAF0] dark:hover:bg-white/[0.08]"
    }`;

  const pillTransition = prefersReduced
    ? { duration: 0.01 }
    : { type: "spring" as const, stiffness: 380, damping: 32 };

  return (
    <div className="relative max-w-full overflow-hidden rounded-2xl border border-[#D3DFEA] bg-white/75 backdrop-blur-md dark:border-white/12 dark:bg-[#112238]/82">
      <div
        ref={railRef}
        data-court-filter-rail
        role="group"
        aria-label={t("schedule.court")}
        onScroll={updateScrollEdges}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="no-scrollbar flex flex-nowrap snap-x snap-proximity scroll-px-1.5 items-center gap-1.5 overflow-x-auto touch-pan-x select-none p-1.5"
      >
        <button
          ref={(el) => {
            btnRefs.current.set("__all__", el);
          }}
          type="button"
          onClick={() => handlePick(null)}
          aria-pressed={selected === null}
          className={chipClass(selected === null)}
        >
          {selected === null && (
            <motion.span
              layoutId="active-court-pill"
              transition={pillTransition}
              className="absolute inset-0 rounded-xl bg-[#005F92] shadow-sm"
              aria-hidden="true"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("schedule.allCourts")}</span>
          </span>
        </button>

        {facilities.map((facility) => {
          const meta = getSportMeta(facility.name);
          const Icon = meta.icon;
          const sport = sportIdFromName(facility.name);
          const active = selected === facility.id;
          const open = facility.slots.filter((s) => s.isAvailable).length;
          return (
            <button
              ref={(el) => {
                btnRefs.current.set(facility.id, el);
              }}
              key={facility.id}
              type="button"
              onClick={() => handlePick(facility.id)}
              aria-pressed={active}
              className={chipClass(active)}
            >
              {active && (
                <motion.span
                  layoutId="active-court-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-xl bg-[#005F92] shadow-sm"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                {sport ? (
                  <span
                    data-court-ball-target={sport}
                    className={`h-8 w-8 shrink-0 sm:h-9 sm:w-9 ${
                      sportTransitionSport === sport ? "opacity-0" : "opacity-100"
                    }`}
                    aria-hidden="true"
                  >
                    <Ball sport={sport} />
                  </span>
                ) : (
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{meta.labelKey ? t(meta.labelKey) : facility.name}</span>
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    active
                      ? "bg-white/20 text-white"
                      : open > 0
                        ? "bg-[#EBF5EE] text-[#14532D] dark:bg-[#0F2922] dark:text-[#A7F3D0]"
                        : "bg-[#F1ECE2] text-[#4A5568] dark:bg-white/10 dark:text-[#A6B4C4]"
                  }`}
                >
                  {open}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Edge slide fade hints */}
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#F4F7FA] to-transparent dark:from-[#112238]"
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#F4F7FA] to-transparent dark:from-[#112238]"
        />
      )}
    </div>
  );
}
