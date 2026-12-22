"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Ball } from "@/components/landing/court/Balls";
import { FACILITY_NAME, type SportId } from "@/components/landing/court/sports";
import { usePreferences } from "@/components/providers/PreferencesProvider";

export interface TransitionRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface TransitionOrigins {
  cardRect?: TransitionRect;
  brandRect?: TransitionRect;
}

// step1 / step2: Login -> /home choreography.
// signout-step1 / signout-step2: exact inverse choreography (/home or /schedule -> /login).
type TransitionPhase = "idle" | "step1" | "step2" | "signout-step1" | "signout-step2";
type SportTransitionPhase = "idle" | "flight" | "dock" | "return-flight" | "return-dock";
type BookingsTransitionPhase = "idle" | "exit" | "enter";
type BookingsDirection = "forward" | "back";

export interface HomeBallSource {
  getSport: () => SportId;
  getBallRect: () => TransitionRect | null;
  triggerExit: () => void;
}

interface PageTransitionContextValue {
  startTransition: (href: string, origins?: TransitionOrigins) => void;
  notifyDestinationReady: () => void;
  startSignOutTransition: (onLogout: () => Promise<void>) => void;
  notifyLoginReady: () => void;
  isTransitioning: boolean;
  startSportTransition: (href: string, opts: { sport: SportId; ballRect: TransitionRect }) => void;
  notifyScheduleReady: () => void;
  registerHomeBallSource: (source: HomeBallSource | null) => void;
  startHomeNavToSchedule: () => boolean;
  startReturnToHome: (preferredSport?: SportId | null) => void;
  notifyHomeReturnReady: () => void;
  peekPendingHomeSport: () => SportId | null;
  clearPendingHomeSport: () => void;
  startBookingsTransition: (href: string, mode: "enter" | "leave") => void;
  notifyBookingsReady: () => void;
  sportTransitionSport: SportId | null;
  returningSport: SportId | null;
}

type BrandPose = {
  x: number;
  y: number;
  scale: number;
};

const PageTransitionContext = createContext<PageTransitionContextValue | null>(null);

const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const BRAND_PX = 36;

// Unhurried, fluid timeline (~1.6s total, zero blank blue screen).
const T_PUSH = 220; // mount /home silently under data-home-stage="hold" over the shared 3D court
const CARD_SHRINK_S = 0.62; // graceful contraction of login box -> compact rounded brand card
const T_GLIDE = 820; // brief 200ms poise as the compact brand card, then dissolve + glide + /home pop-up
const CARD_DISSOLVE_S = 0.5;
const GLIDE_S = 0.78;
const SIGNOUT_CENTER_S = 0.54;
const T_SIGNOUT_HOLD = 620;
const SIGNOUT_EXPAND_S = 0.56;
const T_FAILSAFE = 3600;

// /home <-> /schedule continuous zero-freeze ball spring FLIP timing
const SPORT_BALL_BASE = 240;
const SPORT_SPRING = { type: "spring" as const, stiffness: 260, damping: 28, mass: 0.8 };
const T_DOCK_MAX = 520;
const T_SPORT_FAILSAFE = 2600;

function lerpRect(a: TransitionRect, b: TransitionRect, t: number): TransitionRect {
  return {
    left: a.left + (b.left - a.left) * t,
    top: a.top + (b.top - a.top) * t,
    width: a.width + (b.width - a.width) * t,
    height: a.height + (b.height - a.height) * t,
  };
}

function pathOf(href: string): string {
  return href.split(/[?#]/)[0] || "/";
}

function sportFromFacilityLabel(name: string | null | undefined): SportId | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  if (lower.includes("basketball") || lower.includes("basket")) return "basketball";
  if (lower.includes("futsal")) return "futsal";
  if (lower.includes("volleyball") || lower.includes("voli")) return "volleyball";
  if (lower.includes("badminton") || lower.includes("bulu")) return "badminton";
  return null;
}

function predictHomeHeroBallRect(sport: SportId, vw: number, vh: number): TransitionRect {
  const isDesktop = vw >= 768;
  const size = isDesktop ? (sport === "badminton" ? 236 : 268) : sport === "badminton" ? 186 : 208;
  const centerY = isDesktop ? vh * 0.455 : vh * 0.46;
  return {
    left: (vw - size) / 2,
    top: centerY - size / 2,
    width: size,
    height: size,
  };
}

function setHomeStage(stage: "hold" | "reveal" | null) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.homeStage = stage;
  else delete document.documentElement.dataset.homeStage;
}

function setSignOutStage(stage: "leaving" | null) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.signoutStage = stage;
  else delete document.documentElement.dataset.signoutStage;
}

function setLoginStage(stage: "hold" | "reveal" | null) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.loginStage = stage;
  else delete document.documentElement.dataset.loginStage;
}

function setScheduleStage(stage: "hold" | "reveal" | "exit" | null) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.scheduleStage = stage;
  else delete document.documentElement.dataset.scheduleStage;
}

function setHomeReturnStage(stage: "hold" | "reveal" | null) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.homeReturn = stage;
  else delete document.documentElement.dataset.homeReturn;
}

function setBookingsStage(
  stage: "exit-forward" | "exit-back" | "enter-forward" | "enter-back" | null
) {
  if (typeof document === "undefined") return;
  if (stage) document.documentElement.dataset.bookingsStage = stage;
  else delete document.documentElement.dataset.bookingsStage;
}

const NAV_TAB_ORDER: Record<string, number> = {
  "/home": 0,
  "/schedule": 1,
  "/bookings": 2,
  "/admin": 3,
};

function bookingsDirection(fromPath: string, toPath: string, fallback: "enter" | "leave"): BookingsDirection {
  const fromIdx = NAV_TAB_ORDER[fromPath];
  const toIdx = NAV_TAB_ORDER[toPath];
  if (fromIdx !== undefined && toIdx !== undefined && fromIdx !== toIdx) {
    return toIdx > fromIdx ? "forward" : "back";
  }
  return fallback === "enter" ? "forward" : "back";
}

const DESKTOP_PILL_OFFSET_X: Record<SportId, number> = {
  badminton: 148,
  basketball: 324,
  futsal: 496,
  volleyball: 642,
};

function predictCourtBallRect(sport: SportId, vw: number): TransitionRect {
  if (vw >= 768) {
    const containerLeft = Math.max(0, (vw - 1280) / 2) + 24;
    return {
      left: containerLeft + DESKTOP_PILL_OFFSET_X[sport],
      top: 252,
      width: 36,
      height: 36,
    };
  }
  const mobileX: Record<SportId, number> = {
    badminton: Math.max(24, Math.min(142, vw * 0.36)),
    basketball: Math.max(24, vw * 0.28),
    futsal: Math.max(24, vw * 0.22),
    volleyball: Math.max(24, vw * 0.56),
  };
  return {
    left: mobileX[sport],
    top: 274,
    width: 32,
    height: 32,
  };
}

export function PageTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { lang } = usePreferences();

  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [cardOrigin, setCardOrigin] = useState<TransitionRect | null>(null);
  const [signOutCardTarget, setSignOutCardTarget] = useState<TransitionRect | null>(null);
  const [brandStart, setBrandStart] = useState<BrandPose | null>(null);
  const [brandWidth, setBrandWidth] = useState(237);
  const [brandTarget, setBrandTarget] = useState<BrandPose | null>(null);

  const brandRef = useRef<HTMLSpanElement>(null);
  const brandWidthRef = useRef(237);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const phaseRef = useRef<TransitionPhase>("idle");
  const targetPathRef = useRef<string | null>(null);
  const readyForGlideRef = useRef(false);
  const readyForSignOutExpandRef = useRef(false);
  const homeBallSourceRef = useRef<HomeBallSource | null>(null);
  const pendingHomeSportRef = useRef<SportId | null>(null);
  const timersRef = useRef<number[]>([]);

  // Orthogonal My Bookings View-Transition-style directional crossfade state
  const bookingsPhaseRef = useRef<BookingsTransitionPhase>("idle");
  const bookingsDirRef = useRef<BookingsDirection>("forward");
  const bookingsTargetPathRef = useRef<string>("/bookings");
  const bookingsTimersRef = useRef<number[]>([]);

  // Orthogonal /home -> /schedule continuous ball FLIP state
  const [sportPhase, setSportPhase] = useState<SportTransitionPhase>("idle");
  const [sportId, setSportId] = useState<SportId | null>(null);
  const [sportBallStart, setSportBallStart] = useState<TransitionRect | null>(null);
  const [sportFlightTarget, setSportFlightTarget] = useState<TransitionRect | null>(null);
  const [sportBallTarget, setSportBallTarget] = useState<TransitionRect | null>(null);

  const sportPhaseRef = useRef<SportTransitionPhase>("idle");
  const sportIdRef = useRef<SportId | null>(null);
  const sportTimersRef = useRef<number[]>([]);
  const measuredTargetsRef = useRef<Map<string, TransitionRect>>(new Map());

  const go = useCallback((next: TransitionPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const finish = useCallback(() => {
    const prevPhase = phaseRef.current;
    clearTimers();
    go("idle");
    setCardOrigin(null);
    setSignOutCardTarget(null);
    setBrandStart(null);
    setBrandTarget(null);
    targetPathRef.current = null;
    readyForGlideRef.current = false;
    readyForSignOutExpandRef.current = false;
    setSignOutStage(null);

    if (prevPhase === "step2") {
      window.setTimeout(() => {
        if (phaseRef.current === "idle") setHomeStage(null);
      }, 650);
    } else {
      setHomeStage(null);
    }

    if (prevPhase === "signout-step2") {
      window.setTimeout(() => {
        if (phaseRef.current === "idle") setLoginStage(null);
      }, 360);
    } else {
      setLoginStage(null);
    }
  }, [clearTimers, go]);

  const tryStep2 = useCallback(() => {
    if (phaseRef.current !== "step1" || !readyForGlideRef.current) return;
    if (targetPathRef.current && pathnameRef.current !== targetPathRef.current) return;

    const slot = document.querySelector<HTMLElement>("[data-brand-target]");
    if (!slot) return;

    const natural = brandRef.current?.offsetWidth || brandWidthRef.current;
    const r = slot.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;

    const scale = r.width / natural;
    setBrandTarget({
      x: r.left,
      y: r.top + (r.height - BRAND_PX * scale) / 2,
      scale,
    });

    setHomeStage("reveal");
    go("step2");
  }, [go]);

  const notifyDestinationReady = useCallback(() => {
    if (phaseRef.current === "step1" && readyForGlideRef.current) {
      tryStep2();
    }
  }, [tryStep2]);

  const trySignOutStep2 = useCallback(() => {
    if (phaseRef.current !== "signout-step1" || !readyForSignOutExpandRef.current) return;
    if (pathnameRef.current !== "/login") return;

    const cardEl = document.querySelector<HTMLElement>("[data-login-card]");
    const brandEl = document.querySelector<HTMLElement>("[data-login-brand]");
    if (!cardEl || !brandEl) return;

    const cr = cardEl.getBoundingClientRect();
    const br = brandEl.getBoundingClientRect();
    if (cr.width <= 0 || br.width <= 0) return;

    const natural = brandRef.current?.offsetWidth || brandWidthRef.current;
    const scale = br.width / natural;

    setSignOutCardTarget({
      top: cr.top,
      left: cr.left,
      width: cr.width,
      height: cr.height,
    });
    setBrandTarget({
      x: br.left,
      y: br.top + (br.height - BRAND_PX * scale) / 2,
      scale,
    });

    setLoginStage("reveal");
    go("signout-step2");
    schedule(() => {
      if (phaseRef.current === "signout-step2") finish();
    }, 660);
  }, [go, schedule, finish]);

  const notifyLoginReady = useCallback(() => {
    if (phaseRef.current === "signout-step1" && readyForSignOutExpandRef.current) {
      trySignOutStep2();
    }
  }, [trySignOutStep2]);

  const startSignOutTransition = useCallback(
    async (onLogout: () => Promise<void>) => {
      const reduced =
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        try {
          await onLogout();
        } finally {
          router.push("/login");
          router.refresh();
        }
        return;
      }

      clearTimers();
      setHomeStage(null);
      setLoginStage(null);
      setSignOutStage("leaving");

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });

      const navSlot = document.querySelector<HTMLElement>("[data-brand-target]");
      const b = navSlot?.getBoundingClientRect();
      if (b && b.width > 0 && b.height > 0) {
        const natural = 237;
        const startScale = b.width / natural;
        brandWidthRef.current = natural;
        setBrandWidth(natural);
        setBrandStart({
          x: b.left,
          y: b.top + (b.height - BRAND_PX * startScale) / 2,
          scale: startScale,
        });
      } else {
        setBrandStart({ x: 36, y: 24, scale: 16 / BRAND_PX });
      }

      setCardOrigin(null);
      setSignOutCardTarget(null);
      setBrandTarget(null);
      targetPathRef.current = "/login";
      readyForSignOutExpandRef.current = false;
      router.prefetch("/login");
      go("signout-step1");

      schedule(() => {
        if (phaseRef.current !== "idle") finish();
      }, T_FAILSAFE);

      try {
        await Promise.all([
          onLogout(),
          new Promise<void>((resolve) => {
            schedule(resolve, T_SIGNOUT_HOLD);
          }),
        ]);
      } catch {
        // Proceed to login screen even if network call hiccups.
      }

      if (phaseRef.current !== "signout-step1") return;
      readyForSignOutExpandRef.current = true;
      setSignOutStage(null);
      setLoginStage("hold");
      router.push("/login");
      router.refresh();
    },
    [clearTimers, finish, go, router, schedule]
  );

  const startTransition = useCallback(
    (href: string, origins?: TransitionOrigins) => {
      const reduced =
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        router.push(href);
        return;
      }

      clearTimers();
      setHomeStage(null);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });

      setCardOrigin(
        origins?.cardRect ?? {
          width: Math.min(850, vw - 32),
          height: vw >= 768 ? 550 : 650,
          left: Math.max(16, (vw - Math.min(850, vw - 32)) / 2),
          top: Math.max(16, (vh - (vw >= 768 ? 550 : 650)) / 2),
        }
      );

      const b = origins?.brandRect;
      const startScale = b && b.height > 0 ? b.height / BRAND_PX : 14 / BRAND_PX;
      const estWidth = b && b.height > 0 ? (b.width * BRAND_PX) / b.height : 237;
      setBrandWidth(estWidth);
      brandWidthRef.current = estWidth;
      setBrandStart(
        b
          ? { x: b.left, y: b.top, scale: startScale }
          : { x: (vw - estWidth * startScale) / 2, y: vh / 2, scale: startScale }
      );
      setBrandTarget(null);

      targetPathRef.current = pathOf(href);
      readyForGlideRef.current = false;
      router.prefetch(href);
      go("step1");

      schedule(() => {
        setHomeStage("hold");
        router.push(href);
      }, T_PUSH);

      schedule(() => {
        readyForGlideRef.current = true;
        tryStep2();
      }, T_GLIDE);

      schedule(() => {
        if (phaseRef.current !== "idle") finish();
      }, T_FAILSAFE);
    },
    [clearTimers, finish, go, router, schedule, tryStep2]
  );

  useLayoutEffect(() => {
    if (phase === "idle") return;
    const w = brandRef.current?.offsetWidth;
    if (w && Math.abs(w - brandWidthRef.current) > 0.5) {
      brandWidthRef.current = w;
      setBrandWidth(w);
    }
  }, [phase]);

  useLayoutEffect(() => {
    if (phaseRef.current === "step1" && readyForGlideRef.current) tryStep2();
    if (phaseRef.current === "signout-step1" && readyForSignOutExpandRef.current) trySignOutStep2();
  }, [pathname, trySignOutStep2, tryStep2]);

  useEffect(() => {
    return () => {
      clearTimers();
      setHomeStage(null);
      setSignOutStage(null);
      setLoginStage(null);
    };
  }, [clearTimers]);

  const goSport = useCallback((next: SportTransitionPhase) => {
    sportPhaseRef.current = next;
    setSportPhase(next);
  }, []);

  const clearSportTimers = useCallback(() => {
    sportTimersRef.current.forEach((id) => window.clearTimeout(id));
    sportTimersRef.current = [];
  }, []);

  const scheduleSport = useCallback((fn: () => void, ms: number) => {
    sportTimersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const finishSport = useCallback(() => {
    const prevPhase = sportPhaseRef.current;
    clearSportTimers();
    goSport("idle");
    sportIdRef.current = null;
    setSportId(null);
    setSportBallStart(null);
    setSportFlightTarget(null);
    setSportBallTarget(null);

    if (prevPhase !== "dock") {
      setScheduleStage(null);
    } else {
      window.setTimeout(() => {
        if (sportPhaseRef.current === "idle") setScheduleStage(null);
      }, 540);
    }

    if (prevPhase !== "return-dock") {
      setHomeReturnStage(null);
    } else {
      window.setTimeout(() => {
        if (sportPhaseRef.current === "idle") setHomeReturnStage(null);
      }, 520);
    }
  }, [clearSportTimers, goSport]);

  const trySportDock = useCallback(() => {
    if (sportPhaseRef.current !== "flight") return;
    if (pathnameRef.current !== "/schedule") return;

    const vwNow = window.innerWidth;
    if (vwNow >= 768) {
      document.querySelectorAll<HTMLElement>("[data-court-ball-target]").forEach((el) => {
        const s = el.dataset.courtBallTarget;
        const r = el.getBoundingClientRect();
        if (s && r.width > 0 && r.height > 0) {
          measuredTargetsRef.current.set(`${s}:${vwNow}`, {
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height,
          });
        }
      });
    }

    const targetSport = sportIdRef.current;
    const slot = targetSport
      ? document.querySelector<HTMLElement>(`[data-court-ball-target="${targetSport}"]`)
      : null;

    let targetRect: TransitionRect | null = null;
    if (slot) {
      const r = slot.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        targetRect = { top: r.top, left: r.left, width: r.width, height: r.height };
        if (targetSport) {
          measuredTargetsRef.current.set(`${targetSport}:${vwNow}`, targetRect);
        }
      }
    }

    if (!targetRect) {
      const rail = document.querySelector<HTMLElement>("[data-court-filter-rail]");
      if (rail) {
        const rr = rail.getBoundingClientRect();
        targetRect = { top: rr.top + 10, left: rr.left + 24, width: 32, height: 32 };
      }
    }

    if (!targetRect) return;

    setSportBallTarget(targetRect);
    setScheduleStage("reveal");
    goSport("dock");
    scheduleSport(() => {
      if (sportPhaseRef.current === "dock") finishSport();
    }, T_DOCK_MAX);
  }, [finishSport, goSport, scheduleSport]);

  const notifyScheduleReady = useCallback(() => {
    if (sportPhaseRef.current === "flight") {
      trySportDock();
    }
  }, [trySportDock]);

  const tryReturnDock = useCallback(() => {
    if (sportPhaseRef.current !== "return-flight") return;
    if (pathnameRef.current !== "/home") return;

    const vwNow = window.innerWidth;
    const vhNow = window.innerHeight;
    const sport = sportIdRef.current ?? "basketball";
    const liveRect = homeBallSourceRef.current?.getBallRect() ?? predictHomeHeroBallRect(sport, vwNow, vhNow);

    setSportBallTarget(liveRect);
    setHomeReturnStage("reveal");
    setScheduleStage(null);
    goSport("return-dock");
    scheduleSport(() => {
      if (sportPhaseRef.current === "return-dock") finishSport();
    }, T_DOCK_MAX);
  }, [finishSport, goSport, scheduleSport]);

  const notifyHomeReturnReady = useCallback(() => {
    if (sportPhaseRef.current === "return-flight") {
      tryReturnDock();
    }
  }, [tryReturnDock]);

  const registerHomeBallSource = useCallback((source: HomeBallSource | null) => {
    homeBallSourceRef.current = source;
  }, []);

  const peekPendingHomeSport = useCallback(() => pendingHomeSportRef.current, []);
  const clearPendingHomeSport = useCallback(() => {
    pendingHomeSportRef.current = null;
  }, []);

  const startSportTransition = useCallback(
    (href: string, opts: { sport: SportId; ballRect: TransitionRect }) => {
      const reduced =
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        router.push(href);
        return;
      }

      clearSportTimers();
      setHomeReturnStage(null);
      setScheduleStage("hold");

      const vw = window.innerWidth;
      const exactCached = measuredTargetsRef.current.get(`${opts.sport}:${vw}`);
      const predicted = exactCached ?? predictCourtBallRect(opts.sport, vw);
      // Aim 82% along the direct line so "dock" always drives across the final 18% and guarantees onAnimationComplete.
      const flightTarget = lerpRect(opts.ballRect, predicted, 0.82);

      sportIdRef.current = opts.sport;
      setSportId(opts.sport);
      setSportBallStart(opts.ballRect);
      setSportFlightTarget(flightTarget);
      setSportBallTarget(null);
      goSport("flight");

      router.prefetch(href);
      router.push(href);

      scheduleSport(() => {
        if (sportPhaseRef.current !== "idle") finishSport();
      }, T_SPORT_FAILSAFE);
    },
    [clearSportTimers, finishSport, goSport, router, scheduleSport]
  );

  const startHomeNavToSchedule = useCallback(() => {
    const src = homeBallSourceRef.current;
    if (!src) return false;

    const sport = src.getSport();
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const ballRect = src.getBallRect() ?? predictHomeHeroBallRect(sport, vw, vh);
    src.triggerExit();
    startSportTransition(`/schedule?sport=${encodeURIComponent(FACILITY_NAME[sport])}`, {
      sport,
      ballRect,
    });
    return true;
  }, [startSportTransition]);

  const startReturnToHome = useCallback(
    (preferredSport?: SportId | null) => {
      let chosen: SportId | null = preferredSport ?? null;
      if (!chosen && typeof document !== "undefined") {
        const activeTarget = document.querySelector<HTMLElement>(
          '[data-court-filter-rail] button[aria-pressed="true"] [data-court-ball-target]'
        );
        const s = activeTarget?.dataset.courtBallTarget as SportId | undefined;
        if (s) chosen = s;
      }
      if (!chosen && typeof window !== "undefined") {
        chosen = sportFromFacilityLabel(new URLSearchParams(window.location.search).get("sport"));
      }
      const sport: SportId = chosen ?? "basketball";
      // Keep the prefetched "/home" URL clean (zero query cache miss) and pass sport via pendingHomeSportRef.
      const href = "/home";
      pendingHomeSportRef.current = sport;

      const reduced =
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        router.push(href);
        return;
      }

      clearSportTimers();

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let startRect: TransitionRect | null = null;
      const targetEl = document.querySelector<HTMLElement>(`[data-court-ball-target="${sport}"]`);
      if (targetEl) {
        const r = targetEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.right > 0 && r.left < vw) {
          startRect = { top: r.top, left: r.left, width: r.width, height: r.height };
        }
      }
      if (!startRect) {
        startRect = measuredTargetsRef.current.get(`${sport}:${vw}`) ?? predictCourtBallRect(sport, vw);
      }

      const heroTarget = predictHomeHeroBallRect(sport, vw, vh);
      setScheduleStage("exit");
      setHomeReturnStage("hold");
      sportIdRef.current = sport;
      setSportId(sport);
      setSportBallStart(startRect);
      setSportFlightTarget(lerpRect(startRect, heroTarget, 0.82));
      setSportBallTarget(null);
      goSport("return-flight");

      router.prefetch(href);
      router.push(href);

      scheduleSport(() => {
        if (sportPhaseRef.current !== "idle") finishSport();
      }, T_SPORT_FAILSAFE);
    },
    [clearSportTimers, finishSport, goSport, router, scheduleSport]
  );

  useLayoutEffect(() => {
    if (sportPhaseRef.current === "flight") {
      trySportDock();
    } else if (sportPhaseRef.current === "return-flight") {
      tryReturnDock();
    }
  }, [pathname, tryReturnDock, trySportDock]);

  useEffect(() => {
    return () => {
      clearSportTimers();
      setScheduleStage(null);
      setHomeReturnStage(null);
    };
  }, [clearSportTimers]);

  const goBookings = useCallback((next: BookingsTransitionPhase) => {
    bookingsPhaseRef.current = next;
  }, []);

  const clearBookingsTimers = useCallback(() => {
    bookingsTimersRef.current.forEach((id) => window.clearTimeout(id));
    bookingsTimersRef.current = [];
  }, []);

  const scheduleBookings = useCallback((fn: () => void, ms: number) => {
    bookingsTimersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const finishBookings = useCallback(() => {
    clearBookingsTimers();
    goBookings("idle");
    setBookingsStage(null);
  }, [clearBookingsTimers, goBookings]);

  const tryBookingsEnter = useCallback(() => {
    if (bookingsPhaseRef.current !== "exit") return;
    if (pathnameRef.current !== bookingsTargetPathRef.current) return;

    const dir = bookingsDirRef.current;
    goBookings("enter");
    setBookingsStage(dir === "forward" ? "enter-forward" : "enter-back");
    scheduleBookings(() => {
      if (bookingsPhaseRef.current === "enter") finishBookings();
    }, 380);
  }, [finishBookings, goBookings, scheduleBookings]);

  const notifyBookingsReady = useCallback(() => {
    if (bookingsPhaseRef.current === "exit") {
      tryBookingsEnter();
    }
  }, [tryBookingsEnter]);

  const startBookingsTransition = useCallback(
    (href: string, mode: "enter" | "leave") => {
      const reduced =
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        router.push(href);
        return;
      }

      clearBookingsTimers();
      const destPath = pathOf(href);
      const dir = bookingsDirection(pathnameRef.current, destPath, mode);
      bookingsDirRef.current = dir;
      bookingsTargetPathRef.current = destPath;
      router.prefetch(href);

      goBookings("exit");
      setBookingsStage(dir === "forward" ? "exit-forward" : "exit-back");

      scheduleBookings(() => {
        router.push(href);
      }, 140);

      scheduleBookings(() => {
        if (bookingsPhaseRef.current !== "idle") finishBookings();
      }, 2200);
    },
    [clearBookingsTimers, finishBookings, goBookings, router, scheduleBookings]
  );

  useLayoutEffect(() => {
    if (bookingsPhaseRef.current === "exit") {
      tryBookingsEnter();
    }
  }, [pathname, tryBookingsEnter]);

  useEffect(() => {
    return () => {
      clearBookingsTimers();
      setBookingsStage(null);
    };
  }, [clearBookingsTimers]);

  const isSignOutFlow = phase === "signout-step1" || phase === "signout-step2";
  const isTransitioning = phase !== "idle";

  const vw = Math.max(1, viewport.w);
  const vh = Math.max(1, viewport.h);
  const compactW = Math.min(vw - 32, 380);
  const compactH = vw < 640 ? 152 : 164;
  const compactLeft = (vw - compactW) / 2;
  const compactTop = (vh - compactH) / 2;

  const defaultLoginCardRect: TransitionRect = {
    left: Math.max(16, (vw - Math.min(850, vw - 32)) / 2),
    top: Math.max(16, (vh - (vw >= 768 ? 550 : 650)) / 2),
    width: Math.min(850, vw - 32),
    height: vw >= 768 ? 550 : 650,
  };
  const startCard = cardOrigin ?? defaultLoginCardRect;
  const expandTargetCard = signOutCardTarget ?? defaultLoginCardRect;

  const cardInitial = isSignOutFlow
    ? {
        left: compactLeft,
        top: compactTop,
        width: compactW,
        height: compactH,
        borderRadius: 24,
        scale: 0.9,
        y: -10,
        opacity: 0,
      }
    : {
        left: startCard.left,
        top: startCard.top,
        width: startCard.width,
        height: startCard.height,
        borderRadius: 30,
        scale: 1,
        y: 0,
        opacity: 0.2,
      };

  const cardAnimate =
    phase === "step1" || phase === "signout-step1"
      ? {
          left: compactLeft,
          top: compactTop,
          width: compactW,
          height: compactH,
          borderRadius: 24,
          scale: 1,
          y: 0,
          opacity: 0.96,
        }
      : phase === "signout-step2"
        ? {
            left: expandTargetCard.left,
            top: expandTargetCard.top,
            width: expandTargetCard.width,
            height: expandTargetCard.height,
            borderRadius: 30,
            scale: 1,
            y: 0,
            opacity: 0,
          }
        : {
            left: compactLeft,
            top: compactTop,
            width: compactW,
            height: compactH,
            borderRadius: 24,
            scale: 0.9,
            y: -10,
            opacity: 0,
          };

  const cardTransition =
    phase === "step1"
      ? {
          duration: CARD_SHRINK_S,
          ease: EASE_SETTLE,
          opacity: { duration: 0.22, ease: "easeOut" as const },
        }
      : phase === "signout-step1"
        ? {
            duration: SIGNOUT_CENTER_S,
            ease: EASE_SETTLE,
            opacity: { duration: 0.28, ease: "easeOut" as const },
          }
        : phase === "signout-step2"
          ? {
              duration: SIGNOUT_EXPAND_S,
              ease: EASE_SMOOTH,
              opacity: { duration: 0.48, delay: 0.08, ease: "easeOut" as const },
            }
          : {
              duration: CARD_DISSOLVE_S,
              ease: EASE_SMOOTH,
            };

  // Brand geometry (native GPU transform only)
  const center: BrandPose = {
    x: (vw - brandWidth) / 2,
    y: (vh - BRAND_PX) / 2 - 10,
    scale: 1,
  };
  const brandAnimate =
    (phase === "step2" || phase === "signout-step2") && brandTarget ? brandTarget : center;
  const brandTransition =
    phase === "step2"
      ? { duration: GLIDE_S, ease: EASE_SMOOTH }
      : phase === "signout-step1"
        ? { duration: SIGNOUT_CENTER_S, ease: EASE_SMOOTH }
        : phase === "signout-step2"
          ? { duration: SIGNOUT_EXPAND_S, ease: EASE_SETTLE }
          : { duration: CARD_SHRINK_S, ease: EASE_SETTLE };

  const isSportTransitioning = sportPhase !== "idle" && sportId !== null && sportBallStart !== null;
  const isReturningFlow = sportPhase === "return-flight" || sportPhase === "return-dock";
  const sportStartScale = sportBallStart ? sportBallStart.width / SPORT_BALL_BASE : 1;
  const activeSportGoal =
    (sportPhase === "dock" || sportPhase === "return-dock") && sportBallTarget
      ? sportBallTarget
      : sportFlightTarget ?? sportBallStart;
  const sportBallAnimate = activeSportGoal
    ? {
        x: activeSportGoal.left,
        y: activeSportGoal.top,
        scale: activeSportGoal.width / SPORT_BALL_BASE,
      }
    : {
        x: sportBallStart?.left ?? 0,
        y: sportBallStart?.top ?? 0,
        scale: sportStartScale,
      };
  const sportBallTransition = SPORT_SPRING;

  return (
    <PageTransitionContext.Provider
      value={{
        startTransition,
        notifyDestinationReady,
        startSignOutTransition,
        notifyLoginReady,
        isTransitioning,
        startSportTransition,
        notifyScheduleReady,
        registerHomeBallSource,
        startHomeNavToSchedule,
        startReturnToHome,
        notifyHomeReturnReady,
        peekPendingHomeSport,
        clearPendingHomeSport,
        startBookingsTransition,
        notifyBookingsReady,
        sportTransitionSport: isSportTransitioning ? sportId : null,
        returningSport: isSportTransitioning && isReturningFlow ? sportId : null,
      }}
    >
      {children}

      {isTransitioning && (
        <div
          role="status"
          aria-live="polite"
          aria-label={
            isSignOutFlow
              ? lang === "id"
                ? "Keluar dari BINUS Sport"
                : "Signing out of BINUS Sport"
              : lang === "id"
                ? "Memasuki BINUS Sport"
                : "Entering BINUS Sport"
          }
          className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
        >
          {/* Subtle arena-navy crossfade veil during sign-out so light /schedule melts into /login navy court */}
          {isSignOutFlow && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={phase === "signout-step1" ? { opacity: 0.72 } : { opacity: 0 }}
              transition={{ duration: 0.42, ease: EASE_SMOOTH }}
              style={{ willChange: "opacity" }}
              className="fixed inset-0 z-0 bg-[#041D3A]"
            />
          )}

          {/* Sculpted BINUS-blue card shared cleanly between Login -> /home and inverse Sign Out -> /login */}
          <motion.div
            aria-hidden="true"
            initial={cardInitial}
            animate={cardAnimate}
            transition={cardTransition}
            style={{ willChange: "transform, opacity" }}
            className="fixed z-10 flex flex-col items-center justify-end overflow-hidden border border-white/20 bg-[linear-gradient(145deg,#0084C7_0%,#004E89_54%,#08355c_100%)] pb-5 shadow-[0_32px_90px_rgb(2_18_42/0.58)]"
          >
            {/* Subtle campus subtitle fading in while poised as compact brand card */}
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={
                phase === "step1" || phase === "signout-step1"
                  ? { opacity: 0.85, y: 0 }
                  : { opacity: 0, y: -4 }
              }
              transition={{
                duration: phase === "step1" || phase === "signout-step1" ? 0.34 : 0.2,
                delay: phase === "step1" || phase === "signout-step1" ? 0.18 : 0,
                ease: EASE_SMOOTH,
              }}
              className="whitespace-nowrap text-[11px] font-semibold tracking-[0.14em] text-white"
            >
              Multipurpose Hall BINUS @Malang
            </motion.p>

            {/* Thin BINUS gold accent hairline along card bottom */}
            <motion.span
              initial={{ scaleX: 0, opacity: 0 }}
              animate={
                phase === "step1" || phase === "signout-step1"
                  ? { scaleX: 1, opacity: 1 }
                  : { scaleX: 0.4, opacity: 0 }
              }
              transition={{
                duration: phase === "step1" || phase === "signout-step1" ? 0.42 : 0.22,
                delay: phase === "step1" || phase === "signout-step1" ? 0.12 : 0,
                ease: EASE_SMOOTH,
              }}
              style={{ transformOrigin: "50% 50%" }}
              className="absolute inset-x-10 bottom-0 h-[3px] rounded-t-full bg-[#F3A823]"
            />
          </motion.div>

          {/* Single persistent BINUS SPORT wordmark */}
          <motion.span
            ref={brandRef}
            aria-hidden="true"
            initial={brandStart ?? center}
            animate={brandAnimate}
            transition={brandTransition}
            onAnimationComplete={() => {
              if ((phaseRef.current === "step2" || phaseRef.current === "signout-step2") && brandTarget) {
                finish();
              }
            }}
            style={{ transformOrigin: "0 0", willChange: "transform" }}
            className="pointer-events-none fixed left-0 top-0 z-20 inline-flex items-center gap-[0.375em] whitespace-nowrap text-[36px] font-extrabold leading-none tracking-tight"
          >
            <span className="text-white">BINUS</span>
            <span className="text-[#F3A823]">SPORT</span>
          </motion.span>
        </div>
      )}

      {isSportTransitioning && sportBallStart && sportId && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
        >
          {/* Subtle atmospheric crossfade veil (keeps underlying stage alive without blank freeze) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={
              isReturningFlow
                ? sportPhase === "return-flight"
                  ? { opacity: 0.35 }
                  : { opacity: 0 }
                : sportPhase === "flight"
                  ? { opacity: 0.4 }
                  : { opacity: 0 }
            }
            transition={{
              duration: sportPhase === "flight" || sportPhase === "return-flight" ? 0.2 : 0.26,
              ease: EASE_SMOOTH,
            }}
            style={{ willChange: "opacity" }}
            className={`fixed inset-0 z-10 ${
              isReturningFlow
                ? "bg-[radial-gradient(64%_48%_at_50%_42%,rgba(0,107,166,0.28)_0%,rgba(6,24,48,0.88)_100%)]"
                : "schedule-atmosphere"
            }`}
          />

          {/* Top-layer continuous spring FLIP ball gliding above navbar straight to its slot */}
          <motion.div
            initial={{
              x: sportBallStart.left,
              y: sportBallStart.top,
              scale: sportStartScale,
            }}
            animate={sportBallAnimate}
            transition={sportBallTransition}
            onAnimationComplete={() => {
              if (
                (sportPhaseRef.current === "dock" || sportPhaseRef.current === "return-dock") &&
                sportBallTarget
              ) {
                finishSport();
              }
            }}
            style={{
              width: SPORT_BALL_BASE,
              height: SPORT_BALL_BASE,
              transformOrigin: "0 0",
              willChange: "transform",
            }}
            className="pointer-events-none fixed left-0 top-0 z-20"
          >
            <Ball sport={sportId} spin="idle" />
          </motion.div>
        </div>
      )}
    </PageTransitionContext.Provider>
  );
}

export function usePageTransition(): PageTransitionContextValue {
  const ctx = useContext(PageTransitionContext);
  if (!ctx) {
    throw new Error("usePageTransition must be used within PageTransitionProvider.");
  }
  return ctx;
}
