"use client";

import { useRef } from "react";
import type { DictKey } from "@/i18n/dictionaries";
import { getSportMeta, HALL_PHOTO } from "@/lib/sports";
import { useScrollProgress } from "@/components/motion/hooks";
import { usePreferences } from "@/components/providers/PreferencesProvider";
import { StepCard } from "./StepCards";

const STEPS = [1, 2, 3, 4] as const;
const PHOTOS = [
  HALL_PHOTO(1600),
  getSportMeta("Basketball", 1600).photo,
  getSportMeta("Volleyball", 1600).photo,
  getSportMeta("Futsal", 1600).photo,
];

// Pinned scroll story, after the reference video: the stage sticks while the page scrolls
// through four steps. Photo, orange path and step bar are driven by --p; text swaps per step.
export function Journey() {
  const { t } = usePreferences();
  const ref = useRef<HTMLElement>(null);
  const step = useScrollProgress(ref, "pinned", STEPS.length);
  const key = (n: number, part: string) => `landing.step.${n}.${part}` as DictKey;
  const n = STEPS[step];

  return (
    <section id="how" ref={ref} className="relative bg-[#f6f1ea] dark:bg-canvas" style={{ height: `${STEPS.length * 100}dvh` }}>
      <div className="sticky top-0 flex h-dvh flex-col overflow-hidden">
        <div className="relative grid flex-1 items-center gap-6 px-5 pt-24 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12 lg:pt-20">
          <div className="relative z-10 order-2 mx-auto w-full max-w-md lg:order-1 lg:ml-[max(2rem,calc((100vw-80rem)/2))]">
            <div key={n} className="anim-sheet">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-muted">{t(key(n, "eyebrow"))}</p>
              <h2 className="mt-3 text-[38px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[56px]">
                {t(key(n, "a"))}
                <br />
                <span className="text-[#c96800] dark:text-accent">{t(key(n, "b"))}</span>
              </h2>
              <p className="mt-4 text-lg text-muted">{t(key(n, "lead"))}</p>
              <div className="mt-7">
                <StepCard step={n} />
              </div>
            </div>
          </div>

          <div className="relative order-1 h-[34dvh] lg:order-2 lg:h-[72dvh]" aria-hidden="true">
            {PHOTOS.map((src, i) => (
              <div
                key={i}
                className={`absolute inset-0 overflow-hidden rounded-2xl shadow-2xl transition-[opacity,transform] duration-700 ease-out lg:rounded-l-3xl lg:rounded-r-none ${
                  i === step ? "opacity-100" : "scale-[0.96] opacity-0"
                }`}
              >
                {src && (
                  /* eslint-disable-next-line @next/next/no-img-element -- remote stock photo */
                  <img
                    src={src}
                    alt=""
                    loading={i === 0 ? "eager" : "lazy"}
                    className="h-full w-full object-cover"
                    style={{ transform: `scale(1.18) translateY(calc((var(--p, 0) * ${STEPS.length} - ${i} - 0.5) * -6%))` }}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-tr from-[#1b1d21]/45 to-transparent" />
              </div>
            ))}
          </div>

          <svg
            aria-hidden="true"
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
          >
            <path
              d="M40 780 C 300 640, 420 880, 700 700 S 1100 420, 1460 470"
              pathLength={1}
              fill="none"
              stroke="#f39200"
              strokeWidth="10"
              strokeLinecap="round"
              style={{ strokeDasharray: 1, strokeDashoffset: "calc(1 - var(--p, 0))" }}
            />
          </svg>
        </div>

        <ol className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-4 gap-3 px-5 pb-6 pt-4 sm:gap-6 sm:px-8 sm:pb-8">
          {STEPS.map((s, i) => (
            <li key={s} className={`text-xs transition-colors sm:text-sm ${i <= step ? "text-ink" : "text-muted"}`}>
              <span className="tabular font-bold">{String(s).padStart(2, "0")}</span>
              <span className="ml-2 hidden sm:inline">{t(key(s, "label"))}</span>
              <span className="mt-2 block h-[3px] overflow-hidden rounded-full bg-ink/10">
                <span
                  className="block h-full bg-accent"
                  style={{ width: `calc(clamp(0, var(--p, 0) * ${STEPS.length} - ${i}, 1) * 100%)` }}
                />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
