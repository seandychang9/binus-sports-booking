"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { useCourtStage } from "@/components/court/CourtStage";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { Ball } from "./Balls";
import { ENTRANCE, SPORT_IDS, SPORT_LABEL, type SportId } from "./sports";

const CONDENSED = { fontFamily: "var(--font-condensed-face)", fontStretch: "75%" } as const;

// Stagger index for the post-login reveal (see `data-reveal` in globals.css).
const revealStyle = (i: number) => ({ "--i": i }) as CSSProperties;

// First screen. Clicking any sport plays the 3D ball throw, zooms the 3D camera close into the
// ball on the left of the page, and seamlessly opens `/schedule` on the right.
export function CourtHero({ authenticated: _authenticated = false }: { authenticated?: boolean }) {
  const { t, lang } = usePreferences();
  const { active, throwCount, gl, transitioningToSchedule, chooseFromHome, setPreview } =
    useCourtStage();
  const moveRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const flat = gl !== "ready";

  useEffect(() => {
    if (!active || !flat) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { duration, move, spin, shadow } = ENTRANCE[active];
    const options: KeyframeAnimationOptions = { duration, fill: "both" };
    const running = [
      moveRef.current?.animate(move, options),
      spinRef.current?.animate(spin, options),
      shadowRef.current?.animate(shadow, options),
    ];
    return () => running.forEach((animation) => animation?.cancel());
  }, [active, throwCount, flat]);

  const sportName = (sport: SportId) => t(SPORT_LABEL[sport]);

  return (
    <section className="relative isolate flex min-h-[100dvh] flex-col overflow-hidden text-white">
      {/* Ball stage (flat fallback only), moves left as `/schedule` opens. */}
      <div
        hidden={!flat}
        className={`pointer-events-none absolute h-24 w-24 transition-all duration-700 ease-out sm:h-36 sm:w-36 md:h-44 md:w-44 ${
          transitioningToSchedule
            ? "left-[12%] top-[44%] scale-125"
            : "right-[10%] top-[15%] sm:top-[18%] md:right-[16%] md:top-[50%]"
        }`}
        aria-hidden="true"
      >
        {active && (
          <>
            <div ref={shadowRef} className="absolute -bottom-3 left-[8%] h-5 w-[84%] rounded-[50%] bg-[#021526] opacity-50 blur-md" />
            <div ref={moveRef} className="absolute inset-0">
              <div ref={spinRef} key={`${active}-${throwCount}`} className="h-full w-full drop-shadow-[0_14px_20px_rgb(0_0_0/0.35)]">
                <Ball sport={active} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Left Hero Column: slides cleanly out as the 3D camera zooms into the ball and navigates to /schedule. */}
      <div
        className={`relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-28 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-8 md:justify-center lg:pb-16 ${
          transitioningToSchedule
            ? "pointer-events-none -translate-x-10 opacity-0"
            : "translate-x-0 opacity-100"
        }`}
      >
        <p data-reveal style={revealStyle(0)} className="text-xs font-semibold tracking-[0.18em] text-white/75">
          {t("landing.court.eyebrow")}
        </p>
        <h1
          data-reveal
          className="mt-3 text-[50px] font-extrabold uppercase leading-[0.86] tracking-[-0.02em] min-[400px]:text-[58px] sm:text-[96px] lg:text-[120px]"
          style={{ ...CONDENSED, ...revealStyle(1) }}
        >
          {t("landing.court.a")}
          <br />
          <span className="text-accent">{t("landing.court.b")}</span>
        </h1>

        <div role="radiogroup" aria-label={t("landing.court.hint")} className="mt-8 max-w-md border-t border-white/15">
          {SPORT_IDS.map((sport, index) => {
            const selected = active === sport;
            return (
              <button
                key={sport}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={sportName(sport)}
                data-reveal
                style={revealStyle(2 + index)}
                onClick={() => chooseFromHome(sport)}
                onPointerEnter={() => setPreview(sport)}
                onPointerLeave={() => setPreview(null)}
                onFocus={() => setPreview(sport)}
                onBlur={() => setPreview(null)}
                className={`group flex w-full cursor-pointer items-center gap-4 border-b border-white/15 py-2.5 text-left transition-colors ${
                  selected ? "text-white" : "text-white/55 hover:text-white"
                }`}
              >
                <span
                  className={`h-10 w-10 shrink-0 transition-transform duration-500 ease-out group-hover:rotate-[200deg] group-hover:scale-110 sm:h-11 sm:w-11 ${
                    selected ? "scale-110" : "opacity-90 group-hover:opacity-100"
                  }`}
                  aria-hidden="true"
                >
                  <Ball sport={sport} />
                </span>
                <span className="flex-1 text-[30px] font-extrabold uppercase leading-none sm:text-[38px]" style={CONDENSED}>
                  {sportName(sport)}
                </span>
                <ArrowRight
                  className={`h-6 w-6 transition-all duration-300 ${
                    selected ? "translate-x-0 text-accent opacity-100" : "-translate-x-2 opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        <div data-reveal style={revealStyle(6)} className="mt-6 flex min-h-10 items-center" aria-live="polite">
          {active ? (
            <span className="text-sm font-medium text-[#7fd0f7]">
              {lang === "id"
                ? `Menuju jadwal lapangan ${sportName(active)}...`
                : `Entering ${sportName(active)} schedule...`}
            </span>
          ) : (
            <span className="text-sm text-white/60">{t("landing.court.hint")}</span>
          )}
        </div>
      </div>
    </section>
  );
}
