"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useCourtStage } from "@/components/court/CourtStage";
import { ensureBallIconsLoaded } from "@/components/landing/court/scene/models";
import { FACILITY_NAME, SPORT_LABEL, type SportId } from "@/components/landing/court/sports";
import { usePageTransition, type TransitionRect } from "@/components/providers/PageTransitionProvider";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import HomeStage3D, { HOME_SPORT_ORDER } from "./HomeStage3D";

const CONDENSED = { fontFamily: "var(--font-condensed-face)", fontStretch: "75%" } as const;
const revealStyle = (i: number) => ({ "--i": i }) as CSSProperties;

const GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.9'/%3E%3C/svg%3E\")";

export interface SportAvailabilitySummary {
  open: number;
  total: number;
}

interface HomeShowcaseClientProps {
  initialSport?: SportId;
  formattedDate: string;
  isBookable: boolean;
  availability: Record<SportId, SportAvailabilitySummary>;
}

function getTapZone(clientX: number, clientY: number): "left" | "center" | "right" | null {
  if (typeof window === "undefined") return null;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (clientY <= 150 || clientY >= h - 175) return null;

  if (w >= 768) {
    if (clientX < w * 0.34) return "left";
    if (clientX > w * 0.66) return "right";
    return "center";
  }
  if (clientX < w * 0.24) return "left";
  if (clientX > w * 0.76) return "right";
  return "center";
}

export function HomeShowcaseClient({
  initialSport = "basketball",
  formattedDate,
}: HomeShowcaseClientProps) {
  const router = useRouter();
  const { t, lang } = usePreferences();
  const { setPreview } = useCourtStage();
  const {
    startSportTransition,
    registerHomeBallSource,
    notifyHomeReturnReady,
    peekPendingHomeSport,
    clearPendingHomeSport,
    returningSport,
  } = usePageTransition();
  const prefersReduced = useReducedMotion();

  const [activeSport, setActiveSport] = useState<SportId>(
    () => peekPendingHomeSport() ?? initialSport
  );
  const [dragProgress, setDragProgress] = useState(0);
  const [ballPressed, setBallPressed] = useState(false);
  const [hoverCenterBall, setHoverCenterBall] = useState(false);
  const [navigating, setNavigating] = useState(false);

  const dragRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    axisLock: null | "x" | "y";
    captured: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    axisLock: null,
    captured: false,
  });
  const wheelCooldownRef = useRef(0);
  const ballRectGetterRef = useRef<(() => TransitionRect | null) | null>(null);
  const activeSportRef = useRef<SportId>(activeSport);
  activeSportRef.current = activeSport;

  useEffect(() => {
    ensureBallIconsLoaded();
  }, []);

  useEffect(() => {
    clearPendingHomeSport();
    registerHomeBallSource({
      getSport: () => activeSportRef.current,
      getBallRect: () => ballRectGetterRef.current?.() ?? null,
      triggerExit: () => setNavigating(true),
    });
    notifyHomeReturnReady();
    return () => registerHomeBallSource(null);
  }, [clearPendingHomeSport, notifyHomeReturnReady, registerHomeBallSource]);

  const activeIndex = HOME_SPORT_ORDER.indexOf(activeSport);

  // Illuminate the active sport's court lines on the 3D Multifunction Court floor.
  useEffect(() => {
    setPreview(activeSport);
    return () => setPreview(null);
  }, [activeSport, setPreview]);

  useEffect(() => {
    router.prefetch("/schedule");
    for (const sport of HOME_SPORT_ORDER) {
      router.prefetch(`/schedule?sport=${encodeURIComponent(FACILITY_NAME[sport])}`);
    }
  }, [router]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") {
        setActiveSport((prev) => {
          const i = HOME_SPORT_ORDER.indexOf(prev);
          return HOME_SPORT_ORDER[Math.max(0, i - 1)];
        });
      } else if (e.key === "ArrowRight") {
        setActiveSport((prev) => {
          const i = HOME_SPORT_ORDER.indexOf(prev);
          return HOME_SPORT_ORDER[Math.min(HOME_SPORT_ORDER.length - 1, i + 1)];
        });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openSchedule(sport: SportId) {
    if (navigating) return;
    setNavigating(true);
    const href = `/schedule?sport=${encodeURIComponent(FACILITY_NAME[sport])}`;
    if (prefersReduced) {
      router.push(href);
      return;
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const fallbackSize = vw >= 768 ? 240 : 196;
    const fallbackRect: TransitionRect = {
      left: (vw - fallbackSize) / 2,
      top: vh * 0.46 - fallbackSize / 2,
      width: fallbackSize,
      height: fallbackSize,
    };
    const ballRect = ballRectGetterRef.current?.() ?? fallbackRect;
    startSportTransition(href, { sport, ballRect });
  }

  function shiftSelection(delta: number) {
    const next = HOME_SPORT_ORDER[Math.max(0, Math.min(HOME_SPORT_ORDER.length - 1, activeIndex + delta))];
    if (next) setActiveSport(next);
  }

  function handleHeroPointerDown(e: React.PointerEvent<HTMLElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest('button, a, [role="dialog"], [role="radio"], [role="tab"]')) return;

    if (getTapZone(e.clientX, e.clientY) === "center") {
      setBallPressed(true);
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      axisLock: null,
      captured: false,
    };
  }

  function handleHeroPointerMove(e: React.PointerEvent<HTMLElement>) {
    const state = dragRef.current;

    if (state.pointerId !== e.pointerId) {
      if (e.pointerType === "mouse") {
        setHoverCenterBall(getTapZone(e.clientX, e.clientY) === "center");
      }
      return;
    }

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.axisLock === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      state.axisLock = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (state.axisLock === "y") {
        state.pointerId = null;
        setBallPressed(false);
        return;
      }
      setBallPressed(false);
      if (!state.captured) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          state.captured = true;
        } catch {
          // Pointer capture optional
        }
      }
    }

    if (state.axisLock !== "x") return;

    const spanPx = Math.min(window.innerWidth * 0.42, 340);
    let norm = Math.max(-1.05, Math.min(1.05, dx / spanPx));
    if ((activeIndex === 0 && norm > 0) || (activeIndex === HOME_SPORT_ORDER.length - 1 && norm < 0)) {
      norm *= 0.32;
    }
    setDragProgress(norm);
  }

  function finishHeroDrag(e: React.PointerEvent<HTMLElement>) {
    setBallPressed(false);
    const state = dragRef.current;
    if (state.pointerId !== e.pointerId) return;

    const wasHorizontal = state.axisLock === "x";
    const dx = e.clientX - state.startX;
    const dt = Math.max(performance.now() - state.startTime, 16);
    const vx = dx / dt;

    if (state.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }

    dragRef.current.pointerId = null;
    dragRef.current.axisLock = null;
    dragRef.current.captured = false;
    setDragProgress(0);

    if (!wasHorizontal && Math.abs(dx) < 10) {
      const zone = getTapZone(e.clientX, e.clientY);
      if (zone === "center") {
        openSchedule(activeSport);
      } else if (zone === "left") {
        shiftSelection(-1);
      } else if (zone === "right") {
        shiftSelection(1);
      }
      return;
    }

    if (!wasHorizontal) return;
    if (dx < -52 || vx < -0.35) {
      shiftSelection(1);
    } else if (dx > 52 || vx > 0.35) {
      shiftSelection(-1);
    }
  }

  function handleHeroWheel(e: React.WheelEvent<HTMLElement>) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.25 || Math.abs(e.deltaX) <= 22) return;
    const now = performance.now();
    if (now - wheelCooldownRef.current < 420) return;
    wheelCooldownRef.current = now;
    shiftSelection(e.deltaX > 0 ? 1 : -1);
  }

  const sportLabel = (sport: SportId) => t(SPORT_LABEL[sport]);

  const cursorClass =
    Math.abs(dragProgress) > 0.01
      ? "cursor-grabbing"
      : hoverCenterBall
        ? "cursor-pointer"
        : "cursor-grab";

  return (
    <section
      aria-label="BINUS SPORT Home"
      onPointerDown={handleHeroPointerDown}
      onPointerMove={handleHeroPointerMove}
      onPointerUp={finishHeroDrag}
      onPointerCancel={finishHeroDrag}
      onWheel={handleHeroWheel}
      className={`relative isolate flex h-[100dvh] w-full touch-pan-y select-none flex-col overflow-hidden text-[#FAF5E8] ${cursorClass}`}
    >
      {/* Warm golden-hour ambient skylight veil & soft bottom depth vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "radial-gradient(62% 48% at 50% 42%, rgba(246, 196, 83, 0.1) 0%, transparent 72%), linear-gradient(180deg, rgba(6, 18, 34, 0.16) 0%, transparent 28%, transparent 74%, rgba(6, 18, 34, 0.44) 100%)",
        }}
      />

      {/* Tactile film grain texture overlay */}
      <div
        aria-hidden="true"
        data-grain-overlay
        className="pointer-events-none absolute inset-0 z-[15] opacity-[0.065] mix-blend-overlay"
        style={{ backgroundImage: GRAIN_DATA_URI, backgroundSize: "180px 180px" }}
      />

      {/* Foreground 3D Active Ball + Peeking Prev/Next Neighbors + Holographic Spotlight Ring */}
      <div data-reveal style={revealStyle(1)} className="absolute inset-0 z-20">
        <HomeStage3D
          activeSport={activeSport}
          dragProgress={dragProgress}
          ballPressed={ballPressed}
          exiting={navigating}
          hiddenSport={returningSport}
          rectGetterRef={ballRectGetterRef}
        />
      </div>

      {/* Flanking < and > Slide Controls Positioned Outside the Peeking Left/Right 3D Balls */}
      <AnimatePresence>
        {!navigating && (
          <motion.div
            key="hero-flanking-chevrons"
            data-reveal
            data-home-return-item
            style={revealStyle(1)}
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.01 : 0.28 }}
            className="pointer-events-none absolute inset-x-3 top-[48%] z-30 mx-auto flex max-w-[1100px] -translate-y-1/2 items-center justify-between px-1 sm:inset-x-6"
          >
            <button
              type="button"
              onClick={() => shiftSelection(-1)}
              disabled={activeIndex === 0}
              aria-label={lang === "id" ? "Olahraga sebelumnya" : "Previous sport"}
              className="pointer-events-auto inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-[#F5E6C8]/30 bg-[#081424]/75 text-[#FAF5E8] backdrop-blur-md transition-all hover:scale-105 hover:border-[#F3A823] hover:text-[#F3A823] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => shiftSelection(1)}
              disabled={activeIndex === HOME_SPORT_ORDER.length - 1}
              aria-label={lang === "id" ? "Olahraga berikutnya" : "Next sport"}
              className="pointer-events-auto inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-[#F5E6C8]/30 bg-[#081424]/75 text-[#FAF5E8] backdrop-blur-md transition-all hover:scale-105 hover:border-[#F3A823] hover:text-[#F3A823] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Single-Viewport Frame matching the floating navbar container width */}
      <motion.div
        animate={navigating && !prefersReduced ? { opacity: 0, y: -10 } : { opacity: 1, y: 0 }}
        transition={{ duration: prefersReduced ? 0.01 : 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col justify-between px-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] pt-24 sm:px-6 lg:pb-7"
      >
        {/* Top Row: Facility Eyebrow + Clean Date Pill (13 of 13 open removed) */}
        <div data-home-return-item className="relative z-30 flex items-center justify-between gap-3">
          <p
            data-reveal
            style={revealStyle(0)}
            className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A7DCFA]"
          >
            Multipurpose Hall BINUS @Malang
          </p>

          <div
            data-reveal
            style={revealStyle(0)}
            className="flex shrink-0 items-center overflow-hidden rounded-full border border-[#F5E6C8]/20 bg-[#081424]/82 px-3.5 py-1.5 text-xs font-semibold text-[#FAF5E8] backdrop-blur-md"
          >
            <span className="whitespace-nowrap text-slate-200">{formattedDate}</span>
          </div>
        </div>

        {/* Stationary Top-Center Headline Zone (zero layout jump) */}
        <div data-home-return-item className="relative z-10 flex flex-1 flex-col items-center justify-start pt-2 sm:pt-3">
          <h1
            data-reveal
            style={{
              ...CONDENSED,
              ...revealStyle(1),
              fontSize: "clamp(1.65rem, 3.6vw, 3.1rem)",
              lineHeight: 0.9,
            }}
            className="flex select-none flex-row flex-wrap items-center justify-center gap-x-[0.26em] text-center font-extrabold uppercase tracking-[-0.03em] text-[#FAF5E8] drop-shadow-[0_4px_24px_rgb(2_18_38/0.6)]"
          >
            <span>{lang === "id" ? "PILIH" : "PICK YOUR"}</span>
            <span className="text-[#F3A823]">{lang === "id" ? "MAINMU" : "GAME"}</span>
          </h1>
        </div>

        {/* Clean Centered Warm Bottom Controls (Desktop & Mobile unified, present from frame 1) */}
        <div data-reveal data-home-return-item style={revealStyle(2)} className="relative z-30 min-h-[118px]">
          <div className="flex flex-col items-center gap-3">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={activeSport}
                    initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: prefersReduced ? 0.01 : 0.16 }}
                    className="flex items-center justify-center text-xs font-extrabold uppercase tracking-[0.14em] text-[#FAF5E8] drop-shadow-[0_2px_10px_rgb(2_18_38/0.7)]"
                  >
                    <span style={CONDENSED} className="text-lg tracking-[0.06em]">
                      {sportLabel(activeSport)}
                    </span>
                  </motion.p>
                </AnimatePresence>

                {/* Minimal 4-Segment Warm Slide Indicator */}
                <div
                  role="radiogroup"
                  aria-label={t("landing.court.hint")}
                  className="flex items-center gap-1.5"
                >
                  {HOME_SPORT_ORDER.map((sport) => {
                    const selected = sport === activeSport;
                    return (
                      <button
                        key={sport}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={sportLabel(sport)}
                        onClick={() => setActiveSport(sport)}
                        className="inline-flex min-h-[32px] cursor-pointer items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823]"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-300 ${
                            selected
                              ? "w-8 bg-[#F3A823]"
                              : "w-2.5 bg-[#FAF5E8]/35 hover:bg-[#FAF5E8]/65"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={navigating}
                  onClick={() => openSchedule(activeSport)}
                  className="inline-flex min-h-[52px] cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-full bg-[#F3A823] px-7 py-2.5 text-sm font-extrabold uppercase tracking-[0.06em] text-[#101A29] shadow-[0_14px_34px_rgb(243_168_35/0.35)] transition-transform transition-colors hover:bg-[#F7B742] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 sm:text-base"
                >
                  <span>
                    {lang === "id"
                      ? `BOOKING ${sportLabel(activeSport)}`
                      : `BOOK ${sportLabel(activeSport)}`}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
