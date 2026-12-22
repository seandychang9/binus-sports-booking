"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowDown, ArrowLeft, ArrowRight, CalendarCheck2, Clock3, Ticket } from "lucide-react";
import type { FacilityScheduleDTO, ScheduleSlotDTO } from "@/lib/booking-service";
import { Ball } from "@/components/landing/court/Balls";
import type { SportId } from "@/components/landing/court/sports";

export type HallAngleId = "main" | "skylight" | "goal";
type HallLang = "id" | "en";

const CONDENSED = { fontFamily: "var(--font-condensed-face)", fontStretch: "75%" } as const;

interface HallPhoto {
  id: HallAngleId;
  src: string;
  label: Record<HallLang, string>;
  alt: Record<HallLang, string>;
}

const HALL_PHOTOS: HallPhoto[] = [
  {
    id: "main",
    src: "/images/hall/main-court.jpg",
    label: { en: "Main Court", id: "Lapangan Utama" },
    alt: {
      en: "BINUS@Malang indoor Multifunction Sports Hall with green sport court lines, basketball hoop, and polycarbonate skylight roof",
      id: "Multifunction Sports Hall BINUS@Malang dengan lapangan hijau indoor, ring basket, dan atap skylight",
    },
  },
  {
    id: "skylight",
    src: "/images/hall/skylight-roof.jpg",
    label: { en: "Skylight", id: "Atap Skylight" },
    alt: {
      en: "Natural daylight filtering through the polycarbonate skylight ceiling and protective netting inside the BINUS@Malang hall",
      id: "Pencahayaan alami dari atap skylight polikarbonat dan jaring pengaman di dalam hall BINUS@Malang",
    },
  },
  {
    id: "goal",
    src: "/images/hall/goal-hoop.jpg",
    label: { en: "Hoop & Goal", id: "Ring & Gawang" },
    alt: {
      en: "Basketball hoop, futsal goal, and Multifunction Sports Hall wall banner inside BINUS@Malang",
      id: "Ring basket, gawang futsal, dan spanduk Multifunction Sports Hall BINUS@Malang",
    },
  },
];

function suggestedAngle(sport: SportId | null): HallAngleId {
  if (sport === "futsal") return "goal";
  if (sport === "volleyball") return "skylight";
  return "main";
}

function sportFromLabel(name: string): SportId | null {
  const lower = name.toLowerCase();
  if (lower.includes("basket")) return "basketball";
  if (lower.includes("futsal")) return "futsal";
  if (lower.includes("volley") || lower.includes("voli")) return "volleyball";
  if (lower.includes("badminton") || lower.includes("bulu")) return "badminton";
  return null;
}

interface HallShowcaseHeroProps {
  lang: HallLang;
  selectedSport: SportId | null;
  activeCourtLabel: string | null;
  formattedDate: string;
  isDateBookable: boolean;
  openCount: number;
  totalCount: number;
  bookedByYouCount: number;
  nextAvailable: { facility: FacilityScheduleDTO; slot: ScheduleSlotDTO; label: string } | null;
  onQuickBook: (facility: FacilityScheduleDTO, slot: ScheduleSlotDTO) => void;
  onBrowseSchedule: () => void;
}

export function HallShowcaseHero({
  lang,
  selectedSport,
  activeCourtLabel,
  formattedDate,
  isDateBookable,
  openCount,
  totalCount,
  bookedByYouCount,
  nextAvailable,
  onQuickBook,
  onBrowseSchedule,
}: HallShowcaseHeroProps) {
  const heroRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [manualAngle, setManualAngle] = useState<HallAngleId | null>(null);

  const activeAngle = manualAngle ?? suggestedAngle(selectedSport);
  const currentPhoto = HALL_PHOTOS.find((p) => p.id === activeAngle) ?? HALL_PHOTOS[0];
  const ctaBallSport: SportId =
    selectedSport ??
    (nextAvailable ? sportFromLabel(nextAvailable.facility.name) : null) ??
    "basketball";

  // Scroll-linked subtle parallax depth across the center architectural photo
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const scrollPhotoY = useTransform(scrollYProgress, [0, 1], [0, prefersReduced ? 0 : 32]);
  const scrollPhotoScale = useTransform(scrollYProgress, [0, 1], [1.03, prefersReduced ? 1.03 : 1.09]);

  // Cursor-reactive gentle tilt sheen inside the center frame
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 22, mass: 0.6 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 22, mass: 0.6 });
  const driftX = useTransform(smoothX, [-0.5, 0.5], prefersReduced ? [0, 0] : [8, -8]);
  const driftY = useTransform(smoothY, [-0.5, 0.5], prefersReduced ? [0, 0] : [6, -6]);
  const sheenPctX = useTransform(smoothX, [-0.5, 0.5], [25, 75]);
  const sheenPctY = useTransform(smoothY, [-0.5, 0.5], [15, 60]);
  const sheenBackground = useMotionTemplate`radial-gradient(460px circle at ${sheenPctX}% ${sheenPctY}%, rgba(255, 224, 178, 0.2), transparent 62%)`;

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (prefersReduced || event.pointerType !== "mouse") return;
    const rect = heroRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <section
      aria-label={lang === "id" ? "Ringkasan Multifunction Sports Hall BINUS@Malang" : "BINUS@Malang Multifunction Sports Hall overview"}
      className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr_260px] lg:items-stretch xl:grid-cols-[288px_1fr_288px]"
    >
      {/* Left Column: Heavy stacked court display title + real hall specs */}
      <div className="flex flex-col justify-between gap-4 py-1">
        <div>
          <Link
            href="/home"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DFD7C8] bg-white/85 px-4 text-xs font-bold text-[#101A29] transition-colors hover:border-[#005F92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F92] dark:border-white/15 dark:bg-[#142235] dark:text-[#F5F2EB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === "id" ? "Pilih olahraga lain" : "Pick another sport"}</span>
          </Link>

          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-[#005F92] dark:text-[#66C2EC]">
            Multipurpose Hall BINUS @Malang
          </p>

          <AnimatePresence mode="wait">
            <motion.h1
              key={activeCourtLabel ?? "all-courts"}
              initial={prefersReduced ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, x: 12 }}
              transition={{ duration: prefersReduced ? 0.01 : 0.26, ease: [0.22, 1, 0.36, 1] }}
              style={{
                ...CONDENSED,
                fontSize: "clamp(2.25rem, 3.6vw, 3.35rem)",
                lineHeight: 0.9,
              }}
              className="mt-2 font-extrabold uppercase tracking-[-0.02em] text-[#101A29] dark:text-[#F5F2EB]"
            >
              {activeCourtLabel ? (
                <>
                  {activeCourtLabel}
                  <br />
                  <span className="text-[#005F92] dark:text-[#66C2EC]">
                    {lang === "id" ? "Arena" : "Court"}
                  </span>
                </>
              ) : (
                <>
                  Multifunction
                  <br />
                  <span className="text-[#005F92] dark:text-[#66C2EC]">Sports Hall</span>
                </>
              )}
            </motion.h1>
          </AnimatePresence>
        </div>

        <p className="text-sm leading-relaxed text-[#4A5568] dark:text-[#A6B4C4]">
          {lang === "id"
            ? "Lapangan indoor berkanopi skylight untuk Basket, Futsal, Voli, dan Bulutangkis. Operasional harian 06:00 - 19:00 WIB dengan durasi maksimal 1 jam per sesi."
            : "Daylit indoor arena with skylight canopy for Basketball, Futsal, Volleyball, and Badminton. Open daily 06:00 - 19:00 WIB, up to 1 hour per session."}
        </p>
      </div>

      {/* Center Column: Real hall focal photograph + viewpoint pills + overlaid signature amber CTA pill */}
      <div
        ref={heroRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative min-h-[300px] overflow-hidden rounded-[28px] border border-[#DFD7C8] bg-[#121E2C] shadow-[0_24px_60px_rgb(16_26_41/0.14)] sm:min-h-[360px] lg:min-h-[390px] dark:border-white/12 dark:shadow-[0_24px_60px_rgb(0_0_0/0.45)]"
      >
        <motion.div
          style={{ y: scrollPhotoY, scale: scrollPhotoScale, x: driftX }}
          className="pointer-events-none absolute -inset-4"
          aria-hidden="true"
        >
          <motion.div style={{ y: driftY }} className="relative h-full w-full">
            <AnimatePresence mode="sync">
              <motion.img
                key={currentPhoto.id}
                src={currentPhoto.src}
                alt={currentPhoto.alt[lang]}
                width={1024}
                height={768}
                fetchPriority="high"
                decoding="async"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
                transition={{ duration: prefersReduced ? 0.01 : 0.48, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            </AnimatePresence>
          </motion.div>
        </motion.div>

        {!prefersReduced && (
          <motion.div
            style={{ background: sheenBackground }}
            className="pointer-events-none absolute inset-0 mix-blend-screen"
            aria-hidden="true"
          />
        )}

        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(9,19,31,0.42)_0%,rgba(9,19,31,0.08)_46%,rgba(9,19,31,0.68)_100%)]"
          aria-hidden="true"
        />

        {/* Top angle switcher bar + bottom-center signature pill CTA */}
        <div className="relative z-10 flex h-full min-h-[300px] flex-col justify-between p-4 sm:min-h-[360px] sm:p-5 lg:min-h-[390px]">
          <div
            role="group"
            aria-label={lang === "id" ? "Pilih sudut pandang hall" : "Select hall viewpoint"}
            className="flex flex-wrap gap-2"
          >
            {HALL_PHOTOS.map((angle) => {
              const selected = activeAngle === angle.id;
              return (
                <button
                  key={angle.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setManualAngle(angle.id)}
                  className={`relative min-h-[44px] cursor-pointer rounded-full border px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823] sm:min-h-[40px] ${
                    selected
                      ? "border-[#F3A823] bg-[#0B1726]/85 text-white"
                      : "border-white/25 bg-[#0B1726]/65 text-slate-200 hover:border-white/55 hover:bg-[#0B1726]/85"
                  }`}
                >
                  <span className="relative z-10">{angle.label[lang]}</span>
                  {selected && (
                    <motion.span
                      layoutId="hall-angle-active"
                      transition={prefersReduced ? { duration: 0.01 } : { type: "spring", stiffness: 360, damping: 30 }}
                      className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-[#F3A823]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex justify-center pt-4">
            {nextAvailable ? (
              <button
                type="button"
                onClick={() => onQuickBook(nextAvailable.facility, nextAvailable.slot)}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-full bg-[#F3A823] px-5 py-2.5 text-xs font-extrabold uppercase tracking-[0.04em] text-[#101A29] shadow-[0_12px_28px_rgb(16_26_41/0.35)] transition-transform hover:scale-[1.02] hover:bg-[#F7B742] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-sm"
              >
                <span className="h-6 w-6 shrink-0" aria-hidden="true">
                  <Ball sport={ctaBallSport} />
                </span>
                <span>
                  {lang === "id"
                    ? `Booking ${nextAvailable.label} · ${nextAvailable.slot.startTime}`
                    : `Book ${nextAvailable.label} · ${nextAvailable.slot.startTime}`}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onBrowseSchedule}
                className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold uppercase tracking-[0.04em] text-[#101A29] shadow-[0_12px_28px_rgb(16_26_41/0.3)] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3A823] sm:text-sm"
              >
                <span>{lang === "id" ? "Lihat jadwal" : "Browse schedule"}</span>
                <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Two stacked warm gold architectural highlight cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
        {/* Top Highlight Card: Real open availability on selected date */}
        <div className="flex flex-col justify-between gap-4 rounded-[24px] bg-[#F6C453] p-5 text-[#101A29] dark:border dark:border-[#F6C453]/30 dark:bg-[#241D11] dark:text-[#FDE68A]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.08em] opacity-85">
              {formattedDate}
            </p>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#101A29] dark:bg-[#101A29] dark:text-[#F6C453]">
              <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold tracking-tight tabular-nums">
              {!isDateBookable
                ? lang === "id"
                  ? "Tutup"
                  : "Closed"
                : lang === "id"
                  ? `${openCount} / ${totalCount} slot`
                  : `${openCount} of ${totalCount} open`}
            </p>
            <p className="mt-1 text-xs font-semibold opacity-90">
              {!isDateBookable
                ? lang === "id"
                  ? "Pilih tanggal lain di kalender"
                  : "Select another date below"
                : activeCourtLabel
                  ? lang === "id"
                    ? `Tersedia di ${activeCourtLabel}`
                    : `Available at ${activeCourtLabel}`
                  : lang === "id"
                    ? "Total sesi aktif di semua lapangan"
                    : "Open sessions across all courts"}
            </p>
          </div>
        </div>

        {/* Bottom Highlight Card: Real user bookings shortcut OR hall rules */}
        <div className="flex flex-col justify-between gap-4 rounded-[24px] bg-[#F6C453] p-5 text-[#101A29] dark:border dark:border-white/12 dark:bg-[#142235] dark:text-[#F5F2EB]">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-[0.08em] opacity-85">
              {bookedByYouCount > 0
                ? lang === "id"
                  ? "Booking Anda"
                  : "Your sessions"
                : lang === "id"
                  ? "Jam Operasional"
                  : "Court Hours"}
            </p>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#101A29] dark:bg-[#0B1420] dark:text-[#F5F2EB]">
              {bookedByYouCount > 0 ? (
                <Ticket className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Clock3 className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
          </div>

          {bookedByYouCount > 0 ? (
            <div>
              <p className="text-base font-extrabold leading-snug">
                {lang === "id"
                  ? `${bookedByYouCount} booking aktif pada tanggal ini`
                  : `${bookedByYouCount} active booking on this date`}
              </p>
              <Link
                href="/bookings"
                className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-bold underline underline-offset-4 hover:opacity-80"
              >
                <span>{lang === "id" ? "Kelola di Booking Saya" : "Manage in My bookings"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div>
              <p className="text-base font-extrabold leading-snug">
                {lang === "id"
                  ? "06:00 - 19:00 WIB · Maks. 1 jam per sesi"
                  : "06:00 - 19:00 WIB · Max 1 hour per session"}
              </p>
              <button
                type="button"
                onClick={onBrowseSchedule}
                className="mt-2 inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-bold underline underline-offset-4 hover:opacity-80"
              >
                <span>{lang === "id" ? "Lompat ke slot waktu" : "Jump to time slots"}</span>
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
