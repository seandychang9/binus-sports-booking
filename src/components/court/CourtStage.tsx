"use client";

import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CourtFloor } from "@/components/landing/court/CourtFloor";
import { FACILITY_NAME, type SportId } from "@/components/landing/court/sports";

// three.js loads only in the browser, once, for every route that shows the court.
const CourtScene = dynamic(() => import("@/components/landing/court/scene/CourtScene"), { ssr: false });

// Login, entryway, and home showcase share the live isometric 3D Multifunction Court backdrop; /schedule uses real hall photos.
const COURT_ROUTES = new Set(["/", "/login", "/home"]);

export function isCourtRoute(pathname: string): boolean {
  return COURT_ROUTES.has(pathname);
}

type GlStatus = "pending" | "ready" | "failed";

interface CourtStageValue {
  active: SportId | null;
  preview: SportId | null;
  throwCount: number;
  gl: GlStatus;
  transitioningToSchedule: boolean;
  /** False during the brief flight from /home until 3D zoom starts so the /schedule card slides in lockstep. */
  zoomPhaseStarted: boolean;
  /** Called from /home ("PICK YOUR GAME."): throws the 3D ball, zooms into it on the left, then opens /schedule. */
  chooseFromHome: (sport: SportId) => void;
  /** Called from /schedule's court filter: switches the 3D court & zoomed ball on the left without leaving /schedule. */
  selectFromSchedule: (sport: SportId | null, animateThrow?: boolean) => void;
  setPreview: (sport: SportId | null) => void;
}

const CourtStageContext = createContext<CourtStageValue | null>(null);

export function CourtStageProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState<SportId | null>(null);
  const [preview, setPreview] = useState<SportId | null>(null);
  const [throwCount, setThrowCount] = useState(0);
  const [gl, setGl] = useState<GlStatus>("pending");
  const [transitioningToSchedule, setTransitioningToSchedule] = useState(false);
  const [zoomPhaseStarted, setZoomPhaseStarted] = useState(true);

  const activeRef = useRef<SportId | null>(null);
  activeRef.current = active;
  const pathnameRef = useRef<string>(pathname);
  pathnameRef.current = pathname;
  const pendingScheduleSportRef = useRef<SportId | null>(null);
  const awaitingHomeZoomRef = useRef(false);
  const routeTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const prevPathRef = useRef<string>(pathname);

  const clearTimers = useCallback(() => {
    if (routeTimerRef.current !== null) {
      window.clearTimeout(routeTimerRef.current);
      routeTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  // Reset to aerial overview on /login or when returning to /home.
  useEffect(() => {
    prevPathRef.current = pathname;

    if (pathname === "/" || pathname === "/login" || pathname === "/home") {
      clearTimers();
      pendingScheduleSportRef.current = null;
      awaitingHomeZoomRef.current = false;
      setTransitioningToSchedule(false);
      setZoomPhaseStarted(true);
      setActive(null);
      setPreview(null);
      return;
    }

    if (pathname === "/schedule") {
      clearTimers();
      pendingScheduleSportRef.current = null;
      awaitingHomeZoomRef.current = false;
      setTransitioningToSchedule(false);
      setZoomPhaseStarted(true);
    }
  }, [clearTimers, pathname]);

  const navigateNow = useCallback(
    (sport: SportId) => {
      const targetUrl = `/schedule?sport=${encodeURIComponent(FACILITY_NAME[sport])}`;
      if (pathnameRef.current !== "/schedule") {
        router.push(targetUrl);
      }
    },
    [router]
  );

  const finishZoomGate = useCallback(() => {
    clearTimers();
    const targetSport = pendingScheduleSportRef.current;
    pendingScheduleSportRef.current = null;
    awaitingHomeZoomRef.current = false;
    setZoomPhaseStarted(true);
    if (targetSport && pathnameRef.current === "/home") {
      navigateNow(targetSport);
    }
  }, [clearTimers, navigateNow]);

  const handleBallZoom = useCallback(() => {
    if (awaitingHomeZoomRef.current || pendingScheduleSportRef.current) {
      finishZoomGate();
    }
  }, [finishZoomGate]);

  const chooseFromHome = useCallback(
    (sport: SportId) => {
      clearTimers();
      pendingScheduleSportRef.current = sport;
      awaitingHomeZoomRef.current = false;
      setTransitioningToSchedule(true);
      setZoomPhaseStarted(true);
      setActive(sport);
      setThrowCount((n) => n + 1);

      const url = `/schedule?sport=${encodeURIComponent(FACILITY_NAME[sport])}`;
      router.prefetch(url);

      if (typeof window !== "undefined") {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const waitMs = reduced ? 0 : gl === "ready" ? 680 : 320;
        routeTimerRef.current = window.setTimeout(() => {
          pendingScheduleSportRef.current = null;
          navigateNow(sport);
        }, waitMs);
      }
    },
    [clearTimers, gl, navigateNow, router]
  );

  const selectFromSchedule = useCallback(
    (sport: SportId | null, animateThrow = true) => {
      clearTimers();
      pendingScheduleSportRef.current = null;
      awaitingHomeZoomRef.current = false;
      setZoomPhaseStarted(true);
      setPreview(null);
      if (!sport) {
        activeRef.current = null;
        setActive(null);
        return;
      }
      if (activeRef.current === sport) return;
      activeRef.current = sport;
      setActive(sport);
      if (animateThrow) {
        setThrowCount((n) => n + 1);
      }
    },
    [clearTimers]
  );

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  return (
    <CourtStageContext.Provider
      value={{
        active,
        preview,
        throwCount,
        gl,
        transitioningToSchedule,
        zoomPhaseStarted,
        chooseFromHome,
        selectFromSchedule,
        setPreview,
      }}
    >
      {isCourtRoute(pathname) && (
        <SharedCourtBackdrop onStatus={setGl} onBallZoom={handleBallZoom} />
      )}
      {children}
    </CourtStageContext.Provider>
  );
}

export function useCourtStage(): CourtStageValue {
  const ctx = useContext(CourtStageContext);
  if (!ctx) throw new Error("useCourtStage must be used within CourtStageProvider.");
  return ctx;
}

function SharedCourtBackdrop({
  onStatus,
  onBallZoom,
}: {
  onStatus: (status: "ready" | "failed") => void;
  onBallZoom: () => void;
}) {
  const pathname = usePathname();
  const stage = useContext(CourtStageContext);
  const rootRef = useRef<HTMLDivElement>(null);
  const isHome = pathname === "/home";
  const isSchedule = pathname === "/schedule";
  const active = stage?.active ?? null;
  const preview = stage?.preview ?? null;
  const zoomedLeft = isSchedule || Boolean(stage?.transitioningToSchedule);
  const flat = stage?.gl !== "ready";

  // Pointer lean for the flat floor.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    let next = { x: 0, y: 0 };
    const apply = () => {
      frame = 0;
      el.style.setProperty("--mx", next.x.toFixed(3));
      el.style.setProperty("--my", next.y.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      next = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#08355c] [perspective:1500px]"
    >
      {stage?.gl !== "failed" && (
        <CourtScene
          active={active}
          preview={preview}
          inSchedule={isSchedule}
          throwCount={stage?.throwCount ?? 0}
          onStatus={onStatus}
          onBallZoom={onBallZoom}
        />
      )}
      <div
        hidden={!flat}
        className="absolute left-1/2 top-[58%] aspect-[1000/550] w-[max(1500px,165vw)] transition-transform duration-700 ease-out md:w-[max(1400px,120vw)]"
        style={{
          transform: zoomedLeft
            ? "translate(-66%, -46%) scale(1.36) rotateX(52deg) rotateZ(-6deg)"
            : "translate(-50%, -50%) rotateX(56deg) rotateZ(calc(-10deg + var(--mx, 0) * 4deg)) translateY(calc(var(--my, 0) * -14px))",
        }}
      >
        <CourtFloor active={active} preview={preview} />
      </div>

      {/* Login: soft vignette keeps the centred card readable. */}
      <div
        className={`absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(2_43_89/0.3)_0%,rgb(2_24_52/0.78)_100%)] transition-opacity duration-500 ease-out ${
          !isHome && !isSchedule ? "opacity-100" : "opacity-0"
        }`}
      />
      {/* Home hero: left-weighted shade keeps the headline and sport list readable. */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isHome && !zoomedLeft ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#08355c_0%,rgb(8_53_92/0.55)_24%,rgb(8_53_92/0)_55%,rgb(8_53_92/0.6)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(8_53_92/0.92)_0%,rgb(8_53_92/0.5)_45%,rgb(8_53_92/0)_70%)]" />
      </div>
      {/* Schedule page: keeps the zoomed 3D ball completely clear & bright on the left, softly shading the right behind the Schedule Console. */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          zoomedLeft ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="absolute inset-0 bg-[linear-gradient(270deg,rgb(3_18_38/0.72)_0%,rgb(4_26_52/0.35)_58%,rgb(8_53_92/0)_100%)]" />
      </div>
    </div>
  );
}
