"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import { getSportMeta } from "@/lib/sports";
import { Reveal } from "@/components/motion/Reveal";
import { usePointerTilt } from "@/components/motion/hooks";
import { usePreferences } from "@/components/providers/PreferencesProvider";

const SPORTS = ["Basketball", "Futsal", "Volleyball", "Badminton"] as const;

// Tall photo cards that tilt toward the pointer; the photo inside drifts the other way.
function CourtCard({ name, index }: { name: (typeof SPORTS)[number]; index: number }) {
  const { t } = usePreferences();
  const ref = useRef<HTMLAnchorElement>(null);
  usePointerTilt(ref);
  const meta = getSportMeta(name, 900);
  const Icon = meta.icon;

  return (
    <Reveal as="li" delay={index * 90}>
      <Link
        ref={ref}
        href="/login?next=%2Fschedule%3Fbook%3D1"
        className="group relative block aspect-[3/4] overflow-hidden rounded-2xl bg-night [transform:perspective(900px)_rotateX(calc(var(--my,0)*-5deg))_rotateY(calc(var(--mx,0)*6deg))] transition-transform duration-200"
      >
        {meta.photo && (
          /* eslint-disable-next-line @next/next/no-img-element -- remote stock photo */
          <img
            src={meta.photo}
            alt=""
            loading="lazy"
            className="parallax-layer absolute inset-0 h-full w-full object-cover transition-[filter] duration-500 [--depth:22px] [--scale:1.15] group-hover:brightness-110"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111]/80 via-transparent to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5 text-white">
          <span>
            <Icon className="mb-2 h-6 w-6 text-accent" aria-hidden="true" />
            <span className="block text-2xl font-extrabold tracking-tight">{meta.labelKey ? t(meta.labelKey) : name}</span>
            <span className="tabular block text-sm text-white/75">06:00–19:00</span>
          </span>
          <span className="flex h-11 w-11 shrink-0 translate-y-2 items-center justify-center rounded-full bg-white text-[#111] opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">{t("landing.courts.see")}</span>
          </span>
        </div>
      </Link>
    </Reveal>
  );
}

export function CourtsShowcase() {
  const { t } = usePreferences();
  return (
    <section id="courts" className="bg-surface px-5 py-24 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <Reveal>
          <h2 className="text-[38px] font-extrabold tracking-[-0.035em] sm:text-[52px]">{t("landing.courts.title")}</h2>
        </Reveal>
        <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {SPORTS.map((name, i) => (
            <CourtCard key={name} name={name} index={i} />
          ))}
        </ul>
      </div>
    </section>
  );
}
